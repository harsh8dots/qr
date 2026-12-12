import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { apiRateLimiter } from '../../middleware/rate-limiters';
import { asyncHandler } from '../../utils/errors';
import {
  handleCreateQrCode,
  handleDeleteQrCode,
  handleDownloadQrCode,
  handleGetDestinationHistory,
  handleGetQrCode,
  handleImageQrCode,
  handleListQrCodes,
  handleUpdateQrDestination,
  handleUpdateQrMetadata,
  handleUpdateQrStatus,
} from './qr.controller';

export const qrRouter = Router();

qrRouter.use(requireAuth, apiRateLimiter);

qrRouter.get('/', asyncHandler(handleListQrCodes));
qrRouter.post('/', asyncHandler(handleCreateQrCode));
qrRouter.get('/:id', asyncHandler(handleGetQrCode));
qrRouter.patch('/:id', asyncHandler(handleUpdateQrMetadata));
qrRouter.patch('/:id/destination', asyncHandler(handleUpdateQrDestination));
qrRouter.get('/:id/destinations', asyncHandler(handleGetDestinationHistory));
qrRouter.patch('/:id/status', asyncHandler(handleUpdateQrStatus));
qrRouter.delete('/:id', asyncHandler(handleDeleteQrCode));
qrRouter.get('/:id/image', asyncHandler(handleImageQrCode));
qrRouter.get('/:id/download', asyncHandler(handleDownloadQrCode));
