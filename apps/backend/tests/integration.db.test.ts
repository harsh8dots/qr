import crypto from 'node:crypto';
import JSZip from 'jszip';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ensurePlatformDefaults } from '../src/config/bootstrap';
import { env } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import {
  createRazorpayOrder,
  processRazorpayWebhook,
  verifyAndCaptureRazorpayPayment,
} from '../src/modules/billing/billing.service';

const RUN_DB_TESTS = process.env.RUN_DB_TESTS === 'true';

describe.skipIf(!RUN_DB_TESTS)('PostgreSQL End-to-End Platform Verification', () => {
  const app = createApp();
  const runId = Date.now();
  const userAEmail = `user-a-${runId}@example.com`;
  const userBEmail = `user-b-${runId}@example.com`;
  const adminTestEmail = `admin-test-${runId}@example.com`;

  let userAId = '';
  let adminTestId = '';
  let tokenA = '';
  let tokenB = '';
  let adminToken = '';

  let dynamicQrId = '';
  let dynamicShortCode = '';
  let dynamicPermanentUrl = '';
  let initialSvgBody = '';

  let staticQrId = '';
  let staticShortCode = '';
  let staticSvgBeforeUnlock = '';

  let passwordQrShortCode = '';
  let osRoutedShortCode = '';

  beforeAll(async () => {
    if (!RUN_DB_TESTS) return;
    await prisma.$connect();
    await ensurePlatformDefaults();
  });

  afterAll(async () => {
    if (!RUN_DB_TESTS) return;
    await prisma.user.deleteMany({
      where: { email: { in: [userAEmail, userBEmail, adminTestEmail] } },
    });
    await prisma.subscriptionPlan.deleteMany({
      where: { slug: `promo-${runId}` },
    });
    await prisma.$disconnect();
  });

  it('registers users with Free 10-dynamic quota & analytics locked, and enforces ADMIN RBAC', async () => {
    const resA = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Alice Owner',
      email: userAEmail,
      password: 'Password123',
    });
    expect(resA.status).toBe(201);
    expect(resA.body.data.subscription.planTier).toBe('FREE');
    expect(resA.body.data.entitlements.freeDynamicQrLimit).toBe(10);
    expect(resA.body.data.entitlements.canAccessAnalytics).toBe(false);
    userAId = resA.body.data.user.id;
    tokenA = resA.body.data.accessToken;

    const resB = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Bob Intruder',
      email: userBEmail,
      password: 'Password123',
    });
    expect(resB.status).toBe(201);
    tokenB = resB.body.data.accessToken;

    // Non-admin user must be blocked from /admin endpoints
    const forbiddenRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(forbiddenRes.status).toBe(403);

    // Promote a dedicated test admin and verify /admin access
    const regAdmin = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Test Admin',
      email: adminTestEmail,
      password: 'Password123',
    });
    expect(regAdmin.status).toBe(201);
    adminTestId = regAdmin.body.data.user.id;
    await prisma.user.update({
      where: { id: adminTestId },
      data: { role: 'ADMIN' },
    });
    const loginAdmin = await request(app).post('/api/v1/auth/login').send({
      email: adminTestEmail,
      password: 'Password123',
    });
    expect(loginAdmin.status).toBe(200);
    expect(loginAdmin.body.data.user.role).toBe('ADMIN');
    expect(loginAdmin.body.data.entitlements.canAccessAnalytics).toBe(true);
    adminToken = loginAdmin.body.data.accessToken;

    const adminOverview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.data.totalUsers).toBeGreaterThanOrEqual(3);
  });

  it('creates QR codes across all 11 supported types with internal permanent redirect URLs and honors Static/Dynamic quotas', async () => {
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
      {
        title: 'Creator Bio',
        qrType: 'MULTILINK',
        qrMode: 'DYNAMIC',
        payload: {
          title: 'Alice Links',
          links: [{ label: 'Website', url: 'https://example.com' }],
        },
      },
    ];

    for (const item of cases) {
      const res = await request(app)
        .post('/api/v1/qr-codes')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(item);
      expect(res.status).toBe(201);
      // Every QR embeds permanent /r/:shortCode URL internally
      expect(res.body.data.encodedPayload).toBe(res.body.data.permanentUrl);
      expect(res.body.data.permanentUrl).toContain('/r/');

      if (item.title === 'Google Dynamic') {
        dynamicQrId = res.body.data.id;
        dynamicShortCode = res.body.data.shortCode;
        dynamicPermanentUrl = res.body.data.permanentUrl;
      }
      if (item.title === 'Offline Note') {
        staticQrId = res.body.data.id;
        staticShortCode = res.body.data.shortCode;
        expect(res.body.data.canEdit).toBe(false);
      }
    }

    // 9 Dynamic QRs created so far; create the 10th free Dynamic QR
    const dyn10 = await request(app)
      .post('/api/v1/qr-codes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Free Slot 10',
        qrType: 'URL',
        qrMode: 'DYNAMIC',
        payload: { url: 'https://example.com/10' },
      });
    expect(dyn10.status).toBe(201);

    // 11th Dynamic QR on FREE plan must be blocked with 402 PAYMENT_REQUIRED
    const dyn11 = await request(app)
      .post('/api/v1/qr-codes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Blocked Slot 11',
        qrType: 'URL',
        qrMode: 'DYNAMIC',
        payload: { url: 'https://example.com/11' },
      });
    expect(dyn11.status).toBe(402);

    // Unlimited Static QRs must still be allowed even after exhausting 10 Dynamic QRs
    const extraStatic = await request(app)
      .post('/api/v1/qr-codes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Unlimited Static QR',
        qrType: 'URL',
        qrMode: 'STATIC',
        payload: { url: 'https://example.com/static-free' },
      });
    expect(extraStatic.status).toBe(201);
  });

  it('locks Static QR destination edits until Rs 9 Razorpay unlock, and preserves QR image + permanent URL after unlock', async () => {
    const svgBefore = await request(app)
      .get(`/api/v1/qr-codes/${staticQrId}/download?format=svg`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(svgBefore.status).toBe(200);
    staticSvgBeforeUnlock = svgBefore.text;

    // Editing Static QR without payment returns 402
    const blockedEdit = await request(app)
      .patch(`/api/v1/qr-codes/${staticQrId}/destination`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ payload: { text: 'Updated Note' } });
    expect(blockedEdit.status).toBe(402);

    // Unlock via server-computed Razorpay order (mock order gateway + real HMAC SHA256 verify)
    const testSecret = 'rzp_test_secret_for_vitest';
    const order = await createRazorpayOrder(
      userAId,
      { purpose: 'QR_UNLOCK', qrCodeId: staticQrId },
      { createOrder: async () => ({ id: `order_unlock_${runId}` }) }
    );
    expect(order.amountPaise).toBe(900); // Rs 9 from PostgreSQL billing_settings

    const fakePaymentId = `pay_unlock_${runId}`;
    const signature = crypto
      .createHmac('sha256', testSecret)
      .update(`${order.razorpayOrderId}|${fakePaymentId}`)
      .digest('hex');

    const verified = await verifyAndCaptureRazorpayPayment(
      userAId,
      {
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: fakePaymentId,
        razorpaySignature: signature,
      },
      testSecret
    );
    expect(verified.verified).toBe(true);

    // Editing Static QR now succeeds, converts to DYNAMIC, keeps exact shortCode & SVG!
    const editRes = await request(app)
      .patch(`/api/v1/qr-codes/${staticQrId}/destination`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ payload: { text: 'Updated Paid Text!' }, changeNote: 'Unlocked via Rs 9' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.qrMode).toBe('DYNAMIC');
    expect(editRes.body.data.isUnlockedPaid).toBe(true);
    expect(editRes.body.data.shortCode).toBe(staticShortCode);

    const svgAfter = await request(app)
      .get(`/api/v1/qr-codes/${staticQrId}/download?format=svg`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(svgAfter.text).toBe(staticSvgBeforeUnlock);

    // Per-QR payment does NOT unlock analytics
    const lockedAnalytics = await request(app)
      .get(`/api/v1/analytics/qr/${staticQrId}?range=30d&granularity=day`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(lockedAnalytics.status).toBe(403);
  });

  it('redirects to initial URL, updates destination to YouTube while preserving QR image & permanent URL', async () => {
    const svgBefore = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}/download?format=svg`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(svgBefore.status).toBe(200);
    initialSvgBody = svgBefore.text;

    const firstScan = await request(app)
      .get(`/r/${dynamicShortCode}`)
      .set(
        'User-Agent',
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36'
      );
    expect(firstScan.status).toBe(302);
    expect(firstScan.headers.location).toBe('https://google.com/');
    expect(firstScan.headers['cache-control']).toContain('no-store');

    const patchRes = await request(app)
      .patch(`/api/v1/qr-codes/${dynamicQrId}/destination`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        payload: { url: 'https://youtube.com' },
        changeNote: 'Switched to YouTube',
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.shortCode).toBe(dynamicShortCode);
    expect(patchRes.body.data.permanentUrl).toBe(dynamicPermanentUrl);
    expect(patchRes.body.data.currentDestination.version).toBe(2);
    expect(patchRes.body.data.currentDestination.destinationUrl).toBe('https://youtube.com/');

    const svgAfter = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}/download?format=svg`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(svgAfter.text).toBe(initialSvgBody);

    const secondScan = await request(app)
      .get(`/r/${dynamicShortCode}`)
      .set(
        'User-Agent',
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'
      );
    expect(secondScan.status).toBe(302);
    expect(secondScan.headers.location).toBe('https://youtube.com/');

    const histRes = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}/destinations`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.length).toBe(2);
  });

  it('records scans on free plan while blocking detailed analytics until paid subscription activates, and handles expiry cleanly', async () => {
    // Detailed analytics locked on Free plan
    const blockedAnalytics = await request(app)
      .get(`/api/v1/analytics/qr/${dynamicQrId}?range=30d&granularity=day`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(blockedAnalytics.status).toBe(403);

    // Overview marks analyticsLocked = true
    const overviewLocked = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(overviewLocked.status).toBe(200);
    expect(overviewLocked.body.data.analyticsLocked).toBe(true);

    // Purchase Monthly Rs 99 subscription via Razorpay webhook flow (HMAC raw body)
    const plansRes = await request(app).get('/api/v1/plans');
    expect(plansRes.status).toBe(200);
    const monthlyPlan = plansRes.body.data.plans.find((p: { slug: string }) => p.slug === 'monthly');
    expect(monthlyPlan.priceInrPaise).toBe(9900);

    const subOrder = await createRazorpayOrder(
      userAId,
      { purpose: 'SUBSCRIPTION', planId: monthlyPlan.id },
      { createOrder: async () => ({ id: `order_sub_${runId}` }) }
    );
    expect(subOrder.amountPaise).toBe(9900);

    const webhookSecret = 'rzp_webhook_secret_vitest';
    const webhookBody = Buffer.from(
      JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: `pay_sub_${runId}`,
              order_id: subOrder.razorpayOrderId,
            },
          },
        },
      }),
      'utf-8'
    );
    const webhookSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(webhookBody)
      .digest('hex');

    const wh1 = await processRazorpayWebhook(webhookBody, webhookSig, webhookSecret);
    expect(wh1.received).toBe(true);
    expect(wh1.alreadyProcessed).toBe(false);
    // Idempotent duplicate webhook replay must not create duplicate effects
    const wh2 = await processRazorpayWebhook(webhookBody, webhookSig, webhookSecret);
    expect(wh2.alreadyProcessed).toBe(true);

    // Now analytics unlocks and exposes the scans recorded earlier!
    const analyticsRes = await request(app)
      .get(`/api/v1/analytics/qr/${dynamicQrId}?range=30d&granularity=day`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.summary.allTimeTotalScans).toBe(2);
    expect(analyticsRes.body.data.summary.approxUniqueScans).toBe(2);

    // Paid subscriber can create unlimited Dynamic QRs, custom slugs, password QR, OS routing & bulk ZIP
    const osQrRes = await request(app)
      .post('/api/v1/qr-codes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'App Store Router',
        qrType: 'URL',
        qrMode: 'DYNAMIC',
        customSlug: `app-${runId}`,
        payload: { url: 'https://example.com/web' },
        routingRules: {
          androidUrl: 'https://play.google.com/store/apps/details?id=example',
          iosUrl: 'https://apps.apple.com/app/id123456',
        },
        maxScans: 2,
      });
    expect(osQrRes.status).toBe(201);
    osRoutedShortCode = osQrRes.body.data.customSlug;

    const androidScan = await request(app)
      .get(`/r/${osRoutedShortCode}`)
      .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/124.0 Mobile');
    expect(androidScan.status).toBe(302);
    expect(androidScan.headers.location).toBe('https://play.google.com/store/apps/details?id=example');

    const iosScan = await request(app)
      .get(`/r/${osRoutedShortCode}`)
      .set('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Safari/604.1');
    expect(iosScan.status).toBe(302);
    expect(iosScan.headers.location).toBe('https://apps.apple.com/app/id123456');

    // 3rd scan exceeds maxScans: 2 -> returns 410
    const exceededScan = await request(app).get(`/r/${osRoutedShortCode}`);
    expect(exceededScan.status).toBe(410);

    // Password-protected QR check
    const pwdQrRes = await request(app)
      .post('/api/v1/qr-codes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Secret VIP Link',
        qrType: 'URL',
        qrMode: 'DYNAMIC',
        payload: { url: 'https://example.com/vip' },
        password: 'vip-pass-99',
      });
    expect(pwdQrRes.status).toBe(201);
    passwordQrShortCode = pwdQrRes.body.data.shortCode;

    const pwdRedirect = await request(app).get(`/r/${passwordQrShortCode}`);
    expect(pwdRedirect.status).toBe(302);
    expect(pwdRedirect.headers.location).toContain(`/q/${passwordQrShortCode}`);

    const badUnlock = await request(app)
      .post(`/api/v1/public/qr/${passwordQrShortCode}/unlock`)
      .send({ password: 'wrong' });
    expect(badUnlock.status).toBe(401);

    const okUnlock = await request(app)
      .post(`/api/v1/public/qr/${passwordQrShortCode}/unlock`)
      .send({ password: 'vip-pass-99' });
    expect(okUnlock.status).toBe(200);
    expect(okUnlock.body.data.destinationUrl).toBe('https://example.com/vip');

    // Bulk ZIP export for 2 QR IDs
    const zipRes = await request(app)
      .post('/api/v1/qr-codes/bulk-zip')
      .set('Authorization', `Bearer ${tokenA}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .send({ qrIds: [dynamicQrId, staticQrId], format: 'svg', size: 512 });
    expect(zipRes.status).toBe(200);
    const zip = await JSZip.loadAsync(zipRes.body as Buffer);
    expect(Object.keys(zip.files).length).toBe(2);

    // Expire User A's subscription -> analytics locks again without deleting QRs
    await prisma.subscription.updateMany({
      where: { userId: userAId, status: 'ACTIVE' },
      data: { currentPeriodEnd: new Date(Date.now() - 60000) },
    });
    const afterExpiryAnalytics = await request(app)
      .get(`/api/v1/analytics/qr/${dynamicQrId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(afterExpiryAnalytics.status).toBe(403);
    const stillExists = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(stillExists.status).toBe(200);
  });

  it('blocks unauthorized users, enforces inactive status, and verifies Admin dynamic plan + billing controls', async () => {
    const getB = await request(app)
      .get(`/api/v1/qr-codes/${dynamicQrId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getB.status).toBe(404);

    const disableRes = await request(app)
      .patch(`/api/v1/qr-codes/${dynamicQrId}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'INACTIVE' });
    expect(disableRes.status).toBe(200);

    const blockedScan = await request(app).get(`/r/${dynamicShortCode}`);
    expect(blockedScan.status).toBe(410);

    // Admin creates custom plan dynamically from PostgreSQL
    const createPlan = await request(app)
      .post('/api/v1/admin/plans')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        slug: `promo-${runId}`,
        name: 'Promo Quarterly',
        priceInrPaise: 19900,
        durationDays: 90,
        maxDynamicQrs: 100,
        analyticsEnabled: true,
      });
    expect(createPlan.status).toBe(201);
    expect(createPlan.body.data.slug).toBe(`promo-${runId}`);
  });

  it('returns 400 when Razorpay is unconfigured and supports opt-in RAZORPAY_DEMO_MODE checkout', async () => {
    const prevDemo = env.RAZORPAY_DEMO_MODE;
    const prevKey = env.RAZORPAY_KEY_ID;
    const prevSecret = env.RAZORPAY_KEY_SECRET;

    try {
      (env as { RAZORPAY_DEMO_MODE: 'true' | 'false' }).RAZORPAY_DEMO_MODE = 'false';
      (env as { RAZORPAY_KEY_ID: string }).RAZORPAY_KEY_ID = '';
      (env as { RAZORPAY_KEY_SECRET: string }).RAZORPAY_KEY_SECRET = '';

      const plansUnconfigured = await request(app).get('/api/v1/plans');
      expect(plansUnconfigured.status).toBe(200);
      expect(plansUnconfigured.body.data.demoMode).toBe(false);
      expect(plansUnconfigured.body.data.razorpayConfigured).toBe(false);

      const missingKeyOrder = await request(app)
        .post('/api/v1/billing/razorpay/create-order')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ purpose: 'DYNAMIC_CREDIT', quantity: 1 });
      expect(missingKeyOrder.status).toBe(400);

      (env as { RAZORPAY_DEMO_MODE: 'true' | 'false' }).RAZORPAY_DEMO_MODE = 'true';
      const demoOrder = await request(app)
        .post('/api/v1/billing/razorpay/create-order')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ purpose: 'DYNAMIC_CREDIT', quantity: 2 });
      expect(demoOrder.status).toBe(201);
      expect(demoOrder.body.data.demoMode).toBe(true);
      expect(demoOrder.body.data.amountPaise).toBe(1800);
      expect(demoOrder.body.data.razorpayOrderId).toMatch(/^order_demo_/);

      const demoComplete = await request(app)
        .post('/api/v1/billing/razorpay/demo-complete')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ razorpayOrderId: demoOrder.body.data.razorpayOrderId });
      expect(demoComplete.status).toBe(200);
      expect(demoComplete.body.data.verified).toBe(true);
      expect(demoComplete.body.data.entitlements.extraDynamicCredits).toBeGreaterThanOrEqual(2);
    } finally {
      (env as { RAZORPAY_DEMO_MODE: 'true' | 'false' }).RAZORPAY_DEMO_MODE = prevDemo;
      (env as { RAZORPAY_KEY_ID: string }).RAZORPAY_KEY_ID = prevKey;
      (env as { RAZORPAY_KEY_SECRET: string }).RAZORPAY_KEY_SECRET = prevSecret;
    }
  });
});
