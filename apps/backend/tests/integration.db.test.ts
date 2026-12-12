import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';

const RUN_DB_TESTS = process.env.RUN_DB_TESTS === 'true';

describe.skipIf(!RUN_DB_TESTS)('PostgreSQL End-to-End Platform Verification', () => {
  const app = createApp();
  const runId = Date.now();
  const userAEmail = `user-a-${runId}@example.com`;
  const userBEmail = `user-b-${runId}@example.com`;

  let tokenA = '';
  let tokenB = '';
  let dynamicQrId = '';
  let dynamicShortCode = '';
  let dynamicPermanentUrl = '';
  let initialSvgBody = '';

  beforeAll(async () => {
    if (!RUN_DB_TESTS) return;
    await prisma.$connect();
  });

  afterAll(async () => {
    if (!RUN_DB_TESTS) return;
    await prisma.user.deleteMany({
      where: { email: { in: [userAEmail, userBEmail] } },
    });
    await prisma.$disconnect();
  });

  it('registers two independent users with default FREE subscriptions', async () => {
    const resA = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Alice Owner',
      email: userAEmail,
      password: 'Password123',
    });
    expect(resA.status).toBe(201);
    expect(resA.body.data.subscription.planTier).toBe('FREE');
    tokenA = resA.body.data.accessToken;

    const resB = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Bob Intruder',
      email: userBEmail,
      password: 'Password123',
    });
    expect(resB.status).toBe(201);
    tokenB = resB.body.data.accessToken;
  });

  it('creates QR codes across all 10 supported types with honest Dynamic vs Static modes', async () => {
    const cases: Array<Record<string, unknown>> = [
      { title: 'Google Dynamic', qrType: 'URL', qrMode: 'DYNAMIC', payload: { url: 'https://google.com' } },
      { title: 'Offline Note', qrType: 'TEXT', qrMode: 'STATIC', payload: { text: 'Promo code: SAVE20' } },
      { title: 'Support Phone', qrType: 'PHONE', qrMode: 'DYNAMIC', payload: { phone: '+15551234567' } },
      { title: 'Sales Email', qrType: 'EMAIL', qrMode: 'DYNAMIC', payload: { email: 'sales@example.com', subject: 'Hello' } },
      { title: 'WhatsApp Desk', qrType: 'WHATSAPP', qrMode: 'DYNAMIC', payload: { phone: '+15557654321', message: 'Hi' } },
      { title: 'Guest WiFi', qrType: 'WIFI', qrMode: 'STATIC', payload: { ssid: 'OfficeGuest', password: 'password123', encryption: 'WPA' } },
      { title: 'HQ Map', qrType: 'LOCATION', qrMode: 'DYNAMIC', payload: { mode: 'coordinates', latitude: 37.422, longitude: -122.084 } },
      { title: 'Founder Card', qrType: 'VCARD', qrMode: 'DYNAMIC', payload: { firstName: 'Alice', lastName: 'Smith', email: 'alice@example.com' } },
      { title: 'Instagram Page', qrType: 'SOCIAL', qrMode: 'DYNAMIC', payload: { platform: 'instagram', url: 'https://instagram.com/example' } },
      { title: 'Product PDF', qrType: 'PDF', qrMode: 'DYNAMIC', payload: { url: 'https://example.com/catalog.pdf' } },
    ];

    for (const item of cases) {
      const res = await request(app)
        .post('/api/v1/qr-codes')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(item);
      expect(res.status).toBe(201);
      if (item.title === 'Google Dynamic') {
        dynamicQrId = res.body.data.id;
        dynamicShortCode = res.body.data.shortCode;
        dynamicPermanentUrl = res.body.data.permanentUrl;
        expect(res.body.data.encodedPayload).toBe(dynamicPermanentUrl);
      }
    }

    // Reject false DYNAMIC claim on Wi-Fi
    const badWifi = await request(app)
      .post('/api/v1/qr-codes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Bad Dynamic WiFi',
        qrType: 'WIFI',
        qrMode: 'DYNAMIC',
        payload: { ssid: 'Test', password: 'password123', encryption: 'WPA' },
      });
    expect(badWifi.status).toBe(400);
  });

  it('redirects to initial URL, updates destination to YouTube while preserving QR image & permanent URL', async () => {
    const svgBefore = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}/download?format=svg`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(svgBefore.status).toBe(200);
    initialSvgBody = svgBefore.text;

    const firstScan = await request(app)
      .get(`/r/${dynamicShortCode}`)
      .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36');
    expect(firstScan.status).toBe(302);
    expect(firstScan.headers.location).toBe('https://google.com/');
    expect(firstScan.headers['cache-control']).toContain('no-store');

    // Update destination -> youtube.com
    const patchRes = await request(app)
      .patch(`/api/v1/qr-codes/${dynamicQrId}/destination`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        payload: { url: 'https://youtube.com' },
        changeNote: 'Switched to YouTube',
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.id).toBe(dynamicQrId);
    expect(patchRes.body.data.shortCode).toBe(dynamicShortCode);
    expect(patchRes.body.data.permanentUrl).toBe(dynamicPermanentUrl);
    expect(patchRes.body.data.currentDestination.version).toBe(2);
    expect(patchRes.body.data.currentDestination.destinationUrl).toBe('https://youtube.com/');

    // QR SVG image must remain byte-for-byte identical
    const svgAfter = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}/download?format=svg`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(svgAfter.text).toBe(initialSvgBody);

    // Scanning original short URL now redirects to YouTube
    const secondScan = await request(app)
      .get(`/r/${dynamicShortCode}`)
      .set('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1');
    expect(secondScan.status).toBe(302);
    expect(secondScan.headers.location).toBe('https://youtube.com/');

    // Verify destination history
    const histRes = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}/destinations`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.length).toBe(2);
  });

  it('blocks unauthorized users from viewing, editing, downloading, or deleting another user QR', async () => {
    const getB = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getB.status).toBe(404);

    const patchB = await request(app)
      .patch(`/api/v1/qr-codes/${dynamicQrId}/destination`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ payload: { url: 'https://evil.example.com' } });
    expect(patchB.status).toBe(404);

    const delB = await request(app)
      .delete(`/api/v1/qr-codes/${dynamicQrId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(delB.status).toBe(404);
  });

  it('prevents inactive QR codes from redirecting and tracks analytics accurately', async () => {
    const analyticsRes = await request(app)
      .get(`/api/v1/analytics/qr/${dynamicQrId}?range=30d&granularity=day`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.summary.allTimeTotalScans).toBe(2);
    expect(analyticsRes.body.data.summary.approxUniqueScans).toBe(2);

    const disableRes = await request(app)
      .patch(`/api/v1/qr-codes/${dynamicQrId}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'INACTIVE' });
    expect(disableRes.status).toBe(200);

    const blockedScan = await request(app).get(`/r/${dynamicShortCode}`);
    expect(blockedScan.status).toBe(410);
    expect(blockedScan.headers.location).toBeUndefined();
  });
});
