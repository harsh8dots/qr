import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { apiRateLimiter } from '../../middleware/rate-limiters';
import { asyncHandler } from '../../utils/errors';
import {
  handleOverviewAnalytics,
  handleQrAnalytics,
  handleQrScanLogs,
} from './analytics.controller';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth, apiRateLimiter);

analyticsRouter.get('/overview', asyncHandler(handleOverviewAnalytics));
analyticsRouter.get('/qr/:id', asyncHandler(handleQrAnalytics));
analyticsRouter.get('/qr/:id/scans', asyncHandler(handleQrScanLogs));
