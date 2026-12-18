import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import Razorpay from 'razorpay';
import { ensurePlatformDefaults } from '../../config/bootstrap';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors';
import { getUserEntitlements } from './entitlement.service';

export interface RazorpayOrderGateway {
  createOrder(params: {
    amount: number;
    currency: string;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<{ id: string }>;
}

function extractRazorpayErrorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as {
      error?: { description?: string; reason?: string; code?: string };
      description?: string;
      message?: string;
    };
    if (e.error?.description) return e.error.description;
    if (e.error?.reason) return e.error.reason;
    if (e.description) return e.description;
    if (e.message) return e.message;
  }
  return 'Order creation failed on Razorpay';
}

function getDefaultRazorpayGateway(): RazorpayOrderGateway {
  const keyId = env.RAZORPAY_KEY_ID.trim();
  const keySecret = env.RAZORPAY_KEY_SECRET.trim();
  if (!keyId || !keySecret) {
    throw new BadRequestError(
      'Razorpay is not configured (missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET). Set valid Razorpay API keys or enable RAZORPAY_DEMO_MODE=true for sandbox testing.'
    );
  }
  let instance: Razorpay;
  try {
    instance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  } catch (err) {
    throw new BadRequestError(
      `Invalid Razorpay client configuration: ${extractRazorpayErrorMessage(err)}`
    );
  }
  return {
    createOrder: async (params) => {
      try {
        const order = await instance.orders.create({
          amount: params.amount,
          currency: params.currency,
          receipt: params.receipt,
          notes: params.notes,
        });
        return { id: order.id };
      } catch (err) {
        const detail = extractRazorpayErrorMessage(err);
        throw new BadRequestError(
          `Razorpay error: ${detail}. Replace dummy/invalid RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET with real Razorpay keys, or set RAZORPAY_DEMO_MODE=true on the backend.`
        );
      }
    },
  };
}

