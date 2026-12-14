import { Prisma } from '@prisma/client';
import { formatPermanentRedirectUrl } from '@qr-platform/shared';
import { ensurePlatformDefaults } from '../../config/bootstrap';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';

export async function getAdminOverview() {
  await ensurePlatformDefaults();
  const now = new Date();

  const [
    totalUsers,
    activePaidSubs,
    totalQrCodes,
    dynamicQrCodes,
    scansAgg,
    revenueAgg,
    paidCount,
    failedCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.subscription.count({
      where: {
        status: { in: ['ACTIVE', 'TRIALING'] },
        currentPeriodEnd: { gt: now },
        plan: { priceInrPaise: { gt: 0 } },
      },
    }),
    prisma.qrCode.count(),
    prisma.qrCode.count({ where: { qrMode: 'DYNAMIC' } }),
    prisma.qrCode.aggregate({ _sum: { totalScans: true } }),
    prisma.paymentTransaction.aggregate({
      where: { status: 'PAID' },
      _sum: { amountPaise: true },
    }),
    prisma.paymentTransaction.count({ where: { status: 'PAID' } }),
    prisma.paymentTransaction.count({ where: { status: 'FAILED' } }),
  ]);

  return {
    totalUsers,
    activePaidSubscribers: activePaidSubs,
    totalQrCodes,
    dynamicQrCodes,
    staticQrCodes: totalQrCodes - dynamicQrCodes,
    totalScans: Number(scansAgg._sum.totalScans ?? 0n),
    totalRevenuePaise: revenueAgg._sum.amountPaise ?? 0,
    paidTransactionsCount: paidCount,
    failedTransactionsCount: failedCount,
  };
}

export async function listAllPlansAdmin() {
  await ensurePlatformDefaults();
  return prisma.subscriptionPlan.findMany({
    orderBy: [{ sortOrder: 'asc' }, { priceInrPaise: 'asc' }],
  });
}

export async function createPlanAdmin(input: {
  slug: string;
  name: string;
  description?: string;
  priceInrPaise: number;
  durationDays: number;
  maxDynamicQrs: number | null;
  analyticsEnabled: boolean;
  featuresJson: Record<string, boolean>;
  badgeText?: string | null;
  isActive: boolean;
  sortOrder: number;
}) {
  const existing = await prisma.subscriptionPlan.findUnique({ where: { slug: input.slug } });
  if (existing) {
    throw new ConflictError(`A plan with slug "${input.slug}" already exists`);
  }

  return prisma.subscriptionPlan.create({
    data: {
      slug: input.slug,
      name: input.name,
      description: input.description ?? null,
      priceInrPaise: input.priceInrPaise,
      durationDays: input.durationDays,
      maxDynamicQrs: input.maxDynamicQrs,
      analyticsEnabled: input.analyticsEnabled,
      featuresJson: input.featuresJson as Prisma.InputJsonValue,
      badgeText: input.badgeText ?? null,
      isActive: input.isActive,
      isArchived: false,
      sortOrder: input.sortOrder,
    },
  });
}

