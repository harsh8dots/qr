import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { qrModeSchema, qrStatusSchema } from '@qr-platform/shared';
import { requireAuth } from '../../middleware/auth';
import { apiRateLimiter } from '../../middleware/rate-limiters';
import { requireAdmin } from '../../middleware/roles';
import { asyncHandler, UnauthorizedError } from '../../utils/errors';
import {
  createPlanAdmin,
  getAdminOverview,
  getBillingSettingsAdmin,
  listAllPlansAdmin,
  listAllQrsAdmin,
  listPaymentsAdmin,
  listUsersAdmin,
  manageUserSubscriptionAdmin,
  toggleQrStatusAdmin,
  unlockQrAdmin,
  updateBillingSettingsAdmin,
  updatePlanAdmin,
  updateUserStatusAdmin,
} from './admin.service';

const uuidSchema = z.string().uuid('Invalid resource ID');

const featuresJsonSchema = z.object({
  customSlugEnabled: z.boolean().default(true),
  bulkEnabled: z.boolean().default(true),
  advancedQrFeatures: z.boolean().default(true),
  brandPresetsEnabled: z.boolean().default(true),
});

const createPlanSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens')
    .min(2)
    .max(64),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
  priceInrPaise: z.number().int().min(0).max(100000000),
  durationDays: z.number().int().min(1).max(36500),
  maxDynamicQrs: z.number().int().positive().nullable(),
  analyticsEnabled: z.boolean().default(true),
  featuresJson: featuresJsonSchema.default({}),
  badgeText: z.string().trim().max(40).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(10),
});

const updatePlanSchema = createPlanSchema.partial().omit({ slug: true }).extend({
  isArchived: z.boolean().optional(),
});

const updateSettingsSchema = z.object({
  freeDynamicQrLimit: z.number().int().min(0).max(10000).optional(),
  perQrUnlockPricePaise: z.number().int().min(100).max(10000000).optional(),
});

const manageSubSchema = z.object({
  action: z.enum(['GRANT', 'EXTEND', 'CANCEL', 'ADD_CREDITS']),
  planId: z.string().uuid().optional(),
  durationDays: z.number().int().min(1).max(36500).optional(),
  extendDays: z.number().int().min(1).max(36500).optional(),
  credits: z.number().int().min(1).max(1000).optional(),
});

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin, apiRateLimiter);

adminRouter.get(
  '/overview',
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await getAdminOverview();
    res.status(200).json({ success: true, data });
  })
);

adminRouter.get(
  '/plans',
  asyncHandler(async (_req: Request, res: Response) => {
    const plans = await listAllPlansAdmin();
    res.status(200).json({ success: true, data: plans });
  })
);

adminRouter.post(
  '/plans',
  asyncHandler(async (req: Request, res: Response) => {
    const input = createPlanSchema.parse(req.body);
    const created = await createPlanAdmin(input);
    res.status(201).json({ success: true, data: created });
  })
);

adminRouter.patch(
  '/plans/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const input = updatePlanSchema.parse(req.body);
    const updated = await updatePlanAdmin(id, input);
    res.status(200).json({ success: true, data: updated });
  })
);

adminRouter.delete(
  '/plans/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const archived = await updatePlanAdmin(id, { isActive: false, isArchived: true });
    res.status(200).json({ success: true, data: archived });
  })
);

adminRouter.get(
  '/billing-settings',
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await getBillingSettingsAdmin();
    res.status(200).json({ success: true, data });
  })
);

adminRouter.patch(
  '/billing-settings',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const input = updateSettingsSchema.parse(req.body);
    const updated = await updateBillingSettingsAdmin(req.auth.userId, input);
    res.status(200).json({ success: true, data: updated });
  })
);

adminRouter.get(
  '/users',
  asyncHandler(async (req: Request, res: Response) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        q: z.string().trim().max(200).optional(),
        role: z.enum(['USER', 'ADMIN']).optional(),
      })
      .parse(req.query);
    const data = await listUsersAdmin(query);
    res.status(200).json({ success: true, data });
  })
);

adminRouter.patch(
  '/users/:id/status',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const id = uuidSchema.parse(req.params.id);
    const body = z.object({ isActive: z.boolean() }).parse(req.body);
    const updated = await updateUserStatusAdmin(id, body.isActive, req.auth.userId);
    res.status(200).json({ success: true, data: updated });
  })
);

adminRouter.patch(
  '/users/:id/subscription',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const id = uuidSchema.parse(req.params.id);
    const body = manageSubSchema.parse(req.body);
    const result = await manageUserSubscriptionAdmin(req.auth.userId, id, body);
    res.status(200).json({ success: true, data: result });
  })
);

adminRouter.get(
  '/payments',
  asyncHandler(async (req: Request, res: Response) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(25),
        status: z.enum(['CREATED', 'PAID', 'FAILED', 'REFUNDED']).optional(),
        purpose: z.enum(['SUBSCRIPTION', 'QR_UNLOCK', 'DYNAMIC_CREDIT']).optional(),
      })
      .parse(req.query);
    const data = await listPaymentsAdmin(query);
    res.status(200).json({ success: true, data });
  })
);

adminRouter.get(
  '/qr-codes',
  asyncHandler(async (req: Request, res: Response) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(25),
        q: z.string().trim().max(200).optional(),
        status: qrStatusSchema.optional(),
        qrMode: qrModeSchema.optional(),
      })
      .parse(req.query);
    const data = await listAllQrsAdmin(query);
    res.status(200).json({ success: true, data });
  })
);

adminRouter.patch(
  '/qr-codes/:id/status',
  asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const body = z.object({ status: qrStatusSchema }).parse(req.body);
    const data = await toggleQrStatusAdmin(id, body.status);
    res.status(200).json({ success: true, data });
  })
);

adminRouter.post(
  '/qr-codes/:id/unlock',
  asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const data = await unlockQrAdmin(id);
    res.status(200).json({ success: true, data });
  })
);
