import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { apiRateLimiter } from '../../middleware/rate-limiters';
import { asyncHandler, UnauthorizedError } from '../../utils/errors';
import {
  completeDemoRazorpayPayment,
  createRazorpayOrder,
  getUserBillingStatus,
  listPublicPlansAndSettings,
  markRazorpayOrderFailed,
  processRazorpayWebhook,
  verifyAndCaptureRazorpayPayment,
} from './billing.service';

const createOrderSchema = z.object({
  purpose: z.enum(['SUBSCRIPTION', 'QR_UNLOCK', 'DYNAMIC_CREDIT']),
  planId: z.string().uuid().optional(),
  qrCodeId: z.string().uuid().optional(),
  quantity: z.number().int().min(1).max(20).optional(),
});

const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

const failPaymentSchema = z.object({
  razorpayOrderId: z.string().min(1),
  reason: z.string().max(500).optional(),
});

export const plansRouter = Router();

plansRouter.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await listPublicPlansAndSettings();
    res.status(200).json({ success: true, data });
  })
);

export const billingRouter = Router();

billingRouter.use(requireAuth, apiRateLimiter);

billingRouter.get(
  '/status',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const data = await getUserBillingStatus(req.auth.userId);
    res.status(200).json({ success: true, data });
  })
);

billingRouter.post(
  '/razorpay/create-order',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const input = createOrderSchema.parse(req.body);
    const data = await createRazorpayOrder(req.auth.userId, input);
    res.status(201).json({ success: true, data });
  })
);

billingRouter.post(
  '/razorpay/verify',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const input = verifyPaymentSchema.parse(req.body);
    const data = await verifyAndCaptureRazorpayPayment(req.auth.userId, input);
    res.status(200).json({ success: true, data });
  })
);

billingRouter.post(
  '/razorpay/fail',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const input = failPaymentSchema.parse(req.body);
    const tx = await markRazorpayOrderFailed(req.auth.userId, input.razorpayOrderId, input.reason);
    res.status(200).json({ success: true, data: tx });
  })
);

billingRouter.post(
  '/razorpay/demo-complete',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const { razorpayOrderId } = z.object({ razorpayOrderId: z.string().min(1) }).parse(req.body);
    const data = await completeDemoRazorpayPayment(req.auth.userId, razorpayOrderId);
    res.status(200).json({ success: true, data });
  })
);

export async function handleRazorpayWebhookRequest(req: Request, res: Response): Promise<void> {
  const signature = req.headers['x-razorpay-signature'] as string | undefined;
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(JSON.stringify(req.body ?? {}), 'utf-8');
  const result = await processRazorpayWebhook(rawBody, signature);
  res.status(200).json({ success: true, data: result });
}
