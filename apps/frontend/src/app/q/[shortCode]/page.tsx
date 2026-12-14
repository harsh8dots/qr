'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  LayoutList,
  Loader2,
  Lock,
  Type,
  Wifi,
} from 'lucide-react';
import { DEFAULT_QR_DESIGN_CONFIG } from '@qr-platform/shared';
import { LiveQrPreview } from '@/components/qr/LiveQrPreview';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { getPublicApiBase } from '@/lib/api-client';

interface PublicViewData {
  locked?: boolean;
  shortCode: string;
  qrType: string;
  title: string;
  description?: string | null;
  destinationUrl?: string;
  payloadData?: Record<string, unknown> | null;
  wifiString?: string | null;
}

export default function HostedQrContentPage() {
  const params = useParams<{ shortCode: string }>();
  const shortCode = params?.shortCode ?? '';
  const apiBase = getPublicApiBase();

  const [data, setData] = useState<PublicViewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [passwordInput, setPasswordInput] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState(false);

  useEffect(() => {
    if (!shortCode) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${apiBase}/public/qr/${encodeURIComponent(shortCode)}/view`, {
          cache: 'no-store',
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message ?? 'QR content unavailable');
        }
        if (active) setData(json.data as PublicViewData);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load QR content');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [shortCode, apiBase]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setUnlocking(true);
    setUnlockError(null);
    try {
      const res = await fetch(`${apiBase}/public/qr/${encodeURIComponent(shortCode)}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? 'Invalid password');
      }
      const unlocked = json.data as PublicViewData;
      // Direct redirect types redirect automatically once unlocked
      if (
        unlocked.destinationUrl &&
        unlocked.qrType !== 'TEXT' &&
        unlocked.qrType !== 'WIFI' &&
        unlocked.qrType !== 'MULTILINK' &&
        !unlocked.destinationUrl.includes(`/q/${shortCode}`)
      ) {
        window.location.href = unlocked.destinationUrl;
        return;
      }
      setData({ ...unlocked, locked: false });
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Incorrect password');
    } finally {
      setUnlocking(false);
    }
  }

  async function copyText(val: string) {
    await navigator.clipboard.writeText(val);
    setCopiedField(true);
    setTimeout(() => setCopiedField(false), 2000);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            QR Code Unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {error ?? 'This QR code may have expired, reached its scan limit, or been paused.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-100 to-slate-50 p-4 dark:from-slate-950 dark:to-slate-900">
      <div className="absolute right-4 top-4">
        <ThemeToggle compact />
      </div>

      <main className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 shadow-lg dark:border-slate-800 dark:bg-slate-900">
        {data.locked ? (
          <form onSubmit={handleUnlock} className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">{data.title}</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                This QR code is password-protected. Enter the password to continue.
              </p>
            </div>
            {unlockError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {unlockError}
              </div>
            ) : null}
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter password..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={unlocking}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {unlocking ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Unlock Destination
            </button>
          </form>
        ) : data.qrType === 'MULTILINK' ? (
          (() => {
            const p = (data.payloadData ?? {}) as {
              title?: string;
              subtitle?: string;
              themeColor?: string;
              links?: Array<{ label: string; url: string }>;
            };
            const accent = p.themeColor || '#4F46E5';
            return (
              <div className="space-y-5 text-center">
                <div
                  className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-white"
                  style={{ backgroundColor: accent }}
                >
                  <LayoutList className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                    {p.title || data.title}
                  </h1>
                  {p.subtitle ? (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{p.subtitle}</p>
                  ) : null}
                </div>
                <div className="space-y-2.5 text-left">
                  {(p.links ?? []).map((link, idx) => (
                    <a
                      key={idx}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3.5 text-sm font-semibold text-slate-900 transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-800 dark:text-white dark:hover:border-indigo-500 dark:hover:bg-slate-800"
                    >
                      <span>{link.label}</span>
                      <ExternalLink className="h-4 w-4 text-slate-400" />
                    </a>
                  ))}
                </div>
              </div>
            );
          })()
        ) : data.qrType === 'WIFI' ? (
          (() => {
            const p = (data.payloadData ?? {}) as {
              ssid?: string;
              password?: string;
              encryption?: string;
            };
            return (
              <div className="space-y-5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <Wifi className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    {p.ssid || data.title}
                  </h1>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Wi-Fi Security: {p.encryption || 'WPA/WPA2'}
                  </p>
                </div>
                {p.password ? (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                      {p.password}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(p.password ?? '')}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-600"
                    >
                      {copiedField ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy Password
                    </button>
                  </div>
                ) : null}
                {data.wifiString ? (
                  <div className="pt-1">
                    <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                      Scan natively to auto-join Wi-Fi:
                    </p>
                    <LiveQrPreview
                      payload={data.wifiString}
                      designConfig={DEFAULT_QR_DESIGN_CONFIG}
                      sizeClassName="max-w-[180px]"
                      showScanability={false}
                    />
                  </div>
                ) : null}
              </div>
            );
          })()
        ) : data.qrType === 'TEXT' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <Type className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">{data.title}</h1>
                {data.description ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{data.description}</p>
                ) : null}
              </div>
            </div>
            <pre className="whitespace-pre-wrap break-words rounded-2xl border border-slate-200 bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100">
              {String((data.payloadData as { text?: string } | null)?.text ?? '')}
            </pre>
            <button
              type="button"
              onClick={() =>
                void copyText(String((data.payloadData as { text?: string } | null)?.text ?? ''))
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              {copiedField ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedField ? 'Copied!' : 'Copy Text'}
            </button>
          </div>
        ) : (
          <div className="space-y-4 text-center">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">{data.title}</h1>
            <a
              href={data.destinationUrl}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Open Destination <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        )}
      </main>
    </div>
  );
}
