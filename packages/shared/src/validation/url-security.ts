const BLOCKED_SCHEMES = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'blob:',
  'about:',
]);

const ALLOWED_WEB_SCHEMES = new Set(['http:', 'https:']);

function isPrivateOrReservedIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = nums;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIpv6(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host.includes(':')) return false;
  if (host === '::' || host === '::1') return true;
  if (host.startsWith('fe80:')) return true; // link-local
  if (host.startsWith('fc') || host.startsWith('fd')) return true; // ULA fc00::/7
  if (host.startsWith('::ffff:')) {
    const mappedV4 = host.slice(7);
    if (isPrivateOrReservedIpv4(mappedV4)) return true;
  }
  return false;
}

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (isPrivateOrReservedIpv4(lower) || isPrivateOrReservedIpv6(lower)) {
    return true;
  }
  return false;
}

export interface UrlValidationOptions {
  allowLocalhost?: boolean;
  allowedOrigins?: string[];
  maxLength?: number;
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}

/**
 * Validates and normalizes destination HTTP/HTTPS URLs while blocking XSS schemes,
 * embedded credentials, and internal/loopback/metadata IP targets (SSRF/open-redirect hardening).
 */
export function validateSafeHttpUrl(
  rawUrl: string,
  options: UrlValidationOptions = {}
): UrlValidationResult {
  const trimmed = rawUrl.trim();
  const maxLength = options.maxLength ?? 2048;

  if (!trimmed) {
    return { valid: false, error: 'URL is required' };
  }
  if (trimmed.length > maxLength) {
    return { valid: false, error: `URL cannot exceed ${maxLength} characters` };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Please enter a valid URL starting with https:// or http://' };
  }

  const protocol = parsed.protocol.toLowerCase();
  if (BLOCKED_SCHEMES.has(protocol) || !ALLOWED_WEB_SCHEMES.has(protocol)) {
    return { valid: false, error: 'Only http:// and https:// URLs are permitted' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URLs containing embedded username or password are not allowed' };
  }

  if (!parsed.hostname) {
    return { valid: false, error: 'URL must include a valid domain name' };
  }

  const isExplicitlyAllowedOrigin = (options.allowedOrigins ?? []).some((origin) => {
    try {
      return new URL(origin).origin === parsed.origin;
    } catch {
      return false;
    }
  });

  if (!options.allowLocalhost && !isExplicitlyAllowedOrigin && isDisallowedHostname(parsed.hostname)) {
    return {
      valid: false,
      error: 'Private, loopback, and local network addresses are not permitted as destinations',
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

const GOOGLE_MAPS_HOST_PATTERN =
  /^(www\.)?(google\.[a-z.]+|maps\.google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl)$/i;

export function validateGoogleMapsUrl(
  rawUrl: string,
  options: UrlValidationOptions = {}
): UrlValidationResult {
  const base = validateSafeHttpUrl(rawUrl, options);
  if (!base.valid || !base.normalizedUrl) return base;

  const parsed = new URL(base.normalizedUrl);
  if (!GOOGLE_MAPS_HOST_PATTERN.test(parsed.hostname)) {
    return {
      valid: false,
      error: 'Please provide a valid Google Maps URL (google.com/maps, maps.google.com, or maps.app.goo.gl)',
    };
  }
  return base;
}

export function normalizePhoneNumber(rawPhone: string): string {
  const cleaned = rawPhone.trim().replace(/[\s\-().]/g, '');
  return cleaned;
}

export function isValidPhoneNumber(rawPhone: string): boolean {
  const normalized = normalizePhoneNumber(rawPhone);
  return /^\+?[0-9]{6,16}$/.test(normalized);
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
}
