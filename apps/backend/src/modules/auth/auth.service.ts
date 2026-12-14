import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import type { User } from '@prisma/client';
import { ensurePlatformDefaults } from '../../config/bootstrap';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from '../../utils/errors';
import { getUserEntitlements } from '../billing/entitlement.service';

const BCRYPT_ROUNDS = 12;
const googleClient = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null;

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function parseDurationMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] ?? 86400000);
}

function signAccessToken(user: Pick<User, 'id' | 'email' | 'role'>): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    authProvider: user.authProvider,
    role: user.role,
    emailVerified: user.emailVerified,
    extraDynamicCredits: user.extraDynamicCredits,
    preferredTheme: user.preferredTheme as 'light' | 'dark' | 'system',
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

async function createRefreshTokenRecord(userId: string, userAgent?: string): Promise<string> {
  const rawToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + parseDurationMs(env.JWT_REFRESH_EXPIRES_IN));

  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      userAgent: userAgent?.slice(0, 255) ?? null,
      expiresAt,
    },
  });

  return rawToken;
}

export async function registerUser(
  input: { fullName: string; email: string; password: string },
  userAgent?: string
) {
  await ensurePlatformDefaults();
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const periodStart = new Date();
  const periodEnd = new Date(periodStart.getTime() + 36500 * 24 * 60 * 60 * 1000);
  const [freePlan, billingSettings] = await Promise.all([
    prisma.subscriptionPlan.findUnique({ where: { slug: 'free' } }),
    prisma.billingSetting.findUnique({ where: { id: 1 } }),
  ]);

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        fullName: input.fullName.trim(),
        authProvider: 'LOCAL',
        lastLoginAt: new Date(),
      },
    });

    await tx.subscription.create({
      data: {
        userId: createdUser.id,
        planId: freePlan?.id ?? null,
        planTier: 'FREE',
        status: 'ACTIVE',
        maxDynamicQrs: billingSettings?.freeDynamicQrLimit ?? freePlan?.maxDynamicQrs ?? 10,
        maxMonthlyScans: 100000,
        analyticsEnabled: false,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
      },
    });

    return createdUser;
  });

  const accessToken = signAccessToken(user);
  const refreshToken = await createRefreshTokenRecord(user.id, userAgent);
  const profile = await getUserProfileWithSubscription(user.id);

  return {
    user: profile.user,
    subscription: profile.subscription,
    usage: profile.usage,
    entitlements: profile.entitlements,
    accessToken,
    refreshToken,
  };
}

export async function loginUser(
  input: { email: string; password: string },
  userAgent?: string
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!user.passwordHash) {
    throw new UnauthorizedError(
      'This account uses Google Sign-In. Please click "Continue with Google".'
    );
  }

  const matches = await bcrypt.compare(input.password, user.passwordHash);
  if (!matches) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!user.isActive) {
    throw new ForbiddenError('Your account has been disabled');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const accessToken = signAccessToken(user);
  const refreshToken = await createRefreshTokenRecord(user.id, userAgent);
  const profile = await getUserProfileWithSubscription(user.id);

  return {
    user: profile.user,
    subscription: profile.subscription,
    usage: profile.usage,
    entitlements: profile.entitlements,
    accessToken,
    refreshToken,
  };
}