export async function updatePlanAdmin(
  planId: string,
  input: Partial<{
    name: string;
    description: string | null;
    priceInrPaise: number;
    durationDays: number;
    maxDynamicQrs: number | null;
    analyticsEnabled: boolean;
    featuresJson: Record<string, boolean>;
    badgeText: string | null;
    isActive: boolean;
    isArchived: boolean;
    sortOrder: number;
  }>
) {
  const existing = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!existing) throw new NotFoundError('Subscription plan not found');

  return prisma.subscriptionPlan.update({
    where: { id: planId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.priceInrPaise !== undefined ? { priceInrPaise: input.priceInrPaise } : {}),
      ...(input.durationDays !== undefined ? { durationDays: input.durationDays } : {}),
      ...(input.maxDynamicQrs !== undefined ? { maxDynamicQrs: input.maxDynamicQrs } : {}),
      ...(input.analyticsEnabled !== undefined
        ? { analyticsEnabled: input.analyticsEnabled }
        : {}),
      ...(input.featuresJson !== undefined
        ? { featuresJson: input.featuresJson as Prisma.InputJsonValue }
        : {}),
      ...(input.badgeText !== undefined ? { badgeText: input.badgeText } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
}

export async function getBillingSettingsAdmin() {
  await ensurePlatformDefaults();
  return prisma.billingSetting.findUnique({ where: { id: 1 } });
}

export async function updateBillingSettingsAdmin(
  adminId: string,
  input: {
    freeDynamicQrLimit?: number;
    perQrUnlockPricePaise?: number;
  }
) {
  await ensurePlatformDefaults();
  return prisma.billingSetting.update({
    where: { id: 1 },
    data: {
      ...(input.freeDynamicQrLimit !== undefined
        ? { freeDynamicQrLimit: input.freeDynamicQrLimit }
        : {}),
      ...(input.perQrUnlockPricePaise !== undefined
        ? { perQrUnlockPricePaise: input.perQrUnlockPricePaise }
        : {}),
      updatedBy: adminId,
    },
  });
}

export async function listUsersAdmin(query: {
  page: number;
  limit: number;
  q?: string;
  role?: 'USER' | 'ADMIN';
}) {
  const where: Prisma.UserWhereInput = {};
  if (query.role) where.role = query.role;
  if (query.q?.trim()) {
    const s = query.q.trim();
    where.OR = [
      { email: { contains: s, mode: 'insensitive' } },
      { fullName: { contains: s, mode: 'insensitive' } },
    ];
  }

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: {
        subscriptions: {
          include: { plan: true },
          orderBy: [{ currentPeriodEnd: 'desc' }, { createdAt: 'desc' }],
          take: 1,
        },
        _count: { select: { qrCodes: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
  ]);

  const now = new Date();
  return {
    items: users.map((u) => {
      const sub = u.subscriptions[0] ?? null;
      const isPaidActive = Boolean(
        sub &&
          ['ACTIVE', 'TRIALING'].includes(sub.status) &&
          sub.currentPeriodEnd > now &&
          (sub.plan ? sub.plan.priceInrPaise > 0 : sub.planTier !== 'FREE')
      );
      return {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        isActive: u.isActive,
        extraDynamicCredits: u.extraDynamicCredits,
        qrCount: u._count.qrCodes,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        subscription: sub
          ? {
              id: sub.id,
              planId: sub.planId,
              planName: sub.plan?.name ?? sub.planTier,
              status: sub.status,
              isPaidActive,
              currentPeriodEnd: sub.currentPeriodEnd,
              analyticsEnabled: sub.analyticsEnabled,
            }
          : null,
      };
    }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function updateUserStatusAdmin(userId: string, isActive: boolean, adminId: string) {
  if (userId === adminId && !isActive) {
    throw new BadRequestError('You cannot suspend your own active admin account');
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User not found');

  return prisma.user.update({
    where: { id: userId },
    data: { isActive },
    select: { id: true, email: true, isActive: true, role: true },
  });
}

export async function manageUserSubscriptionAdmin(
  adminId: string,
  targetUserId: string,
  input: {
    action: 'GRANT' | 'EXTEND' | 'CANCEL' | 'ADD_CREDITS';
    planId?: string;
    durationDays?: number;
    extendDays?: number;
    credits?: number;
  }
) {
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw new NotFoundError('User not found');

  const now = new Date();

  if (input.action === 'ADD_CREDITS') {
    const qty = input.credits ?? 1;
    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: { extraDynamicCredits: { increment: qty } },
      select: { id: true, extraDynamicCredits: true },
    });
    return { updatedUser: updated };
  }

  if (input.action === 'CANCEL') {
    await prisma.subscription.updateMany({
      where: { userId: targetUserId, status: { in: ['ACTIVE', 'TRIALING'] } },
      data: { status: 'CANCELED', currentPeriodEnd: now },
    });
    return { canceled: true };
  }

  if (input.action === 'EXTEND') {
    const days = input.extendDays ?? 30;
    const current = await prisma.subscription.findFirst({
      where: { userId: targetUserId, status: { in: ['ACTIVE', 'TRIALING'] } },
      orderBy: { currentPeriodEnd: 'desc' },
    });
    if (!current) {
      throw new NotFoundError('No active subscription found to extend');
    }
    const baseDate = current.currentPeriodEnd > now ? current.currentPeriodEnd : now;
    const nextEnd = new Date(baseDate.getTime() + days * 86400000);
    const updated = await prisma.subscription.update({
      where: { id: current.id },
      data: { currentPeriodEnd: nextEnd, grantedByAdminId: adminId },
    });
    return { subscription: updated };
  }

  // GRANT
  if (!input.planId) {
    throw new BadRequestError('planId is required to grant a subscription');
  }
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: input.planId } });
  if (!plan) throw new NotFoundError('Subscription plan not found');

  const days = input.durationDays ?? plan.durationDays;
  const end = new Date(now.getTime() + days * 86400000);

  const createdSub = await prisma.$transaction(async (tx) => {
    await tx.subscription.updateMany({
      where: { userId: targetUserId, status: { in: ['ACTIVE', 'TRIALING'] } },
      data: { status: 'CANCELED' },
    });
    return tx.subscription.create({
      data: {
        userId: targetUserId,
        planId: plan.id,
        planTier: plan.priceInrPaise > 0 ? 'PRO' : 'FREE',
        status: 'ACTIVE',
        maxDynamicQrs: plan.maxDynamicQrs,
        maxMonthlyScans: 1000000,
        analyticsEnabled: plan.analyticsEnabled,
        currentPeriodStart: now,
        currentPeriodEnd: end,
        grantedByAdminId: adminId,
      },
      include: { plan: true },
    });
  });

  return { subscription: createdSub };
}

export async function listPaymentsAdmin(query: {
  page: number;
  limit: number;
  status?: 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED';
  purpose?: 'SUBSCRIPTION' | 'QR_UNLOCK' | 'DYNAMIC_CREDIT';
}) {
  const where: Prisma.PaymentTransactionWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.purpose) where.purpose = query.purpose;

  const [total, items, revenueAgg] = await Promise.all([
    prisma.paymentTransaction.count({ where }),
    prisma.paymentTransaction.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        plan: { select: { id: true, name: true, slug: true } },
        qrCode: { select: { id: true, title: true, shortCode: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.paymentTransaction.aggregate({
      where: { status: 'PAID' },
      _sum: { amountPaise: true },
    }),
  ]);

  return {
    totalRevenuePaise: revenueAgg._sum.amountPaise ?? 0,
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listAllQrsAdmin(query: {
  page: number;
  limit: number;
  q?: string;
  status?: 'ACTIVE' | 'INACTIVE';
  qrMode?: 'DYNAMIC' | 'STATIC';
}) {
  const where: Prisma.QrCodeWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.qrMode) where.qrMode = query.qrMode;
  if (query.q?.trim()) {
    const s = query.q.trim();
    where.OR = [
      { title: { contains: s, mode: 'insensitive' } },
      { shortCode: { contains: s, mode: 'insensitive' } },
      { customSlug: { contains: s, mode: 'insensitive' } },
      { user: { email: { contains: s, mode: 'insensitive' } } },
      { currentDestination: { destinationUrl: { contains: s, mode: 'insensitive' } } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.qrCode.count({ where }),
    prisma.qrCode.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        currentDestination: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
  ]);

  return {
    items: rows.map((qr) => ({
      id: qr.id,
      title: qr.title,
      shortCode: qr.shortCode,
      customSlug: qr.customSlug,
      qrMode: qr.qrMode,
      qrType: qr.qrType,
      status: qr.status,
      isUnlockedPaid: qr.isUnlockedPaid,
      totalScans: Number(qr.totalScans),
      permanentUrl: formatPermanentRedirectUrl(
        env.QR_REDIRECT_BASE_URL,
        qr.customSlug || qr.shortCode
      ),
      destinationUrl: qr.currentDestination?.destinationUrl ?? null,
      owner: qr.user,
      createdAt: qr.createdAt,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function toggleQrStatusAdmin(qrId: string, status: 'ACTIVE' | 'INACTIVE') {
  const qr = await prisma.qrCode.findUnique({ where: { id: qrId } });
  if (!qr) throw new NotFoundError('QR code not found');

  const updated = await prisma.qrCode.update({
    where: { id: qrId },
    data: { status },
  });
  return { id: updated.id, status: updated.status };
}

export async function unlockQrAdmin(qrId: string) {
  const qr = await prisma.qrCode.findUnique({ where: { id: qrId } });
  if (!qr) throw new NotFoundError('QR code not found');

  const now = new Date();
  await prisma.$transaction([
    prisma.qrCode.update({
      where: { id: qrId },
      data: {
        qrMode: 'DYNAMIC',
        isUnlockedPaid: true,
        unlockedAt: now,
      },
    }),
    prisma.qrUnlock.upsert({
      where: { qrCodeId: qrId },
      update: {},
      create: {
        userId: qr.userId,
        qrCodeId: qrId,
        unlockedVia: 'ADMIN_GRANT',
      },
    }),
  ]);

  return { id: qrId, qrMode: 'DYNAMIC', isUnlockedPaid: true };
}
