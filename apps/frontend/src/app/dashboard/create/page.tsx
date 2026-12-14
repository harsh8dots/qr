'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  buildDirectPayload,
  DEFAULT_QR_DESIGN_CONFIG,
  QR_TYPE_METADATA,
  type QRDesignConfig,
  type QRMode,
  type QRPayloadData,
  type QRType,
} from '@qr-platform/shared';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { useAuth } from '@/components/ui/AuthProvider';
import { LiveQrPreview } from '@/components/qr/LiveQrPreview';
import { QrDesignCustomizer } from '@/components/qr/QrDesignCustomizer';
import { QrDownloadMenu } from '@/components/qr/QrDownloadMenu';
import {
  getDefaultPayloadForType,
  QrPayloadFields,
} from '@/components/qr/QrPayloadFields';
import { QrModeBadge, QrTypeIcon } from '@/components/qr/QrTypeBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { apiClient, ApiClientError } from '@/lib/api-client';
import type { QrCodeDto } from '@/types/api';

const QR_TYPES_ORDER: QRType[] = [
  'URL',
  'WHATSAPP',
  'VCARD',
  'PDF',
  'SOCIAL',
  'LOCATION',
  'PHONE',
  'EMAIL',
  'WIFI',
  'TEXT',
];

export default function CreateQrPage() {
  const { toast } = useToast();
  const { refreshProfile } = useAuth();

  const [qrType, setQrType] = useState<QRType>('URL');
  const [qrMode, setQrMode] = useState<QRMode>('DYNAMIC');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [payload, setPayload] = useState<Record<string, unknown>>(() =>
    getDefaultPayloadForType('URL')
  );
  const [design, setDesign] = useState<QRDesignConfig>(DEFAULT_QR_DESIGN_CONFIG);
  const [logoStorageKey, setLogoStorageKey] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdQr, setCreatedQr] = useState<QrCodeDto | null>(null);
  const [copied, setCopied] = useState(false);

  const meta = QR_TYPE_METADATA[qrType];
  const defaultRedirectBase =
    process.env.NODE_ENV === 'production'
      ? 'https://qr-djcp.onrender.com'
      : 'http://localhost:4000';
  const redirectBase = (
    process.env.NEXT_PUBLIC_REDIRECT_BASE_URL ?? defaultRedirectBase
  ).replace(/\/+$/, '');

  function handleSelectType(nextType: QRType) {
    const nextMeta = QR_TYPE_METADATA[nextType];
    setQrType(nextType);
    setQrMode(nextMeta.defaultMode);
    setPayload(getDefaultPayloadForType(nextType));
    setErrorMsg(null);
    setFieldErrors({});
  }

  // Live preview string updates immediately on every keystroke
  const livePreviewPayload = useMemo(() => {
    if (createdQr) return createdQr.encodedPayload;
    if (qrMode === 'DYNAMIC') {
      return `${redirectBase}/r/preview9x`;
    }
    try {
      return buildDirectPayload(qrType, payload as unknown as QRPayloadData) || 'QRForge';
    } catch {
      return 'QRForge';
    }
  }, [createdQr, qrMode, qrType, payload, redirectBase]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const created = await apiClient.post<QrCodeDto>('/qr-codes', {
        title: title.trim() || `${meta.label} QR`,
        description: description.trim(),
        qrType,
        qrMode,
        payload,
        designConfig: design,
        logoStorageKey,
      });

      setCreatedQr(created);
      void refreshProfile();
      toast({
        title: 'QR Code Created!',
        description:
          created.qrMode === 'DYNAMIC'
            ? 'Your permanent redirect URL is active and ready to download.'
            : 'Your static direct-payload QR code is ready to download.',
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
        if (Array.isArray(err.details)) {
          const nextFieldErrors: Record<string, string> = {};
          for (const item of err.details as Array<{ path?: string; message?: string }>) {
            if (item.path && item.message) {
              const key = item.path.replace(/^payload\./, '');
              nextFieldErrors[key] = item.message;
            }
          }
          setFieldErrors(nextFieldErrors);
        }
      } else {
        setErrorMsg('Failed to generate QR code. Please check your inputs.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyPermanentUrl() {
    if (!createdQr) return;
    const text = createdQr.permanentUrl ?? createdQr.encodedPayload;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast({ title: 'Copied to clipboard', description: text, variant: 'success' });
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <DashboardShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            QR Code Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Choose a content type, customize colors, pattern, logo, and frame with live preview.
          </p>
        </div>
      </div>

      {createdQr ? (
        <div className="mx-auto max-w-3xl rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">{createdQr.title} is Ready!</h2>
              <p className="text-sm text-slate-600">
                {createdQr.qrMode === 'DYNAMIC'
                  ? 'You can update the destination anytime without changing this QR image.'
                  : 'Direct payload encoded in the QR matrix for offline scanning.'}
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2">
            <LiveQrPreview
              payload={createdQr.encodedPayload}
              designConfig={createdQr.designConfig}
            />

            <div className="flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {createdQr.permanentUrl ? 'Permanent Unique URL' : 'Encoded Direct Payload'}
                  </span>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs font-semibold text-indigo-700">
                      {createdQr.permanentUrl ?? createdQr.encodedPayload}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPermanentUrl}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy
                    </button>
                  </div>
                </div>

                {createdQr.currentDestination ? (
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Current Target Destination
                    </span>
                    <p className="mt-1 break-all rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700">
                      {createdQr.currentDestination.destinationUrl}
                    </p>
                  </div>
                ) : null}

                <div>
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Download QR Code
                  </span>
                  <QrDownloadMenu qrId={createdQr.id} qrTitle={createdQr.title} />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href={`/dashboard/qr/${createdQr.id}`}
                  className="inline-flex flex-1 items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Manage &amp; Analytics
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setCreatedQr(null);
                    setTitle('');
                    setDescription('');
                    setPayload(getDefaultPayloadForType(qrType));
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Create Another
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Studio Controls */}
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Select QR Type */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">1. Choose QR Content Type</h2>
                <QrModeBadge mode={qrMode} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {QR_TYPES_ORDER.map((type) => {
                  const tMeta = QR_TYPE_METADATA[type];
                  const selected = qrType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleSelectType(type)}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <QrTypeIcon
                        type={type}
                        className={`h-4 w-4 ${selected ? 'text-indigo-600' : 'text-slate-500'}`}
                      />
                      <span className="mt-2 text-xs font-semibold text-slate-900">
                        {tMeta.label}
                      </span>
                      <span className="mt-0.5 text-[10px] font-medium text-slate-500">
                        {tMeta.allowedModes.includes('DYNAMIC') ? 'Dynamic' : 'Static only'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic vs Static capability explanation & optional switch */}
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <div className="flex-1">
                    <p className="font-medium text-slate-800">{meta.capabilityNote}</p>

                    {meta.allowedModes.length > 1 ? (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {meta.allowedModes.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setQrMode(m)}
                            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                              qrMode === m
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {m === 'DYNAMIC'
                              ? 'Dynamic Redirect (Editable + Analytics)'
                              : 'Static Direct-Payload (Offline Immutable)'}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </section>

            {/* Step 2: Content & Metadata */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">2. Content &amp; Details</h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="qr-title" className="block text-sm font-medium text-slate-700">
                    QR Title *
                  </label>
                  <input
                    id="qr-title"
                    type="text"
                    required
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`e.g. Summer Campaign ${meta.label}`}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label htmlFor="qr-desc" className="block text-sm font-medium text-slate-700">
                    Description (optional)
                  </label>
                  <input
                    id="qr-desc"
                    type="text"
                    maxLength={1000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Internal note or campaign placement"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <QrPayloadFields
                qrType={qrType}
                value={payload}
                onChange={setPayload}
                fieldErrors={fieldErrors}
              />
            </section>

            {/* Step 3: Customize Appearance */}
            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900">3. Customize Design</h2>
              <QrDesignCustomizer
                design={design}
                onChange={setDesign}
                logoStorageKey={logoStorageKey}
                onLogoStorageKeyChange={setLogoStorageKey}
              />
            </section>

            {errorMsg ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                {errorMsg}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-3">
              <Link
                href="/dashboard"
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {submitting ? 'Generating...' : 'Generate QR Code'}
              </button>
            </div>
          </div>

          {/* Right Sticky Live Preview */}
          <div className="lg:col-span-5">
            <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Live Preview
                </h2>
                <QrModeBadge mode={qrMode} />
              </div>

              <div className="mt-5">
                <LiveQrPreview payload={livePreviewPayload} designConfig={design} />
              </div>

              <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-600">
                {qrMode === 'DYNAMIC' ? (
                  <>
                    <span className="font-semibold text-slate-800">
                      Permanent Short Link Preview:
                    </span>
                    <p className="mt-1 truncate font-mono text-indigo-700">
                      {redirectBase}/r/&lt;unique-9-char-code&gt;
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      A unique short code is assigned upon saving. Future destination edits will
                      never change this URL or the QR matrix.
                    </p>
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-slate-800">Direct Payload Preview:</span>
                    <p className="mt-1 break-all font-mono text-[11px] text-slate-700">
                      {livePreviewPayload}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </form>
      )}
    </DashboardShell>
  );
}
