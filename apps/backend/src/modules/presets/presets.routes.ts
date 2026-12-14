import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { qrDesignConfigSchema } from '@qr-platform/shared';
import { requireAuth } from '../../middleware/auth';
import { apiRateLimiter } from '../../middleware/rate-limiters';
import { prisma } from '../../config/prisma';
import {
  asyncHandler,
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors';

const createPresetSchema = z.object({
  name: z.string().trim().min(1, 'Preset name is required').max(80),
  designConfig: qrDesignConfigSchema,
});

const uuidSchema = z.string().uuid('Invalid preset ID');

export const presetsRouter = Router();

presetsRouter.use(requireAuth, apiRateLimiter);

presetsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const presets = await prisma.brandPreset.findMany({
      where: { userId: req.auth.userId },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json({ success: true, data: presets });
  })
);

presetsRouter.post(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const parsed = createPresetSchema.parse(req.body);

    const existingCount = await prisma.brandPreset.count({
      where: { userId: req.auth.userId },
    });
    if (existingCount >= 25) {
      throw new BadRequestError('Maximum of 25 saved brand presets reached');
    }

    const created = await prisma.brandPreset.create({
      data: {
        userId: req.auth.userId,
        name: parsed.name,
        designConfig: parsed.designConfig as unknown as Prisma.InputJsonValue,
      },
    });
    res.status(201).json({ success: true, data: created });
  })
);

presetsRouter.delete(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth?.userId) throw new UnauthorizedError();
    const id = uuidSchema.parse(req.params.id);
    const existing = await prisma.brandPreset.findFirst({
      where: { id, userId: req.auth.userId },
    });
    if (!existing) {
      throw new NotFoundError('Preset not found');
    }
    await prisma.brandPreset.delete({ where: { id } });
    res.status(200).json({ success: true, data: { deleted: true } });
  })
);