export async function authenticateWithGoogle(idToken: string, userAgent?: string) {
  await ensurePlatformDefaults();
  if (!googleClient || !env.GOOGLE_CLIENT_ID) {
    throw new BadRequestError('Google authentication is not configured on this server');
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch {
    throw new UnauthorizedError('Invalid or expired Google credential');
  }

  if (!payload?.sub || !payload.email || !payload.email_verified) {
    throw new UnauthorizedError('Google account must have a verified email address');
  }

  const normalizedEmail = payload.email.trim().toLowerCase();
  const googleId = payload.sub;
  const fullName = (payload.name ?? normalizedEmail.split('@')[0]).slice(0, 120);
  const avatarUrl = payload.picture ?? null;

  let user = await prisma.user.findFirst({
    where: {
      OR: [{ googleId }, { email: normalizedEmail }],
    },
  });

  if (!user) {
    const periodStart = new Date();
    const periodEnd = new Date(periodStart.getTime() + 36500 * 24 * 60 * 60 * 1000);
    const [freePlan, billingSettings] = await Promise.all([
      prisma.subscriptionPlan.findUnique({ where: { slug: 'free' } }),
      prisma.billingSetting.findUnique({ where: { id: 1 } }),
    ]);

    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: normalizedEmail,
          googleId,
          authProvider: 'GOOGLE',
          fullName,
          avatarUrl,
          emailVerified: true,
          lastLoginAt: new Date(),
        },
      });

      await tx.subscription.create({
        data: {
          userId: created.id,
          planId: freePlan?.id ?? null,
          planTier: 'FREE',
          status: 'ACTIVE',
          maxDynamicQrs: billingSettings?.freeDynamicQrLimit ?? freePlan?.maxDynamicQrs ?? 10,
          maxMonthlyScans: 100000,
          analyticsEnabled: false,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
        },
      });

      return created;
    });
  } else {
    if (!user.isActive) {
      throw new ForbiddenError('Your account has been disabled');
    }

    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        googleId: user.googleId ?? googleId,
        authProvider:
          user.passwordHash && user.authProvider === 'LOCAL' ? 'HYBRID' : user.authProvider,
        avatarUrl: user.avatarUrl ?? avatarUrl,
        emailVerified: true,
        lastLoginAt: new Date(),
      },
    });
  }

  const accessToken = signAccessToken(user);
  const refreshToken = await createRefreshTokenRecord(user.id, userAgent);
  const profile = await getUserProfileWithSubscription(user.id);

  return {
    user: profile.user,
    subscription: profile.subscription,
    usage: profile.usage,
    entitlements: profile.entitlements,
    accessToken,
    refreshToken,
  };
}

export async function refreshAuthSession(rawRefreshToken: string | undefined, userAgent?: string) {
  if (!rawRefreshToken) {
    throw new UnauthorizedError('Missing refresh token');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing) {
    throw new UnauthorizedError('Invalid refresh token');
  }

  // Refresh token reuse detection: revoke all sessions if an already-revoked token is replayed
  if (existing.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new UnauthorizedError('Refresh token was revoked; please log in again');
  }

  if (existing.expiresAt <= new Date() || !existing.user.isActive) {
    throw new UnauthorizedError('Session expired; please log in again');
  }

  const newRawToken = crypto.randomBytes(48).toString('hex');
  const newTokenHash = hashToken(newRawToken);
  const newExpiresAt = new Date(Date.now() + parseDurationMs(env.JWT_REFRESH_EXPIRES_IN));

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        userId: existing.userId,
        tokenHash: newTokenHash,
        userAgent: userAgent?.slice(0, 255) ?? null,
        expiresAt: newExpiresAt,
      },
    }),
  ]);

  const accessToken = signAccessToken(existing.user);
  const profile = await getUserProfileWithSubscription(existing.user.id);

  return {
    user: profile.user,
    subscription: profile.subscription,
    usage: profile.usage,
    entitlements: profile.entitlements,
    accessToken,
    refreshToken: newRawToken,
  };
}

export async function revokeRefreshToken(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function updateUserThemePreference(
  userId: string,
  preferredTheme: 'light' | 'dark' | 'system'
) {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { preferredTheme },
  });
  return sanitizeUser(updated);
}

export async function getUserProfileWithSubscription(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });
  if (!user) {
    throw new UnauthorizedError('User not found');
  }

  const [subscription, entitlements, monthlyScans] = await Promise.all([
    prisma.subscription.findFirst({
      where: { userId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
      include: { plan: true },
      orderBy: [{ currentPeriodEnd: 'desc' }, { createdAt: 'desc' }],
    }),
    getUserEntitlements(userId),
    prisma.qrScanLog.count({
      where: {
        qrCode: { userId },
        scannedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
    }),
  ]);

  return {
    user: sanitizeUser(user),
    subscription: subscription
      ? {
          id: subscription.id,
          planId: subscription.planId,
          planSlug: subscription.plan?.slug ?? subscription.planTier.toLowerCase(),
          planName: subscription.plan?.name ?? subscription.planTier,
          planTier: subscription.planTier,
          status: subscription.status,
          maxDynamicQrs: subscription.maxDynamicQrs,
          maxMonthlyScans: subscription.maxMonthlyScans,
          analyticsEnabled: entitlements.canAccessAnalytics,
          currentPeriodStart: subscription.currentPeriodStart,
          currentPeriodEnd: subscription.currentPeriodEnd,
        }
      : null,
    usage: {
      dynamicQrCount: entitlements.dynamicQrCount,
      staticQrCount: entitlements.staticQrCount,
      monthlyScans,
    },
    entitlements,
  };
}
