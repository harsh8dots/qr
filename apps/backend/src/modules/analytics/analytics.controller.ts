import type { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../../utils/errors';
import {
  getOverviewAnalytics,
  getQrAnalytics,
  getQrScanLogs,
} from './analytics.service';

const uuidParamSchema = z.string().uuid('Invalid QR code ID format');

const qrAnalyticsQuerySchema = z.object({
  range: z.enum(['7d', '30d', '90d', 'all']).default('30d'),
  granularity: z.enum(['day', 'week', 'month']).default('day'),
  excludeBots: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const scanLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  excludeBots: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export async function handleOverviewAnalytics(req: Request, res: Response): Promise<void> {
  if (!req.auth?.userId) throw new UnauthorizedError();
  const data = await getOverviewAnalytics(req.auth.userId);
  res.status(200).json({ success: true, data });
}

export async function handleQrAnalytics(req: Request, res: Response): Promise<void> {
  if (!req.auth?.userId) throw new UnauthorizedError();
  const qrId = uuidParamSchema.parse(req.params.id);
  const query = qrAnalyticsQuerySchema.parse(req.query);
  const data = await getQrAnalytics(req.auth.userId, qrId, query);
  res.status(200).json({ success: true, data });
}

export async function handleQrScanLogs(req: Request, res: Response): Promise<void> {
  if (!req.auth?.userId) throw new UnauthorizedError();
  const qrId = uuidParamSchema.parse(req.params.id);
  const query = scanLogsQuerySchema.parse(req.query);
  const data = await getQrScanLogs(req.auth.userId, qrId, query);
  res.status(200).json({ success: true, data });
}
