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

describe('QR Type Modes & Payload Builders', () => {
  const schema = createQrInputSchema();

  it('rejects DYNAMIC mode for Wi-Fi and Custom Text', () => {
    const wifiDynamic = schema.safeParse({
      title: 'Office WiFi',
      qrType: 'WIFI',
      qrMode: 'DYNAMIC',
      payload: { ssid: 'Office', password: 'secretpassword', encryption: 'WPA' },
    });
    expect(wifiDynamic.success).toBe(false);

    const textDynamic = schema.safeParse({
      title: 'Note',
      qrType: 'TEXT',
      qrMode: 'DYNAMIC',
      payload: { text: 'Hello world' },
    });
    expect(textDynamic.success).toBe(false);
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

  it('builds dynamic destinations for WhatsApp, Maps, and Hosted vCard', () => {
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
  });
});

describe('SVG QR Renderer & Scanability Assessment', () => {
  it('renders deterministic SVG with elevated ECL when logo is attached', () => {
    const res = renderQrSvg('https://example.com/r/k9x2m7p4q', {
      moduleStyle: 'rounded',
      cornerSquareStyle: 'extra-rounded',
      cornerDotStyle: 'dot',
      frame: { style: 'bottom-label', label: 'SCAN ME', color: '#0F172A', textColor: '#FFFFFF' },
      logo: { url: 'data:image/png;base64,iVBORw0KGgo=', sizeRatio: 0.2, shape: 'circle' },
    });

    expect(res.effectiveErrorCorrection).toBe('H');
    expect(res.svg).toContain('<svg ');
    expect(res.svg).toContain('SCAN ME');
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
