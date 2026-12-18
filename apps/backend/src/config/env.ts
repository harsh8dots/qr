import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import type { UrlValidationOptions } from '@qr-platform/shared';

// Load workspace root .env first, then backend .env if present
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const isProdEnv = process.env.NODE_ENV === 'production';
const defaultFrontendUrl = isProdEnv ? 'https://easeqr.netlify.app' : 'http://localhost:3000';
const defaultBackendUrl = isProdEnv ? 'https://qr-djcp.onrender.com' : 'http://localhost:4000';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_URL: z
    .string()
    .url()
    .default(defaultFrontendUrl)
    .transform((url) => url.replace(/\/+$/, '')),
  CORS_ORIGINS: z.string().optional().default(''),
  QR_REDIRECT_BASE_URL: z
    .string()
    .url()
    .default(defaultBackendUrl)
    .transform((url) => url.replace(/\/+$/, '')),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/qr_platform?schema=public'),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16, 'JWT_ACCESS_SECRET must be at least 16 characters')
    .default('dev-access-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16, 'JWT_REFRESH_SECRET must be at least 16 characters')
    .default('dev-refresh-secret-change-in-production-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  ANALYTICS_HMAC_SECRET: z
    .string()
    .min(16)
    .default('dev-analytics-hmac-secret-change-in-prod'),

  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),

  ADMIN_EMAIL: z.string().optional().default(''),
  ADMIN_PASSWORD: z.string().optional().default(''),

  RAZORPAY_KEY_ID: z.string().optional().default('').transform((v) => v.trim()),
  RAZORPAY_KEY_SECRET: z.string().optional().default('').transform((v) => v.trim()),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default('').transform((v) => v.trim()),
  RAZORPAY_DEMO_MODE: z
    .string()
    .optional()
    .default('false')
    .transform((v) => (v.trim().toLowerCase() === 'true' ? 'true' : 'false')),

  STORAGE_PROVIDER: z.enum(['local', 's3', 'cloudinary']).default('local'),
  LOCAL_UPLOAD_DIR: z.string().default('uploads'),
  LOCAL_PUBLIC_BASE_URL: z
    .string()
    .url()
    .default(defaultBackendUrl)
    .transform((url) => url.replace(/\/+$/, '')),

  AWS_REGION: z.string().default('us-east-1'),
  AWS_ACCESS_KEY_ID: z.string().optional().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(''),
  AWS_S3_BUCKET: z.string().optional().default(''),
  AWS_S3_PUBLIC_URL: z.string().optional().default(''),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().default('qr-platform'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment variables');
}

export const env = parsed.data;

export function getUrlValidationOptions(): UrlValidationOptions {
  const allowedOrigins: string[] = [];
  if (env.STORAGE_PROVIDER === 'local') {
    allowedOrigins.push(env.LOCAL_PUBLIC_BASE_URL);
  }
  return {
    allowLocalhost: false,
    allowedOrigins,
  };
}
