import type { QrCode } from '@prisma/client';
import { ensurePlatformDefaults } from '../../config/bootstrap';
import { prisma } from '../../config/prisma';
import { AppError, UnauthorizedError } from '../../utils/errors';

export class PaymentRequiredError extends AppError {
  constructor(message: string, details?: unknown) {
    super(402, message, 'PAYMENT_REQUIRED', details);
  }
}

export class SubscriptionRequiredError extends AppError {
  constructor(message = 'An active paid subscription is required to access analytics') {
    super(403, message, 'SUBSCRIPTION_REQUIRED', { requiredFeature: 'analytics' });
  }
}

export interface PlanFeatures {
  customSlugEnabled: boolean;
  bulkEnabled: boolean;
  advancedQrFeatures: boolean;
  brandPresetsEnabled: boolean;
}

export interface UserEntitlements {
  userId: string;
  role: 'USER' | 'ADMIN';
  isAdmin: boolean;
  isPaidSubscriber: boolean;
  subscriptionExpired: boolean;
  activePlan: {
    id: string | null;
    slug: string;
    name: string;
    priceInrPaise: number;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
  } | null;
  freeDynamicQrLimit: number;
  perQrUnlockPricePaise: number;
  extraDynamicCredits: number;
  dynamicQrCount: number;
  staticQrCount: number;
  dynamicQrAllowance: number | null; // null = unlimited
  canCreateDynamicQr: boolean;
  canAccessAnalytics: boolean;
  features: PlanFeatures;
}

function parsePlanFeatures(raw: unknown, fallbackPaid: boolean): PlanFeatures {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    customSlugEnabled:
      typeof obj.customSlugEnabled === 'boolean' ? obj.customSlugEnabled : fallbackPaid,
    bulkEnabled: typeof obj.bulkEnabled === 'boolean' ? obj.bulkEnabled : fallbackPaid,
    advancedQrFeatures:
      typeof obj.advancedQrFeatures === 'boolean' ? obj.advancedQrFeatures : true,
    brandPresetsEnabled:
      typeof obj.brandPresetsEnabled === 'boolean' ? obj.brandPresetsEnabled : true,
  };
}

