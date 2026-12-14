import type { Request, Response } from 'express';
import { z } from 'zod';
import { qrModeSchema, qrStatusSchema, qrTypeSchema } from '@qr-platform/shared';
import { UnauthorizedError } from '../../utils/errors';
import type { ExportFormat } from './qr.export';
import {
  createBulkQrCodes,
  createQrCode,
  deleteQrCode,
  exportBulkQrZip,
  exportQrCodeAsset,
  getQrCodeById,
  getQrDestinationHistory,
  listQrCodes,
  updateQrDestination,
  updateQrMetadata,
  updateQrStatus,
} from './qr.service';

const uuidParamSchema = z.string().uuid('Invalid QR code ID format');

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  q: z.string().trim().max(200).optional(),
  status: qrStatusSchema.optional(),
  qrType: qrTypeSchema.optional(),
  qrMode: qrModeSchema.optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'totalScans', 'title']).default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});

const exportQuerySchema = z.object({
  format: z.enum(['png', 'svg', 'webp', 'pdf']).default('png'),
  size: z.coerce.number().int().min(256).max(4096).default(1024),
});

const bulkCreateSchema = z.object({
  items: z.array(z.record(z.unknown())).min(1).max(50),
});

const bulkZipSchema = z.object({
  qrIds: z.array(z.string().uuid()).min(1).max(50),
  format: z.enum(['png', 'svg', 'webp', 'pdf']).default('png'),
  size: z.coerce.number().int().min(256).max(4096).default(1024),
});

function getUserId(req: Request): string {
  if (!req.auth?.userId) throw new UnauthorizedError();
  return req.auth.userId;
}

export async function handleListQrCodes(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const query = listQuerySchema.parse(req.query);
  const result = await listQrCodes(userId, query);
  res.status(200).json({ success: true, data: result });
}

export async function handleCreateQrCode(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const created = await createQrCode(userId, req.body);
  res.status(201).json({ success: true, data: created });
}

export async function handleCreateBulkQrCodes(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const body = bulkCreateSchema.parse(req.body);
  const result = await createBulkQrCodes(userId, body.items);
  res.status(201).json({ success: true, data: result });
}

export async function handleBulkZipDownload(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const body = bulkZipSchema.parse(req.body);
  const zipBuffer = await exportBulkQrZip(userId, body.qrIds, body.format, body.size);

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="qrforge-bulk-export.zip"');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(zipBuffer);
}

export async function handleGetQrCode(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const id = uuidParamSchema.parse(req.params.id);
  const qr = await getQrCodeById(userId, id);
  res.status(200).json({ success: true, data: qr });
}

export async function handleUpdateQrMetadata(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const id = uuidParamSchema.parse(req.params.id);
  const updated = await updateQrMetadata(userId, id, req.body);
  res.status(200).json({ success: true, data: updated });
}

export async function handleUpdateQrDestination(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const id = uuidParamSchema.parse(req.params.id);
  const updated = await updateQrDestination(userId, id, req.body);
  res.status(200).json({ success: true, data: updated });
}

export async function handleGetDestinationHistory(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const id = uuidParamSchema.parse(req.params.id);
  const history = await getQrDestinationHistory(userId, id);
  res.status(200).json({ success: true, data: history });
}

export async function handleUpdateQrStatus(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const id = uuidParamSchema.parse(req.params.id);
  const updated = await updateQrStatus(userId, id, req.body);
  res.status(200).json({ success: true, data: updated });
}

export async function handleDeleteQrCode(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const id = uuidParamSchema.parse(req.params.id);
  await deleteQrCode(userId, id);
  res.status(200).json({ success: true, data: { deleted: true } });
}

export async function handleImageQrCode(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const id = uuidParamSchema.parse(req.params.id);
  const query = exportQuerySchema.parse(req.query);
  const format: ExportFormat =
    query.format === 'svg' ? 'svg' : query.format === 'webp' ? 'webp' : 'png';
  const exported = await exportQrCodeAsset(userId, id, format, query.size);

  res.setHeader('Content-Type', exported.contentType);
  res.setHeader('Content-Disposition', `inline; filename="${exported.filename}"`);
  res.setHeader('Cache-Control', 'private, max-age=60');
  res.status(200).send(exported.buffer);
}

export async function handleDownloadQrCode(req: Request, res: Response): Promise<void> {
  const userId = getUserId(req);
  const id = uuidParamSchema.parse(req.params.id);
  const query = exportQuerySchema.parse(req.query);
  const exported = await exportQrCodeAsset(userId, id, query.format, query.size);

  res.setHeader('Content-Type', exported.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(exported.buffer);
}
