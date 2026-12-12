import crypto from 'node:crypto';
import type { Request } from 'express';
import geoip from 'geoip-lite';
import { UAParser } from 'ua-parser-js';
import { env } from '../config/env';

const BOT_PATTERN =
  /(bot|crawler|spider|slurp|whatsapp|facebookexternalhit|twitterbot|slackbot|discordbot|telegrambot|linkedinbot|applebot|bingpreview|google-inspectiontool|headlesschrome|lighthouse)/i;

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

function resolveCountryName(countryCode: string | null): string | null {
  if (!countryCode || countryCode.length !== 2) return null;
  try {
    return regionNames.of(countryCode.toUpperCase()) ?? countryCode.toUpperCase();
  } catch {
    return countryCode.toUpperCase();
  }
}

export function extractClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  let ip = '';
  if (typeof xff === 'string' && xff.trim()) {
    ip = xff.split(',')[0].trim();
  } else if (Array.isArray(xff) && xff.length > 0) {
    ip = xff[0].split(',')[0].trim();
  } else {
    ip = req.ip || req.socket?.remoteAddress || '';
  }
  // Strip IPv4-mapped IPv6 prefix ::ffff:
  return ip.replace(/^::ffff:/, '').trim();
}

export function computeVisitorHash(ip: string, userAgent: string): string {
  return crypto
    .createHmac('sha256', env.ANALYTICS_HMAC_SECRET)
    .update(`${ip || 'unknown'}|${userAgent || 'unknown'}`)
    .digest('hex');
}

export interface ParsedScanMetadata {
  visitorHash: string;
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  osName: string | null;
  browserName: string | null;
  countryCode: string | null;
  countryName: string | null;
  city: string | null;
  refererDomain: string | null;
  isBot: boolean;
}

export function extractScanMetadata(req: Request): ParsedScanMetadata {
  const rawUa = (req.headers['user-agent'] ?? '').toString();
  const clientIp = extractClientIp(req);
  const visitorHash = computeVisitorHash(clientIp, rawUa);

  const isBot = BOT_PATTERN.test(rawUa);
  const ua = new UAParser(rawUa).getResult();

  let deviceType: ParsedScanMetadata['deviceType'] = 'unknown';
  if (isBot) {
    deviceType = 'bot';
  } else if (ua.device.type === 'mobile' || ua.device.type === 'wearable') {
    deviceType = 'mobile';
  } else if (ua.device.type === 'tablet') {
    deviceType = 'tablet';
  } else if (ua.browser.name || ua.os.name) {
    deviceType = 'desktop';
  }

  const osName = ua.os.name ? ua.os.name.slice(0, 64) : null;
  const browserName = ua.browser.name ? ua.browser.name.slice(0, 64) : null;

  // Check trusted CDN/proxy geolocation headers first, then fallback to geoip-lite
  const headerCountry = (
    req.headers['cf-ipcountry'] ??
    req.headers['x-vercel-ip-country'] ??
    ''
  )
    .toString()
    .trim()
    .toUpperCase();

  const headerCity = (req.headers['x-vercel-ip-city'] ?? '').toString().trim();

  let countryCode: string | null =
    headerCountry && headerCountry !== 'XX' && headerCountry.length === 2 ? headerCountry : null;
  let city: string | null = headerCity ? decodeURIComponent(headerCity).slice(0, 120) : null;

  if ((!countryCode || !city) && clientIp && clientIp !== '127.0.0.1' && clientIp !== '::1') {
    const geo = geoip.lookup(clientIp);
    if (geo) {
      if (!countryCode && geo.country) {
        countryCode = geo.country.toUpperCase();
      }
      if (!city && geo.city) {
        city = geo.city.slice(0, 120);
      }
    }
  }

  const countryName = resolveCountryName(countryCode);

  let refererDomain: string | null = null;
  const rawReferer = req.headers.referer;
  if (typeof rawReferer === 'string' && rawReferer.trim()) {
    try {
      refererDomain = new URL(rawReferer).hostname.slice(0, 255);
    } catch {
      refererDomain = null;
    }
  }

  return {
    visitorHash,
    deviceType,
    osName,
    browserName,
    countryCode,
    countryName,
    city,
    refererDomain,
    isBot,
  };
}
