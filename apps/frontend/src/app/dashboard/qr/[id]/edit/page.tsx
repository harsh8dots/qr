'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import {
  DEFAULT_QR_DESIGN_CONFIG,
  type QRDesignConfig,
} from '@qr-platform/shared';
import { DashboardShell } from '@/components/layout/DashboardShell';
import {
  AdvancedQrOptions,
  createEmptyAdvancedState,
  toRoutingRules,
  type AdvancedQrControlsState,
} from '@/components/qr/AdvancedQrOptions';
import { LiveQrPreview } from '@/components/qr/LiveQrPreview';
import { QrDesignCustomizer } from '@/components/qr/QrDesignCustomizer';
import { useAuth } from '@/components/ui/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { apiClient, ApiClientError } from '@/lib/api-client';
import type { QrCodeDto } from '@/types/api';

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function EditQrDesignPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, entitlements, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const qrId = params?.id ?? '';

  const [qr, setQr] = useState<QrCodeDto | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [design, setDesign] = useState<QRDesignConfig>(DEFAULT_QR_DESIGN_CONFIG);
  const [logoStorageKey, setLogoStorageKey] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState<AdvancedQrControlsState>(createEmptyAdvancedState);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user || !qrId) return;
    (async () => {
      try {
        const data = await apiClient.get<QrCodeDto>(`/qr-codes/${qrId}`);
        setQr(data);
        setTitle(data.title);
        setDescription(data.description);
        setDesign(data.designConfig);
        setAdvanced({
          customSlug: data.customSlug ?? '',
          password: '',
          clearPassword: false,
          activeFrom: toDatetimeLocalValue(data.activeFrom),
          expiresAt: toDatetimeLocalValue(data.expiresAt),
          maxScans: data.maxScans ? String(data.maxScans) : '',
          androidUrl: data.routingRules?.androidUrl ?? '',
          iosUrl: data.routingRules?.iosUrl ?? '',
          desktopUrl: data.routingRules?.desktopUrl ?? '',
        });
      } catch (err) {
        setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to load QR code');
      } finally {
        setLoading(false);
      }
    })();
  }, [authLoading, user, qrId]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!qr) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const body: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim(),
        designConfig: design,
        activeFrom: advanced.activeFrom ? new Date(advanced.activeFrom).toISOString() : null,
        expiresAt: advanced.expiresAt ? new Date(advanced.expiresAt).toISOString() : null,
        maxScans: advanced.maxScans ? Number(advanced.maxScans) : null,
        routingRules: toRoutingRules(advanced),
      };

      if (logoStorageKey !== null) body.logoStorageKey = logoStorageKey;
      if (entitlements?.features.customSlugEnabled) {
        body.customSlug = advanced.customSlug.trim() || null;
      }
      if (advanced.clearPassword) {
        body.password = null;
      } else if (advanced.password.trim()) {
        body.password = advanced.password.trim();
      }

      await apiClient.patch<QrCodeDto>(`/qr-codes/${qr.id}`, body);
      toast({
        title: 'QR design & settings updated',
        description: 'Visual styling and routing settings saved.',
        variant: 'success',
      });
      router.push(`/dashboard/qr/${qr.id}`);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <DashboardShell>
        <div className="flex h-72 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        </div>
      </DashboardShell>
    );
  }

  if (!qr) {
    return (
      <DashboardShell>
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center dark:border-rose-900 dark:bg-slate-900">
          <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
            {errorMsg ?? 'QR not found'}
          </p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="mb-6">
        <Link
          href={`/dashboard/qr/${qr.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to QR Details
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Edit QR Design &amp; Controls
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Update the visual styling, schedule, password, or device routing for{' '}
          <code className="font-mono text-indigo-700 dark:text-indigo-400">
            /r/{qr.customSlug || qr.shortCode}
          </code>
          .
        </p>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Details</h2>
            <div>
              <label
                htmlFor="edit-title"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                QR Title *
              </label>
              <input
                id="edit-title"
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="edit-desc"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Description
              </label>
              <textarea
                id="edit-desc"
                rows={2}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </section>

          <AdvancedQrOptions
            value={advanced}
            onChange={setAdvanced}
            canUseCustomSlug={Boolean(entitlements?.features.customSlugEnabled)}
            hasExistingPassword={qr.hasPassword}
            isEditMode
          />

          <QrDesignCustomizer
            design={design}
            onChange={setDesign}
            logoStorageKey={logoStorageKey}
            onLogoStorageKeyChange={setLogoStorageKey}
          />

          {errorMsg ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {errorMsg}
            </div>
          ) : null}

          <div className="flex justify-end gap-3">
            <Link
              href={`/dashboard/qr/${qr.id}`}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Changes
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Live Updated Preview
            </h2>
            <LiveQrPreview payload={qr.encodedPayload} designConfig={design} />
          </div>
        </div>
      </form>
    </DashboardShell>
  );
}
