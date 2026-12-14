import bcrypt from 'bcryptjs';
import { Router, type Request, type Response } from 'express';
import { UAParser } from 'ua-parser-js';
import { z } from 'zod';
import {
  buildVCardString,
  buildWifiString,
  formatHostedContentUrl,
  type RoutingRules,
  type VCardPayloadData,
  type WifiPayloadData,
} from '@qr-platform/shared';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { redirectRateLimiter } from '../../middleware/rate-limiters';
import { asyncHandler } from '../../utils/errors';
import { recordScanEvent } from '../analytics/analytics.service';

const CODE_OR_SLUG_REGEX = /^[0-9A-Za-z-]{3,64}$/;

function renderStatusHtml(title: string, message: string, codeLabel: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${title}</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      padding: 24px;
    }
    .card {
      max-width: 440px;
      width: 100%;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 32px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
      text-align: center;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      background: #f1f5f9;
      color: #475569;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      margin-bottom: 16px;
    }
    h1 { margin: 0 0 10px; font-size: 22px; line-height: 1.3; }
    p { margin: 0; color: #475569; font-size: 15px; line-height: 1.6; }
  </style>
</head>
<body>
  <main class="card">
    <span class="badge">${codeLabel}</span>
    <h1>${title}</h1>
    <p>${message}</p>
  </main>
</body>
</html>`;
}

function setNoCacheHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

async function findQrByCodeOrSlug(rawCode: string) {
  const code = rawCode.trim();
  if (!CODE_OR_SLUG_REGEX.test(code)) return null;
  return prisma.qrCode.findFirst({
    where: {
      OR: [{ shortCode: code }, { customSlug: code.toLowerCase() }],
    },
    include: { currentDestination: true },
  });
}

function resolveTargetUrlForRequest(
  baseUrl: string,
  routingRules: unknown,
  userAgent: string
): string {
  if (!routingRules || typeof routingRules !== 'object') {
    return baseUrl;
  }
  const rules = routingRules as RoutingRules;
  const ua = new UAParser(userAgent).getResult();
  const os = (ua.os.name ?? '').toLowerCase();

  if (os.includes('ios') && rules.iosUrl) {
    return rules.iosUrl;
  }
  if (os.includes('android') && rules.androidUrl) {
    return rules.androidUrl;
  }
  if (!os.includes('ios') && !os.includes('android') && rules.desktopUrl) {
    return rules.desktopUrl;
  }
  return baseUrl;
}

function checkRuntimeAvailability(qr: {
  status: string;
  activeFrom: Date | null;
  expiresAt: Date | null;
  maxScans: bigint | null;
  totalScans: bigint;
}): { available: boolean; status: number; title: string; message: string; badge: string } | null {
  if (qr.status !== 'ACTIVE') {
    return {
      available: false,
      status: 410,
      title: 'QR Code Temporarily Disabled',
      message: 'The owner has deactivated this QR code. Scanning is currently paused.',
      badge: '410 • Inactive',
    };
  }

  const now = new Date();
  if (qr.activeFrom && now < qr.activeFrom) {
    return {
      available: false,
      status: 403,
      title: 'QR Code Not Yet Active',
      message: `This QR code is scheduled to activate on ${qr.activeFrom.toUTCString()}.`,
      badge: 'Scheduled',
    };
  }

  if (qr.expiresAt && now > qr.expiresAt) {
    return {
      available: false,
      status: 410,
      title: 'QR Code Expired',
      message: 'This QR code campaign has reached its expiration date.',
      badge: '410 • Expired',
    };
  }

  if (qr.maxScans !== null && qr.totalScans >= qr.maxScans) {
    return {
      available: false,
      status: 410,
      title: 'Scan Limit Reached',
      message: 'This QR code has reached its maximum permitted number of scans.',
      badge: '410 • Limit Reached',
    };
  }

  return null;
}

export const redirectRouter = Router();

redirectRouter.get(
  '/:shortCode',
  redirectRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    setNoCacheHeaders(res);
    const qr = await findQrByCodeOrSlug(req.params.shortCode ?? '');

    if (!qr || !qr.currentDestination) {
      res
        .status(404)
        .type('html')
        .send(
          renderStatusHtml(
            'QR Code Not Found',
            'This QR code link is invalid, expired, or has been deleted.',
            '404 • Not Found'
          )
        );
      return;
    }

    const blocked = checkRuntimeAvailability(qr);
    if (blocked) {
      res
        .status(blocked.status)
        .type('html')
        .send(renderStatusHtml(blocked.title, blocked.message, blocked.badge));
      return;
    }

    // Password-protected QR codes route to frontend password challenge first
    if (qr.passwordHash) {
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.redirect(302, `${formatHostedContentUrl(env.FRONTEND_URL, qr.shortCode)}?locked=1`);
      return;
    }

    const rawUa = (req.headers['user-agent'] ?? '').toString();
    const targetUrl = resolveTargetUrlForRequest(
      qr.currentDestination.destinationUrl,
      qr.routingRules,
      rawUa
    );

    await recordScanEvent({
      qrCodeId: qr.id,
      destinationId: qr.currentDestination.id,
      destinationUrlSnapshot: targetUrl,
      req,
    });

    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(302, targetUrl);
  })
);

export const publicQrRouter = Router();

publicQrRouter.get(
  '/qr/:shortCode/view',
  redirectRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    setNoCacheHeaders(res);
    const qr = await findQrByCodeOrSlug(req.params.shortCode ?? '');
    if (!qr || !qr.currentDestination) {
      res.status(404).json({ success: false, error: { message: 'QR code not found' } });
      return;
    }

    const blocked = checkRuntimeAvailability(qr);
    if (blocked) {
      res.status(blocked.status).json({
        success: false,
        error: { message: blocked.message, code: blocked.badge },
      });
      return;
    }

    if (qr.passwordHash) {
      res.status(200).json({
        success: true,
        data: {
          locked: true,
          shortCode: qr.shortCode,
          qrType: qr.qrType,
          title: qr.title,
        },
      });
      return;
    }

    const payload = qr.currentDestination.payloadData as Record<string, unknown> | null;
    const wifiString =
      qr.qrType === 'WIFI' && payload
        ? buildWifiString(payload as unknown as WifiPayloadData)
        : null;

    res.status(200).json({
      success: true,
      data: {
        locked: false,
        shortCode: qr.shortCode,
        qrType: qr.qrType,
        title: qr.title,
        description: qr.description,
        destinationUrl: qr.currentDestination.destinationUrl,
        payloadData: payload,
        wifiString,
        updatedAt: qr.currentDestination.createdAt,
      },
    });
  })
);

const unlockBodySchema = z.object({
  password: z.string().min(1, 'Password is required').max(64),
});

publicQrRouter.post(
  '/qr/:shortCode/unlock',
  redirectRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    setNoCacheHeaders(res);
    const qr = await findQrByCodeOrSlug(req.params.shortCode ?? '');
    if (!qr || !qr.currentDestination) {
      res.status(404).json({ success: false, error: { message: 'QR code not found' } });
      return;
    }

    const blocked = checkRuntimeAvailability(qr);
    if (blocked) {
      res.status(blocked.status).json({ success: false, error: { message: blocked.message } });
      return;
    }

    const body = unlockBodySchema.parse(req.body);
    if (qr.passwordHash) {
      const ok = await bcrypt.compare(body.password, qr.passwordHash);
      if (!ok) {
        res.status(401).json({ success: false, error: { message: 'Incorrect QR password' } });
        return;
      }
    }

    const rawUa = (req.headers['user-agent'] ?? '').toString();
    const targetUrl = resolveTargetUrlForRequest(
      qr.currentDestination.destinationUrl,
      qr.routingRules,
      rawUa
    );

    await recordScanEvent({
      qrCodeId: qr.id,
      destinationId: qr.currentDestination.id,
      destinationUrlSnapshot: targetUrl,
      req,
    });

    const payload = qr.currentDestination.payloadData as Record<string, unknown> | null;
    const wifiString =
      qr.qrType === 'WIFI' && payload
        ? buildWifiString(payload as unknown as WifiPayloadData)
        : null;

    res.status(200).json({
      success: true,
      data: {
        shortCode: qr.shortCode,
        qrType: qr.qrType,
        title: qr.title,
        description: qr.description,
        destinationUrl: targetUrl,
        payloadData: payload,
        wifiString,
      },
    });
  })
);

publicQrRouter.get(
  '/qr/:shortCode/vcard',
  redirectRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    setNoCacheHeaders(res);
    const qr = await findQrByCodeOrSlug(req.params.shortCode ?? '');

    if (!qr || qr.qrType !== 'VCARD' || !qr.currentDestination) {
      res.status(404).json({ success: false, error: { message: 'Contact card not found' } });
      return;
    }

    const blocked = checkRuntimeAvailability(qr);
    if (blocked) {
      res.status(blocked.status).json({
        success: false,
        error: { message: blocked.message },
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        shortCode: qr.shortCode,
        title: qr.title,
        description: qr.description,
        contact: qr.currentDestination.payloadData,
        updatedAt: qr.currentDestination.createdAt,
      },
    });
  })
);

publicQrRouter.get(
  '/qr/:shortCode/vcard.vcf',
  redirectRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    setNoCacheHeaders(res);
    const qr = await findQrByCodeOrSlug(req.params.shortCode ?? '');

    if (!qr || qr.qrType !== 'VCARD' || !qr.currentDestination) {
      res.status(404).send('Not Found');
      return;
    }

    const blocked = checkRuntimeAvailability(qr);
    if (blocked) {
      res.status(blocked.status).send(blocked.title);
      return;
    }

    const vcardString = buildVCardString(
      qr.currentDestination.payloadData as unknown as VCardPayloadData
    );
    const safeName =
      qr.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'contact';

    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.vcf"`);
    res.status(200).send(vcardString);
  })
);
