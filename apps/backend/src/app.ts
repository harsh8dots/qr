import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/error-handler';
import { adminRouter } from './modules/admin/admin.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { authRouter } from './modules/auth/auth.routes';
import {
  billingRouter,
  handleRazorpayWebhookRequest,
  plansRouter,
} from './modules/billing/billing.routes';
import { healthRouter } from './modules/health/health.routes';
import { presetsRouter } from './modules/presets/presets.routes';
import { qrRouter } from './modules/qr/qr.routes';
import { publicQrRouter, redirectRouter } from './modules/redirect/redirect.routes';
import { storageRouter } from './modules/storage/storage.routes';
import { asyncHandler } from './utils/errors';

function buildAllowedCorsOrigins(): Set<string> {
  const origins = new Set<string>([
    env.FRONTEND_URL.replace(/\/+$/, ''),
    'https://easeqr.netlify.app',
  ]);
  for (const extra of env.CORS_ORIGINS.split(',')) {
    const cleaned = extra.trim().replace(/\/+$/, '');
    if (cleaned) origins.add(cleaned);
  }
  return origins;
}

export function createApp() {
  const app = express();
  const allowedCorsOrigins = buildAllowedCorsOrigins();

  // Trust reverse proxy headers (Nginx / Cloudflare / Render / Vercel) for client IP & protocol
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(requestOrigin, callback) {
        if (!requestOrigin) {
          callback(null, true);
          return;
        }
        const normalized = requestOrigin.replace(/\/+$/, '');
        callback(null, allowedCorsOrigins.has(normalized));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Razorpay webhooks require the exact raw request buffer for HMAC signature verification
  app.post(
    '/api/v1/billing/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    asyncHandler(handleRazorpayWebhookRequest)
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  // Serve local dev uploads safely with strict nosniff + sandbox CSP headers
  if (env.STORAGE_PROVIDER === 'local') {
    const uploadRoot = path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR);
    app.use(
      '/uploads',
      (_req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
        next();
      },
      express.static(uploadRoot, { maxAge: '7d', index: false })
    );
  }

  // Public Dynamic QR Redirect Engine
  app.use('/r', redirectRouter);

  // Versioned REST API
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/plans', plansRouter);
  app.use('/api/v1/billing', billingRouter);
  app.use('/api/v1/presets', presetsRouter);
  app.use('/api/v1/uploads', storageRouter);
  app.use('/api/v1/qr-codes', qrRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/public', publicQrRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Requested endpoint does not exist',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
