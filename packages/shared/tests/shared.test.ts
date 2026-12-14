import { describe, expect, it } from 'vitest';
import {
  assessScanability,
  buildDirectPayload,
  buildDynamicDestinationUrl,
  createQrInputSchema,
  renderQrSvg,
  validateSafeHttpUrl,
} from '../src';

describe('URL Security Validation', () => {
  it('accepts valid http/https destinations', () => {
    expect(validateSafeHttpUrl('https://google.com').valid).toBe(true);
    expect(validateSafeHttpUrl('https://youtube.com/watch?v=123').valid).toBe(true);
  });

  it('rejects XSS and dangerous URI schemes', () => {
    expect(validateSafeHttpUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateSafeHttpUrl('data:text/html,<script>alert(1)</script>').valid).toBe(false);
    expect(validateSafeHttpUrl('file:///etc/passwd').valid).toBe(false);
  });

  it('rejects SSRF loopback, private RFC1918, metadata IPs, and userinfo', () => {
    expect(validateSafeHttpUrl('http://127.0.0.1:8080/admin').valid).toBe(false);
    expect(validateSafeHttpUrl('http://169.254.169.254/latest/meta-data').valid).toBe(false);
    expect(validateSafeHttpUrl('http://192.168.1.10').valid).toBe(false);
    expect(validateSafeHttpUrl('http://10.0.0.5').valid).toBe(false);
    expect(validateSafeHttpUrl('https://user:pass@example.com').valid).toBe(false);
  });
});

describe('QR Type Modes, Advanced Options & Payload Builders', () => {
  const schema = createQrInputSchema();

  it('supports both STATIC and DYNAMIC modes across types and validates custom slugs + routing', () => {
    const wifiStatic = schema.safeParse({
      title: 'Office WiFi',
      qrType: 'WIFI',
      qrMode: 'STATIC',
      payload: { ssid: 'Office', password: 'secretpassword', encryption: 'WPA' },
    });
    expect(wifiStatic.success).toBe(true);

    const multilinkDynamic = schema.safeParse({
      title: 'Creator Bio',
      qrType: 'MULTILINK',
      qrMode: 'DYNAMIC',
      customSlug: 'creator-bio',
      password: 'pin123',
      maxScans: 500,
      routingRules: {
        iosUrl: 'https://apps.apple.com/app/id123',
        androidUrl: 'https://play.google.com/store/apps/details?id=com.example',
      },
      payload: {
        title: 'My Links',
        links: [{ label: 'Website', url: 'https://example.com' }],
      },
    });
    expect(multilinkDynamic.success).toBe(true);

    const reservedSlug = schema.safeParse({
      title: 'Bad Slug',
      qrType: 'URL',
      customSlug: 'admin',
      payload: { url: 'https://example.com' },
    });
    expect(reservedSlug.success).toBe(false);
  });

  it('builds escaped Wi-Fi direct payload and vCard payload correctly', () => {
    const wifiStr = buildDirectPayload('WIFI', {
      ssid: 'My;Home:WiFi',
      password: 'pass,word\\1',
      encryption: 'WPA',
      hidden: true,
    });
    expect(wifiStr).toBe('WIFI:T:WPA;S:My\\;Home\\:WiFi;P:pass\\,word\\\\1;H:true;;');

    const vcardStr = buildDirectPayload('VCARD', {
      firstName: 'Ada',
      lastName: 'Lovelace',
      phone: '+1 555-123-4567',
      email: 'ada@example.com',
    });
    expect(vcardStr).toContain('BEGIN:VCARD');
    expect(vcardStr).toContain('FN:Ada Lovelace');
    expect(vcardStr).toContain('TEL;TYPE=CELL:+15551234567');
  });

  it('builds destination URLs for WhatsApp, Maps, Hosted vCard, Text, Wi-Fi, and Multi-Link', () => {
    expect(
      buildDynamicDestinationUrl(
        'WHATSAPP',
        { phone: '+1 (555) 234-5678', message: 'Hi there!' },
        'abc123xyz',
        'https://app.example.com'
      )
    ).toBe('https://wa.me/15552345678?text=Hi%20there!');

    expect(
      buildDynamicDestinationUrl(
        'LOCATION',
        { mode: 'coordinates', latitude: 37.422, longitude: -122.084 },
        'abc123xyz',
        'https://app.example.com'
      )
    ).toBe('https://www.google.com/maps/search/?api=1&query=37.422000,-122.084000');

    expect(
      buildDynamicDestinationUrl(
        'VCARD',
        { firstName: 'Ada' },
        'abc123xyz',
        'https://app.example.com'
      )
    ).toBe('https://app.example.com/v/abc123xyz');

    expect(
      buildDynamicDestinationUrl(
        'MULTILINK',
        { title: 'Links', links: [{ label: 'Site', url: 'https://example.com' }] },
        'abc123xyz',
        'https://app.example.com'
      )
    ).toBe('https://app.example.com/q/abc123xyz');
  });
});

describe('SVG QR Renderer & Scanability Assessment', () => {
  it('renders deterministic SVG with elevated ECL, 3-color eyes, ribbon frame & preset icon', () => {
    const res = renderQrSvg('https://example.com/r/k9x2m7p4q', {
      moduleStyle: 'classy',
      cornerSquareStyle: 'leaf',
      cornerDotStyle: 'diamond',
      foreground: {
        type: 'solid',
        color: '#0F172A',
        eyeFrameColor: '#4F46E5',
        eyeDotColor: '#059669',
      },
      background: {
        type: 'gradient',
        color: '#FFFFFF',
        gradientEnd: '#EEF2FF',
        gradientDirection: 'linear-135',
      },
      frame: {
        style: 'ribbon',
        label: 'SCAN NOW',
        color: '#0F172A',
        textColor: '#FFFFFF',
        fontFamily: 'mono',
        fontSize: 'lg',
      },
      logo: { presetIcon: 'whatsapp', sizeRatio: 0.2, shape: 'circle', borderColor: '#4F46E5', borderWidth: 2 },
    });

    expect(res.effectiveErrorCorrection).toBe('H');
    expect(res.svg).toContain('<svg ');
    expect(res.svg).toContain('SCAN NOW');
    expect(res.svg).toContain('#4F46E5');
    expect(res.svg).toContain('#059669');
    expect(res.svg).toContain('<image ');
  });

  it('flags low contrast color combinations', () => {
    const report = assessScanability({
      foreground: { type: 'solid', color: '#E2E8F0' },
      background: { color: '#FFFFFF', transparent: false },
    });
    expect(report.isContrastLow).toBe(true);
    expect(report.warnings.length).toBeGreaterThan(0);
  });
});
