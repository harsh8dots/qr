import type {
  EmailPayloadData,
  LocationPayloadData,
  MultilinkPayloadData,
  PdfPayloadData,
  PhonePayloadData,
  QRMode,
  QRPayloadData,
  QRType,
  SocialPayloadData,
  TextPayloadData,
  UrlPayloadData,
  VCardPayloadData,
  WhatsappPayloadData,
  WifiPayloadData,
} from '../types/qr';
import { normalizePhoneNumber } from '../validation/url-security';

function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

function escapeVCardValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function buildMailtoUri(data: EmailPayloadData): string {
  const params: string[] = [];
  if (data.subject?.trim()) {
    params.push(`subject=${encodeURIComponent(data.subject.trim())}`);
  }
  if (data.body?.trim()) {
    params.push(`body=${encodeURIComponent(data.body.trim())}`);
  }
  const query = params.length > 0 ? `?${params.join('&')}` : '';
  return `mailto:${data.email.trim()}${query}`;
}

export function buildWhatsappUrl(data: WhatsappPayloadData): string {
  let digits = normalizePhoneNumber(data.phone).replace(/^\+/, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  const base = `https://wa.me/${digits}`;
  if (data.message?.trim()) {
    return `${base}?text=${encodeURIComponent(data.message.trim())}`;
  }
  return base;
}

export function buildWifiString(data: WifiPayloadData): string {
  const ssid = escapeWifiValue(data.ssid.trim());
  const password = data.encryption === 'nopass' ? '' : escapeWifiValue(data.password ?? '');
  const hidden = data.hidden ? 'true' : 'false';
  return `WIFI:T:${data.encryption};S:${ssid};P:${password};H:${hidden};;`;
}

export function buildLocationUrl(data: LocationPayloadData): string {
  if (data.mode === 'coordinates') {
    const lat = Number(data.latitude).toFixed(6);
    const lng = Number(data.longitude).toFixed(6);
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  return (data.url ?? '').trim();
}

export function buildVCardString(data: VCardPayloadData): string {
  const first = escapeVCardValue(data.firstName.trim());
  const last = escapeVCardValue((data.lastName ?? '').trim());
  const fullName = [data.firstName.trim(), (data.lastName ?? '').trim()]
    .filter(Boolean)
    .join(' ');

  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${last};${first};;;`,
    `FN:${escapeVCardValue(fullName)}`,
  ];

  if (data.organization?.trim()) {
    lines.push(`ORG:${escapeVCardValue(data.organization.trim())}`);
  }
  if (data.jobTitle?.trim()) {
    lines.push(`TITLE:${escapeVCardValue(data.jobTitle.trim())}`);
  }
  if (data.phone?.trim()) {
    lines.push(`TEL;TYPE=CELL:${normalizePhoneNumber(data.phone)}`);
  }
  if (data.email?.trim()) {
    lines.push(`EMAIL;TYPE=INTERNET:${data.email.trim()}`);
  }
  if (data.website?.trim()) {
    lines.push(`URL:${data.website.trim()}`);
  }
  if (data.address?.trim()) {
    lines.push(`ADR;TYPE=WORK:;;${escapeVCardValue(data.address.trim())};;;;`);
  }
  if (data.note?.trim()) {
    lines.push(`NOTE:${escapeVCardValue(data.note.trim())}`);
  }

  lines.push('END:VCARD');
  return lines.join('\r\n');
}

export function formatPermanentRedirectUrl(redirectBaseUrl: string, shortCode: string): string {
  return `${redirectBaseUrl.replace(/\/+$/, '')}/r/${shortCode}`;
}

export function formatHostedVCardUrl(frontendUrl: string, shortCode: string): string {
  return `${frontendUrl.replace(/\/+$/, '')}/v/${shortCode}`;
}

export function formatHostedContentUrl(frontendUrl: string, shortCode: string): string {
  return `${frontendUrl.replace(/\/+$/, '')}/q/${shortCode}`;
}

/**
 * Builds the direct raw payload string (used for offline Wi-Fi display / optional static export).
 */
export function buildDirectPayload(qrType: QRType, payload: QRPayloadData): string {
  switch (qrType) {
    case 'TEXT':
      return (payload as TextPayloadData).text.trim();
    case 'WIFI':
      return buildWifiString(payload as WifiPayloadData);
    case 'PHONE':
      return `tel:${normalizePhoneNumber((payload as PhonePayloadData).phone)}`;
    case 'EMAIL':
      return buildMailtoUri(payload as EmailPayloadData);
    case 'VCARD':
      return buildVCardString(payload as VCardPayloadData);
    case 'URL':
      return (payload as UrlPayloadData).url.trim();
    case 'WHATSAPP':
      return buildWhatsappUrl(payload as WhatsappPayloadData);
    case 'LOCATION':
      return buildLocationUrl(payload as LocationPayloadData);
    case 'SOCIAL':
      return (payload as SocialPayloadData).url.trim();
    case 'PDF':
      return (payload as PdfPayloadData).url.trim();
    case 'MULTILINK':
      return (payload as MultilinkPayloadData).links[0]?.url ?? '';
  }
}

/**
 * Resolves the target destination URL stored in qr_destinations.
 * All platform QR codes route through /r/:shortCode internally so Static QRs can unlock seamlessly.
 */
export function buildDynamicDestinationUrl(
  qrType: QRType,
  payload: QRPayloadData,
  shortCode: string,
  frontendUrl: string
): string {
  switch (qrType) {
    case 'URL':
      return new URL((payload as UrlPayloadData).url.trim()).toString();
    case 'PHONE':
      return `tel:${normalizePhoneNumber((payload as PhonePayloadData).phone)}`;
    case 'EMAIL':
      return buildMailtoUri(payload as EmailPayloadData);
    case 'WHATSAPP':
      return buildWhatsappUrl(payload as WhatsappPayloadData);
    case 'LOCATION':
      return buildLocationUrl(payload as LocationPayloadData);
    case 'VCARD':
      return formatHostedVCardUrl(frontendUrl, shortCode);
    case 'TEXT':
    case 'WIFI':
    case 'MULTILINK':
      return formatHostedContentUrl(frontendUrl, shortCode);
    case 'SOCIAL':
      return new URL((payload as SocialPayloadData).url.trim()).toString();
    case 'PDF':
      return new URL((payload as PdfPayloadData).url.trim()).toString();
  }
}

export function getDisplayTargetSummary(
  qrType: QRType,
  _qrMode: QRMode,
  payload: QRPayloadData
): string {
  if (qrType === 'WIFI') {
    const w = payload as WifiPayloadData;
    return `Wi-Fi: ${w.ssid} (${w.encryption})`;
  }
  if (qrType === 'TEXT') {
    return (payload as TextPayloadData).text;
  }
  if (qrType === 'MULTILINK') {
    const m = payload as MultilinkPayloadData;
    return `${m.title} (${m.links.length} links)`;
  }
  return buildDirectPayload(qrType, payload);
}