export function verifyHmacSha256Signature(
  payload: string | Buffer,
  expectedSignature: string,
  secret: string
): boolean {
  if (!expectedSignature || !secret) return false;
  const computed = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(computed, 'utf-8');
  const b = Buffer.from(expectedSignature.trim(), 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function listPublicPlansAndSettings() {
  await ensurePlatformDefaults();
  const [plans, settings] = await Promise.all([
    prisma.subscriptionPlan.findMany({
      where: { isActive: true, isArchived: false },
      orderBy: [{ sortOrder: 'asc' }, { priceInrPaise: 'asc' }],
    }),
    prisma.billingSetting.findUnique({ where: { id: 1 } }),
  ]);

  return {
    plans,
    settings: {
      freeDynamicQrLimit: settings?.freeDynamicQrLimit ?? 10,
      perQrUnlockPricePaise: settings?.perQrUnlockPricePaise ?? 900,
      currency: settings?.currency ?? 'INR',
    },
    razorpayKeyId: env.RAZORPAY_KEY_ID || null,
    demoMode: env.RAZORPAY_DEMO_MODE === 'true',
    razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID.trim() && env.RAZORPAY_KEY_SECRET.trim()),
  };
}

export async function getUserBillingStatus(userId: string) {
  const [entitlements, transactions, unlocks] = await Promise.all([
    getUserEntitlements(userId),
    prisma.paymentTransaction.findMany({
      where: { userId },
      include: {
        plan: { select: { id: true, name: true, slug: true } },
        qrCode: { select: { id: true, title: true, shortCode: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    prisma.qrUnlock.findMany({
      where: { userId },
      include: {
        qrCode: { select: { id: true, title: true, shortCode: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return {
    entitlements,
    razorpayKeyId: env.RAZORPAY_KEY_ID || null,
    transactions,
    unlocks,
  };
}

export interface CreateOrderInput {
  purpose: 'SUBSCRIPTION' | 'QR_UNLOCK' | 'DYNAMIC_CREDIT';
  planId?: string;
  qrCodeId?: string;
  quantity?: number;
}

export async function createRazorpayOrder(
  userId: string,
  input: CreateOrderInput,
  gatewayOverride?: RazorpayOrderGateway
) {
  await ensurePlatformDefaults();

  const [user, settings] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.billingSetting.findUnique({ where: { id: 1 } }),
  ]);
  if (!user) throw new UnauthorizedError('User not found');

  const currency = (settings?.currency ?? 'INR').trim() || 'INR';
  const perQrPaise = settings?.perQrUnlockPricePaise ?? 900;

  let amountPaise = 0;
  let planId: string | null = null;
  let qrCodeId: string | null = null;
  let description = '';
  let metadata: Record<string, unknown> = {};

  if (input.purpose === 'SUBSCRIPTION') {
    if (!input.planId) {
      throw new BadRequestError('planId is required for subscription checkout');
    }
    const plan = await prisma.subscriptionPlan.findFirst({
      where: { id: input.planId, isActive: true, isArchived: false },
    });
    if (!plan) {
      throw new NotFoundError('Selected subscription plan was not found or is inactive');
    }
    if (plan.priceInrPaise <= 0) {
      throw new BadRequestError('Free plan does not require payment');
    }
    amountPaise = plan.priceInrPaise;
    planId = plan.id;
    description = `QRForge ${plan.name} (${plan.durationDays} days)`;
    metadata = { planSlug: plan.slug, durationDays: plan.durationDays };
  } else if (input.purpose === 'QR_UNLOCK') {
    if (!input.qrCodeId) {
      throw new BadRequestError('qrCodeId is required to unlock a QR code');
    }
    const qr = await prisma.qrCode.findFirst({
      where: { id: input.qrCodeId, userId },
    });
    if (!qr) {
      throw new NotFoundError('QR code not found');
    }
    if (qr.isUnlockedPaid) {
      throw new ConflictError('This QR code is already permanently unlocked');
    }
    amountPaise = perQrPaise;
    qrCodeId = qr.id;
    description = `Unlock QR Editing: ${qr.title}`;
    metadata = { qrTitle: qr.title, shortCode: qr.shortCode };
  } else {
    const qty = Math.min(Math.max(input.quantity ?? 1, 1), 20);
    amountPaise = perQrPaise * qty;
    description = `${qty} Dynamic QR Credit${qty > 1 ? 's' : ''}`;
    metadata = { quantity: qty };
  }

  const isDemoMode = !gatewayOverride && env.RAZORPAY_DEMO_MODE === 'true';
  const receipt = `qrf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  const order = isDemoMode
    ? { id: `order_demo_${Date.now()}_${crypto.randomBytes(4).toString('hex')}` }
    : await (gatewayOverride ?? getDefaultRazorpayGateway()).createOrder({
        amount: amountPaise,
        currency,
        receipt,
        notes: {
          userId,
          purpose: input.purpose,
          ...(planId ? { planId } : {}),
          ...(qrCodeId ? { qrCodeId } : {}),
        },
      });

  const tx = await prisma.paymentTransaction.create({
    data: {
      userId,
      purpose: input.purpose,
      planId,
      qrCodeId,
      amountPaise,
      currency,
      razorpayOrderId: order.id,
      status: 'CREATED',
      metadata: metadata as Prisma.InputJsonValue,
    },
  });

  return {
    transactionId: tx.id,
    razorpayOrderId: order.id,
    amountPaise,
    currency,
    keyId: env.RAZORPAY_KEY_ID || null,
    demoMode: isDemoMode,
    purpose: input.purpose,
    description,
    prefill: {
      name: user.fullName,
      email: user.email,
    },
  };
}

export async function activatePaidTransaction(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const paymentTx = await tx.paymentTransaction.findUnique({
      where: { razorpayOrderId: params.razorpayOrderId },
      include: { plan: true },
    });
    if (!paymentTx) {
      throw new NotFoundError('Payment order record not found');
    }

    // Idempotent duplicate payment protection
    if (paymentTx.status === 'PAID') {
      return { alreadyProcessed: true, transaction: paymentTx };
    }

    // Check if this payment ID was already applied to another order
    if (params.razorpayPaymentId) {
      const dupPayment = await tx.paymentTransaction.findUnique({
        where: { razorpayPaymentId: params.razorpayPaymentId },
      });
      if (dupPayment && dupPayment.id !== paymentTx.id) {
        throw new ConflictError('Duplicate Razorpay payment ID detected');
      }
    }

    const now = new Date();
    const updatedTx = await tx.paymentTransaction.update({
      where: { id: paymentTx.id },
      data: {
        status: 'PAID',
        razorpayPaymentId: params.razorpayPaymentId,
        razorpaySignature: params.razorpaySignature ?? null,
        paidAt: now,
      },
    });

    if (paymentTx.purpose === 'SUBSCRIPTION' && paymentTx.plan) {
      const plan = paymentTx.plan;
      const existingActive = await tx.subscription.findFirst({
        where: {
          userId: paymentTx.userId,
          status: { in: ['ACTIVE', 'TRIALING'] },
          currentPeriodEnd: { gt: now },
          plan: { priceInrPaise: { gt: 0 } },
        },
        orderBy: { currentPeriodEnd: 'desc' },
      });

      const periodStart =
        existingActive && existingActive.currentPeriodEnd > now
          ? existingActive.currentPeriodEnd
          : now;
      const periodEnd = new Date(periodStart.getTime() + plan.durationDays * 86400000);

      await tx.subscription.updateMany({
        where: {
          userId: paymentTx.userId,
          status: { in: ['ACTIVE', 'TRIALING'] },
        },
        data: { status: 'CANCELED' },
      });

      await tx.subscription.create({
        data: {
          userId: paymentTx.userId,
          planId: plan.id,
          planTier: 'PRO',
          status: 'ACTIVE',
          maxDynamicQrs: plan.maxDynamicQrs,
          maxMonthlyScans: 1000000,
          analyticsEnabled: plan.analyticsEnabled,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          externalCustomerId: paymentTx.userId,
          externalSubscriptionId: params.razorpayPaymentId,
        },
      });
    } else if (paymentTx.purpose === 'QR_UNLOCK' && paymentTx.qrCodeId) {
      const qr = await tx.qrCode.findUnique({ where: { id: paymentTx.qrCodeId } });
      if (qr) {
        await tx.qrCode.update({
          where: { id: qr.id },
          data: {
            qrMode: 'DYNAMIC',
            isUnlockedPaid: true,
            unlockedAt: now,
          },
        });

        await tx.qrUnlock.upsert({
          where: { qrCodeId: qr.id },
          update: { transactionId: updatedTx.id },
          create: {
            userId: paymentTx.userId,
            qrCodeId: qr.id,
            transactionId: updatedTx.id,
            unlockedVia: 'RAZORPAY_PER_QR',
          },
        });
      }
    } else if (paymentTx.purpose === 'DYNAMIC_CREDIT') {
      const meta = (paymentTx.metadata ?? {}) as Record<string, unknown>;
      const qty = typeof meta.quantity === 'number' && meta.quantity > 0 ? meta.quantity : 1;
      await tx.user.update({
        where: { id: paymentTx.userId },
        data: { extraDynamicCredits: { increment: qty } },
      });
    }

    return { alreadyProcessed: false, transaction: updatedTx };
  });
}

export async function verifyAndCaptureRazorpayPayment(
  userId: string,
  input: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
  secretOverride?: string
) {
  const existing = await prisma.paymentTransaction.findFirst({
    where: { razorpayOrderId: input.razorpayOrderId, userId },
  });
  if (!existing) {
    throw new NotFoundError('Payment order not found');
  }

  const secret = secretOverride ?? env.RAZORPAY_KEY_SECRET;
  const payload = `${input.razorpayOrderId}|${input.razorpayPaymentId}`;
  const valid = verifyHmacSha256Signature(payload, input.razorpaySignature, secret);

  if (!valid) {
    if (existing.status === 'CREATED') {
      await prisma.paymentTransaction.update({
        where: { id: existing.id },
        data: {
          status: 'FAILED',
          failureReason: 'Signature verification failed',
        },
      });
    }
    throw new BadRequestError('Invalid Razorpay payment signature');
  }

  const result = await activatePaidTransaction({
    razorpayOrderId: input.razorpayOrderId,
    razorpayPaymentId: input.razorpayPaymentId,
    razorpaySignature: input.razorpaySignature,
  });

  const entitlements = await getUserEntitlements(userId);

  return {
    verified: true,
    alreadyProcessed: result.alreadyProcessed,
    transaction: result.transaction,
    entitlements,
  };
}

export async function completeDemoRazorpayPayment(userId: string, razorpayOrderId: string) {
  if (env.RAZORPAY_DEMO_MODE !== 'true') {
    throw new BadRequestError('Demo payment mode is disabled on this server');
  }
  if (!razorpayOrderId.startsWith('order_demo_')) {
    throw new BadRequestError('Invalid demo order ID');
  }

  const existing = await prisma.paymentTransaction.findFirst({
    where: { razorpayOrderId, userId },
  });
  if (!existing) {
    throw new NotFoundError('Payment order not found');
  }

  const fakePaymentId = `pay_demo_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const result = await activatePaidTransaction({
    razorpayOrderId,
    razorpayPaymentId: fakePaymentId,
    razorpaySignature: 'demo_mode_verified',
  });

  const entitlements = await getUserEntitlements(userId);
  return {
    verified: true,
    alreadyProcessed: result.alreadyProcessed,
    transaction: result.transaction,
    entitlements,
  };
}

export async function markRazorpayOrderFailed(
  userId: string,
  razorpayOrderId: string,
  reason?: string
) {
  const tx = await prisma.paymentTransaction.findFirst({
    where: { razorpayOrderId, userId },
  });
  if (!tx) throw new NotFoundError('Payment order not found');
  if (tx.status === 'PAID') return tx;

  return prisma.paymentTransaction.update({
    where: { id: tx.id },
    data: {
      status: 'FAILED',
      failureReason: reason?.slice(0, 500) ?? 'Payment cancelled or failed',
    },
  });
}

export async function processRazorpayWebhook(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secretOverride?: string
) {
  const secret = secretOverride ?? env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    throw new BadRequestError('Razorpay webhook secret is not configured');
  }
  if (!signatureHeader || !verifyHmacSha256Signature(rawBody, signatureHeader, secret)) {
    throw new UnauthorizedError('Invalid Razorpay webhook signature');
  }

  const event = JSON.parse(rawBody.toString('utf-8')) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          error_description?: string;
        };
      };
    };
  };

  const paymentEntity = event.payload?.payment?.entity;
  const orderId = paymentEntity?.order_id;
  const paymentId = paymentEntity?.id;

  if (!orderId) {
    return { received: true, ignored: true };
  }

  let alreadyProcessed = false;
  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    if (paymentId) {
      const txRes = await activatePaidTransaction({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
      });
      alreadyProcessed = txRes.alreadyProcessed;
    }
  } else if (event.event === 'payment.failed') {
    await prisma.paymentTransaction.updateMany({
      where: { razorpayOrderId: orderId, status: 'CREATED' },
      data: {
        status: 'FAILED',
        razorpayPaymentId: paymentId ?? undefined,
        failureReason: paymentEntity?.error_description?.slice(0, 500) ?? 'Webhook: payment failed',
      },
    });
  }

  return { received: true, event: event.event, alreadyProcessed };
}