export async function getUserEntitlements(userId: string): Promise<UserEntitlements> {
  await ensurePlatformDefaults();

  const [user, settings, latestSub, freePlan, dynamicQrCount, staticQrCount] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.billingSetting.findUnique({ where: { id: 1 } }),
      prisma.subscription.findFirst({
        where: { userId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
        include: { plan: true },
        orderBy: [{ currentPeriodEnd: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.subscriptionPlan.findUnique({ where: { slug: 'free' } }),
      prisma.qrCode.count({ where: { userId, qrMode: 'DYNAMIC' } }),
      prisma.qrCode.count({ where: { userId, qrMode: 'STATIC' } }),
    ]);

  if (!user) {
    throw new UnauthorizedError('User not found');
  }

  const now = new Date();
  const freeDynamicQrLimit = settings?.freeDynamicQrLimit ?? freePlan?.maxDynamicQrs ?? 10;
  const perQrUnlockPricePaise = settings?.perQrUnlockPricePaise ?? 900;
  const isAdmin = user.role === 'ADMIN';

  const isPaidRecord = Boolean(
    latestSub &&
      (latestSub.plan ? latestSub.plan.priceInrPaise > 0 : latestSub.planTier !== 'FREE')
  );
  const isPaidSubActive = Boolean(
    latestSub &&
      isPaidRecord &&
      ['ACTIVE', 'TRIALING'].includes(latestSub.status) &&
      latestSub.currentPeriodEnd > now
  );
  const subscriptionExpired = Boolean(
    latestSub && isPaidRecord && latestSub.currentPeriodEnd <= now
  );

  const isPaidSubscriber = isAdmin || isPaidSubActive;

  let dynamicQrAllowance: number | null = freeDynamicQrLimit + user.extraDynamicCredits;
  if (isAdmin) {
    dynamicQrAllowance = null;
  } else if (isPaidSubActive && latestSub) {
    const planMax = latestSub.plan ? latestSub.plan.maxDynamicQrs : latestSub.maxDynamicQrs;
    dynamicQrAllowance = planMax === null ? null : planMax + user.extraDynamicCredits;
  }

  const canCreateDynamicQr =
    dynamicQrAllowance === null ? true : dynamicQrCount < dynamicQrAllowance;

  const canAccessAnalytics = isAdmin
    ? true
    : isPaidSubActive
      ? Boolean(latestSub?.plan ? latestSub.plan.analyticsEnabled : latestSub?.analyticsEnabled)
      : false;

  const features: PlanFeatures = isAdmin
    ? {
        customSlugEnabled: true,
        bulkEnabled: true,
        advancedQrFeatures: true,
        brandPresetsEnabled: true,
      }
    : isPaidSubActive
      ? parsePlanFeatures(latestSub?.plan?.featuresJson, true)
      : parsePlanFeatures(freePlan?.featuresJson, false);

  const activePlan =
    isPaidSubActive && latestSub
      ? {
          id: latestSub.planId,
          slug: latestSub.plan?.slug ?? latestSub.planTier.toLowerCase(),
          name: latestSub.plan?.name ?? latestSub.planTier,
          priceInrPaise: latestSub.plan?.priceInrPaise ?? 0,
          currentPeriodStart: latestSub.currentPeriodStart,
          currentPeriodEnd: latestSub.currentPeriodEnd,
        }
      : {
          id: freePlan?.id ?? null,
          slug: freePlan?.slug ?? 'free',
          name: freePlan?.name ?? 'Free',
          priceInrPaise: 0,
          currentPeriodStart: user.createdAt,
          currentPeriodEnd: new Date(user.createdAt.getTime() + 36500 * 86400000),
        };

  return {
    userId: user.id,
    role: user.role,
    isAdmin,
    isPaidSubscriber,
    subscriptionExpired,
    activePlan,
    freeDynamicQrLimit,
    perQrUnlockPricePaise,
    extraDynamicCredits: user.extraDynamicCredits,
    dynamicQrCount,
    staticQrCount,
    dynamicQrAllowance,
    canCreateDynamicQr,
    canAccessAnalytics,
    features,
  };
}

/**
 * Checks whether a specific QR code's destination is editable by its owner right now.
 * - Admin or active paid subscriber: all QRs editable.
 * - Unlocked via Rs.9 per-QR or admin grant: editable permanently.
 * - Static QR without active subscription or unlock: locked.
 * - Dynamic QR within free quota + extra credits: editable.
 */
export async function canEditQrWithEntitlements(
  entitlements: UserEntitlements,
  qr: Pick<QrCode, 'id' | 'userId' | 'qrMode' | 'isUnlockedPaid' | 'createdAt'>
): Promise<{ allowed: boolean; reason?: string }> {
  if (entitlements.isAdmin || entitlements.isPaidSubscriber || qr.isUnlockedPaid) {
    return { allowed: true };
  }

  if (qr.qrMode === 'STATIC') {
    const rupees = Math.round(entitlements.perQrUnlockPricePaise / 100);
    return {
      allowed: false,
      reason: `Static QR editing is locked. Pay ₹${rupees} to unlock this QR permanently or upgrade to a subscription plan.`,
    };
  }

  // Dynamic QR when subscription is free/expired: allow first (freeLimit + extraCredits) dynamic QRs
  const freeSlotAllowance = entitlements.freeDynamicQrLimit + entitlements.extraDynamicCredits;
  const nonPaidDynamicQrs = await prisma.qrCode.findMany({
    where: {
      userId: qr.userId,
      qrMode: 'DYNAMIC',
      isUnlockedPaid: false,
    },
    orderBy: { createdAt: 'asc' },
    take: Math.max(0, freeSlotAllowance),
    select: { id: true },
  });

  if (nonPaidDynamicQrs.some((item) => item.id === qr.id)) {
    return { allowed: true };
  }

  const rupees = Math.round(entitlements.perQrUnlockPricePaise / 100);
  return {
    allowed: false,
    reason: `This QR exceeds your free Dynamic QR limit (${freeSlotAllowance}). Renew your subscription or unlock this QR for ₹${rupees}.`,
  };
}

export async function assertCanEditQr(
  userId: string,
  qr: Pick<QrCode, 'id' | 'userId' | 'qrMode' | 'isUnlockedPaid' | 'createdAt'>
): Promise<UserEntitlements> {
  const entitlements = await getUserEntitlements(userId);
  const check = await canEditQrWithEntitlements(entitlements, qr);
  if (!check.allowed) {
    throw new PaymentRequiredError(check.reason ?? 'Upgrade required to edit this QR', {
      qrId: qr.id,
      perQrUnlockPricePaise: entitlements.perQrUnlockPricePaise,
    });
  }
  return entitlements;
}
