import { Router, type Request, type Response } from 'express';
import { buildVCardString, type VCardPayloadData } from '@qr-platform/shared';
import { prisma } from '../../config/prisma';
import { redirectRateLimiter } from '../../middleware/rate-limiters';
import { asyncHandler } from '../../utils/errors';
import { recordScanEvent } from '../analytics/analytics.service';

const SHORT_CODE_REGEX = /^[0-9A-Za-z]{4,16}$/;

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
    h1 {
      margin: 0 0 10px;
      font-size: 22px;
      line-height: 1.3;
    }
    p {
      margin: 0;
      color: #475569;
      font-size: 15px;
      line-height: 1.6;
    }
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

export const redirectRouter = Router();

redirectRouter.get(
  '/:shortCode',
  redirectRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    setNoCacheHeaders(res);
    const shortCode = (req.params.shortCode ?? '').trim();

    if (!SHORT_CODE_REGEX.test(shortCode)) {
      res
        .status(404)
        .type('html')
        .send(
          renderStatusHtml(
            'QR Code Not Found',
            'This QR code link is invalid or no longer exists.',
            '404 • Not Found'
          )
        );
      return;
    }

    // Always read the latest saved destination directly from PostgreSQL
    const qr = await prisma.qrCode.findUnique({
      where: { shortCode },
      include: { currentDestination: true },
    });

    if (!qr || qr.qrMode !== 'DYNAMIC' || !qr.currentDestination) {
      res
        .status(404)
        .type('html')
        .send(
          renderStatusHtml(
            'QR Code Not Found',
            'This dynamic QR code could not be found or has been deleted.',
            '404 • Not Found'
          )
        );
      return;
    }

    if (qr.status !== 'ACTIVE') {
      res
        .status(410)
        .type('html')
        .send(
          renderStatusHtml(
            'QR Code Temporarily Disabled',
            'The owner has deactivated this QR code. Scanning is currently paused.',
            '410 • Inactive'
          )
        );
      return;
    }

    const destinationUrl = qr.currentDestination.destinationUrl;

    await recordScanEvent({
      qrCodeId: qr.id,
      destinationId: qr.currentDestination.id,
      destinationUrlSnapshot: destinationUrl,
      req,
    });

    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(302, destinationUrl);
  })
);

export const publicQrRouter = Router();

publicQrRouter.get(
  '/qr/:shortCode/vcard',
  redirectRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    setNoCacheHeaders(res);
    const shortCode = (req.params.shortCode ?? '').trim();
    if (!SHORT_CODE_REGEX.test(shortCode)) {
      res.status(404).json({ success: false, error: { message: 'Contact card not found' } });
      return;
    }

    const qr = await prisma.qrCode.findUnique({
      where: { shortCode },
      include: { currentDestination: true },
    });

    if (!qr || qr.qrType !== 'VCARD' || !qr.currentDestination) {
      res.status(404).json({ success: false, error: { message: 'Contact card not found' } });
      return;
    }

    if (qr.status !== 'ACTIVE') {
      res.status(410).json({
        success: false,
        error: { message: 'This QR contact card has been deactivated by its owner' },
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
    const shortCode = (req.params.shortCode ?? '').trim();
    if (!SHORT_CODE_REGEX.test(shortCode)) {
      res.status(404).send('Not Found');
      return;
    }

    const qr = await prisma.qrCode.findUnique({
      where: { shortCode },
      include: { currentDestination: true },
    });

    if (!qr || qr.qrType !== 'VCARD' || !qr.currentDestination) {
      res.status(404).send('Not Found');
      return;
    }

    if (qr.status !== 'ACTIVE') {
      res.status(410).send('Inactive QR Code');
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
