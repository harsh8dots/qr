import { Router, type Request, type Response } from 'express';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../utils/errors';

export const healthRouter = Router();

healthRouter.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      },
    });
  })
);
