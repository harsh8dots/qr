import fs from 'node:fs/promises';
import path from 'node:path';
import type { Request } from 'express';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { DEFAULT_QR_DESIGN_CONFIG } from '@qr-platform/shared';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { renderQrExport } from '../src/modules/qr/qr.export';
import { extractScanMetadata } from '../src/utils/scan-metadata';
import { generateShortCode } from '../src/utils/short-code';

const uploadedFilesToClean: string[] = [];

afterAll(async () => {
  for (const rel of uploadedFilesToClean) {
    try {
      await fs.unlink(rel);
    } catch {
      // ignore
    }
  }
});

describe('QR Export Pipeline (PNG, SVG, PDF)', () => {
  it('renders crisp SVG, high-res PNG, and PDF without logo', async () => {
    const svgOut = await renderQrExport({
      title: 'Test Website QR',
      encodedPayload: 'https://qr.example.com/r/AbCd12345',
      permanentUrl: 'https://qr.example.com/r/AbCd12345',
      designConfig: {
        ...DEFAULT_QR_DESIGN_CONFIG,
        moduleStyle: 'rounded',
        cornerSquareStyle: 'extra-rounded',
        frame: { style: 'bottom-label', label: 'SCAN ME', color: '#0F172A', textColor: '#FFFFFF' },
      },
      format: 'svg',
      size: 1024,
    });
    expect(svgOut.contentType).toContain('image/svg+xml');
    expect(svgOut.buffer.toString('utf-8')).toContain('<svg ');
    expect(svgOut.buffer.toString('utf-8')).toContain('SCAN ME');

    const pngOut = await renderQrExport({
      title: 'Test Website QR',
      encodedPayload: 'https://qr.example.com/r/AbCd12345',
      designConfig: DEFAULT_QR_DESIGN_CONFIG,
      format: 'png',
      size: 1024,
    });
    expect(pngOut.buffer.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const meta = await sharp(pngOut.buffer).metadata();
    expect(meta.width).toBe(1024);
    expect(meta.height).toBe(1024);

    const pdfOut = await renderQrExport({
      title: 'Test Website QR',
      encodedPayload: 'https://qr.example.com/r/AbCd12345',
      permanentUrl: 'https://qr.example.com/r/AbCd12345',
      designConfig: DEFAULT_QR_DESIGN_CONFIG,
      format: 'pdf',
      size: 1024,
    });
    expect(pdfOut.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfOut.buffer.length).toBeGreaterThan(1000);

    const webpOut = await renderQrExport({
      title: 'Test Website QR',
      encodedPayload: 'https://qr.example.com/r/AbCd12345',
      designConfig: {
        ...DEFAULT_QR_DESIGN_CONFIG,
        moduleStyle: 'star',
        cornerSquareStyle: 'leaf',
        cornerDotStyle: 'diamond',
        eyeFrameColor: '#4F46E5',
        eyeDotColor: '#0EA5E9',
        frame: {
          style: 'ribbon',
          label: 'SCAN NOW',
          color: '#0F172A',
          textColor: '#FFFFFF',
          fontFamily: 'mono',
          fontSize: 'md',
        },
        logo: {
          presetIcon: 'wifi',
          sizeRatio: 0.2,
          margin: 6,
          shape: 'circle',
          backgroundColor: '#FFFFFF',
          borderColor: '#4F46E5',
          borderWidth: 2,
        },
      },
      format: 'webp',
      size: 512,
    });
    expect(webpOut.contentType).toBe('image/webp');
    const webpMeta = await sharp(webpOut.buffer).metadata();
    expect(webpMeta.format).toBe('webp');
    expect(webpMeta.width).toBeGreaterThanOrEqual(512);
  });

  it('renders gradient + embedded PNG logo into SVG, PNG, and PDF cleanly', async () => {
    const sampleLogo = await sharp({
      create: {
        width: 64,
        height: 64,
        channels: 4,
        background: { r: 79, g: 70, b: 229, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const logoDataUri = `data:image/png;base64,${sampleLogo.toString('base64')}`;

    const designWithLogo = {
      ...DEFAULT_QR_DESIGN_CONFIG,
      foreground: {
        type: 'gradient' as const,
        color: '#0F172A',
        gradientEnd: '#4F46E5',
        gradientDirection: 'linear-45' as const,
      },
      logo: {
        url: logoDataUri,
        sizeRatio: 0.2,
        margin: 6,
        shape: 'circle' as const,
      },
    };

    const pngRes = await renderQrExport({
      title: 'Branded QR',
      encodedPayload: 'https://qr.example.com/r/Branded99',
      designConfig: designWithLogo,
      format: 'png',
      size: 512,
    });
    expect(pngRes.buffer.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const pdfRes = await renderQrExport({
      title: 'Branded QR',
      encodedPayload: 'https://qr.example.com/r/Branded99',
      permanentUrl: 'https://qr.example.com/r/Branded99',
      designConfig: designWithLogo,
      format: 'pdf',
      size: 1024,
    });
    expect(pdfRes.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});

describe('Scan Metadata, Privacy Hashing & Short Code Entropy', () => {
  it('generates unique 9-char base62 short codes', () => {
    const set = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const code = generateShortCode(9);
      expect(code).toMatch(/^[0-9A-Za-z]{9}$/);
      set.add(code);
    }
    expect(set.size).toBe(5000);
  });

  it('parses iOS mobile UA, CDN geo headers, and produces privacy-safe HMAC hash', () => {
    const mockReq = {
      headers: {
        'user-agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
        'x-forwarded-for': '203.0.113.42, 10.0.0.1',
        'cf-ipcountry': 'US',
        'x-vercel-ip-city': 'San%20Francisco',
        referer: 'https://qr.example.com/scanner',
      },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as Request;

    const meta = extractScanMetadata(mockReq);
    expect(meta.deviceType).toBe('mobile');
    expect(meta.osName).toBe('iOS');
    expect(meta.browserName).toContain('Safari');
    expect(meta.countryCode).toBe('US');
    expect(meta.countryName).toBe('United States');
    expect(meta.city).toBe('San Francisco');
    expect(meta.isBot).toBe(false);
    expect(meta.visitorHash).toMatch(/^[a-f0-9]{64}$/);
    expect(meta.visitorHash).not.toContain('203.0.113.42');
  });

  it('flags link-preview bots cleanly', () => {
    const botReq = {
      headers: {
        'user-agent': 'WhatsApp/2.23.20.0 A',
      },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as Request;

    const meta = extractScanMetadata(botReq);
    expect(meta.isBot).toBe(true);
    expect(meta.deviceType).toBe('bot');
  });
});

describe('API Auth, Security Guards & Upload Validation', () => {
  const app = createApp();
  const validToken = jwt.sign(
    { sub: '00000000-0000-4000-8000-000000000001', email: 'test@example.com', role: 'USER', type: 'access' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '5m' }
  );

  it('allows CORS for https://easeqr.netlify.app and blocks untrusted origins', async () => {
    const allowedRes = await request(app)
      .options('/api/v1/auth/login')
      .set('Origin', 'https://easeqr.netlify.app')
      .set('Access-Control-Request-Method', 'POST');
    expect(allowedRes.status).toBe(204);
    expect(allowedRes.headers['access-control-allow-origin']).toBe('https://easeqr.netlify.app');
    expect(allowedRes.headers['access-control-allow-credentials']).toBe('true');

    const blockedRes = await request(app)
      .options('/api/v1/auth/login')
      .set('Origin', 'https://untrusted.example.com')
      .set('Access-Control-Request-Method', 'POST');
    expect(blockedRes.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('blocks unauthenticated requests to protected endpoints', async () => {
    const res1 = await request(app).get('/api/v1/qr-codes');
    expect(res1.status).toBe(401);

    const res2 = await request(app).get('/api/v1/analytics/overview');
    expect(res2.status).toBe(401);

    const adminUnauth = await request(app).get('/api/v1/admin/overview');
    expect(adminUnauth.status).toBe(401);

    const adminForbidden = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${validToken}`);
    expect(adminForbidden.status).toBe(403);

    const demoBlocked = await request(app)
      .post('/api/v1/billing/razorpay/demo-complete')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ razorpayOrderId: 'order_demo_123' });
    expect(demoBlocked.status).toBe(400);
  });

  it('rejects malformed UUIDs cleanly with 400 instead of 500', async () => {
    const res = await request(app)
      .get('/api/v1/qr-codes/not-a-uuid')
      .set('Authorization', `Bearer ${validToken}`);
    expect(res.status).toBe(400);
  });

  it('returns 404 with no-store for invalid shortCode format on /r/:shortCode', async () => {
    const res = await request(app).get('/r/invalid!code');
    expect(res.status).toBe(404);
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('rejects disguised SVG/script uploads via magic-byte validation and accepts valid PNG/PDF', async () => {
    const fakePngPayload = Buffer.from('<svg onload="alert(1)"><script>alert(1)</script></svg>');
    const badLogoRes = await request(app)
      .post('/api/v1/uploads/logo')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('file', fakePngPayload, 'evil.png');
    expect(badLogoRes.status).toBe(400);

    const validPng = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 15, g: 23, b: 42 } },
    })
      .png()
      .toBuffer();

    const goodLogoRes = await request(app)
      .post('/api/v1/uploads/logo')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('file', validPng, 'brand.png');
    expect(goodLogoRes.status).toBe(201);
    expect(goodLogoRes.body.data.storageKey).toMatch(/^local:logos\//);
    uploadedFilesToClean.push(
      path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR, goodLogoRes.body.data.storageKey.replace('local:', ''))
    );

    const badPdfRes = await request(app)
      .post('/api/v1/uploads/document')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('file', Buffer.from('not a real pdf'), 'fake.pdf');
    expect(badPdfRes.status).toBe(400);

    const minimalPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF'
    );
    const goodPdfRes = await request(app)
      .post('/api/v1/uploads/document')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('file', minimalPdf, 'brochure.pdf');
    expect(goodPdfRes.status).toBe(201);
    expect(goodPdfRes.body.data.storageKey).toMatch(/^local:documents\//);
    uploadedFilesToClean.push(
      path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR, goodPdfRes.body.data.storageKey.replace('local:', ''))
    );
  });
});
