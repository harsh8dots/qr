import { Router, type Request, type Response } from 'express';
import FileType from 'file-type';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth';
import { uploadRateLimiter } from '../../middleware/rate-limiters';
import { asyncHandler, BadRequestError } from '../../utils/errors';
import { getStorageProvider } from './storage.service';

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_LOGO_MIMES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_BYTES,
    files: 1,
  },
});

export const storageRouter = Router();

storageRouter.post(
  '/logo',
  requireAuth,
  uploadRateLimiter,
  uploadMemory.single('file'),
  asyncHandler(async (req: Request, res: Response) => {
    const file = req.file;
    if (!file) {
      throw new BadRequestError('Please select an image file to upload');
    }
    if (file.size > MAX_LOGO_BYTES) {
      throw new BadRequestError('Logo file size must not exceed 2 MB');
    }

    // Verify true magic bytes to block disguised HTML/SVG/script uploads
    const detected = await FileType.fromBuffer(file.buffer);
    if (!detected || !ALLOWED_LOGO_MIMES.has(detected.mime)) {
      throw new BadRequestError(
        'Invalid logo image format. Only PNG, JPG, and WebP images are allowed.'
      );
    }

    const storage = getStorageProvider();
    const stored = await storage.uploadBuffer({
      buffer: file.buffer,
      mimeType: detected.mime,
      folder: 'logos',
      extension: ALLOWED_LOGO_MIMES.get(detected.mime) ?? 'png',
      originalName: file.originalname,
    });

    res.status(201).json({
      success: true,
      data: {
        url: stored.url,
        storageKey: stored.storageKey,
        mimeType: detected.mime,
        fileSize: file.size,
      },
    });
  })
);

storageRouter.post(
  '/document',
  requireAuth,
  uploadRateLimiter,
  uploadMemory.single('file'),
  asyncHandler(async (req: Request, res: Response) => {
    const file = req.file;
    if (!file) {
      throw new BadRequestError('Please select a PDF document to upload');
    }
    if (file.size > MAX_PDF_BYTES) {
      throw new BadRequestError('Document file size must not exceed 10 MB');
    }

    const detected = await FileType.fromBuffer(file.buffer);
    const hasPdfHeader = file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (!detected || detected.mime !== 'application/pdf' || !hasPdfHeader) {
      throw new BadRequestError('Invalid document format. Only valid PDF files are accepted.');
    }

    const storage = getStorageProvider();
    const stored = await storage.uploadBuffer({
      buffer: file.buffer,
      mimeType: 'application/pdf',
      folder: 'documents',
      extension: 'pdf',
      originalName: file.originalname,
    });

    res.status(201).json({
      success: true,
      data: {
        url: stored.url,
        storageKey: stored.storageKey,
        fileName: file.originalname.slice(0, 200),
        fileSize: file.size,
      },
    });
  })
);
