const DEFAULT_API_BASE =
  process.env.NODE_ENV === 'production'
    ? 'https://qr-djcp.onrender.com/api/v1'
    : 'http://localhost:4000/api/v1';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_BASE).replace(/\/+$/, '');

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryAccessToken: string | null = null;
let refreshInFlight: Promise<{ accessToken?: string } | null> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function hasAccessToken(): boolean {
  return Boolean(inMemoryAccessToken);
}

export function registerUnauthorizedHandler(handler: () => void): void {
  onUnauthorizedCallback = handler;
}

export async function refreshSessionSingleFlight<T = { accessToken?: string }>(): Promise<T | null> {
  if (refreshInFlight) return refreshInFlight as Promise<T | null>;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const json = (await res.json()) as {
        success: boolean;
        data?: { accessToken?: string };
      };
      const newToken = json.data?.accessToken ?? null;
      setAccessToken(newToken);
      return json.data ?? null;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      // Keep the promise briefly cleared after microtask tick so StrictMode double-mount shares it cleanly
      setTimeout(() => {
        refreshInFlight = null;
      }, 200);
    }
  })();

  return refreshInFlight as Promise<T | null>;
}

async function performRefresh(): Promise<string | null> {
  const data = await refreshSessionSingleFlight<{ accessToken?: string }>();
  return data?.accessToken ?? null;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  isFormData?: boolean;
  skipAuthRetry?: boolean;
}

async function requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (!options.isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryAccessToken) {
    headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }

  const execute = async () =>
    fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: options.isFormData
        ? (options.body as FormData)
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
    });

  let response = await execute();

  if (response.status === 401 && !options.skipAuthRetry && !path.startsWith('/auth/')) {
    const newToken = await performRefresh();
    if (newToken) {
      headers['Authorization'] = `Bearer ${newToken}`;
      response = await execute();
    } else {
      onUnauthorizedCallback?.();
    }
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const err = payload?.error;
    throw new ApiClientError(
      response.status,
      err?.message ?? `Request failed with status ${response.status}`,
      err?.code ?? 'REQUEST_FAILED',
      err?.details
    );
  }

  return payload.data as T;
}

export const apiClient = {
  get<T>(path: string, skipAuthRetry = false): Promise<T> {
    return requestJson<T>(path, { method: 'GET', skipAuthRetry });
  },
  post<T>(path: string, body?: unknown, skipAuthRetry = false): Promise<T> {
    return requestJson<T>(path, { method: 'POST', body, skipAuthRetry });
  },
  patch<T>(path: string, body?: unknown): Promise<T> {
    return requestJson<T>(path, { method: 'PATCH', body });
  },
  delete<T>(path: string): Promise<T> {
    return requestJson<T>(path, { method: 'DELETE' });
  },
  upload<T>(path: string, formData: FormData): Promise<T> {
    return requestJson<T>(path, { method: 'POST', body: formData, isFormData: true });
  },
  async downloadQrAsset(
    qrId: string,
    format: 'png' | 'svg' | 'webp' | 'pdf',
    size = 1024,
    fallbackFilename?: string
  ): Promise<void> {
    const url = `${API_BASE}/qr-codes/${qrId}/download?format=${format}&size=${size}`;
    const makeFetch = () =>
      fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers: inMemoryAccessToken
          ? { Authorization: `Bearer ${inMemoryAccessToken}` }
          : {},
      });

    let res = await makeFetch();
    if (res.status === 401) {
      const token = await performRefresh();
      if (token) res = await makeFetch();
    }
    if (!res.ok) {
      throw new ApiClientError(res.status, 'Failed to download QR code file');
    }

    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const filename = match?.[1] ?? fallbackFilename ?? `qr-code.${format}`;

    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  },
  async downloadBulkZip(
    qrIds: string[],
    format: 'png' | 'svg' | 'webp' | 'pdf' = 'png',
    size = 1024
  ): Promise<void> {
    const url = `${API_BASE}/qr-codes/bulk-zip`;
    const makeFetch = () =>
      fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {}),
        },
        body: JSON.stringify({ qrIds, format, size }),
      });

    let res = await makeFetch();
    if (res.status === 401) {
      const token = await performRefresh();
      if (token) res = await makeFetch();
    }
    if (!res.ok) {
      const errPayload = await res.json().catch(() => null);
      throw new ApiClientError(
        res.status,
        errPayload?.error?.message ?? 'Failed to export bulk QR ZIP archive',
        errPayload?.error?.code
      );
    }

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `qrforge-bulk-${qrIds.length}-${format}.zip`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  },
};

export function getPublicApiBase(): string {
  return API_BASE;
}
