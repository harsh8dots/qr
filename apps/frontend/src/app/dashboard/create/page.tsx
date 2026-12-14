'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Info,
  Loader2,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_QR_DESIGN_CONFIG,
  QR_TYPE_METADATA,
  type QRDesignConfig,
  type QRMode,
  type QRType,
} from '@qr-platform/shared';
import { UpgradeModal } from '@/components/billing/UpgradeModal';
import { DashboardShell } from '@/components/layout/DashboardShell';
import {
  AdvancedQrOptions,
  createEmptyAdvancedState,
  toRoutingRules,
} from '@/components/qr/AdvancedQrOptions';
import { LiveQrPreview } from '@/components/qr/LiveQrPreview';
import { QrDesignCustomizer } from '@/components/qr/QrDesignCustomizer';
import { QrDownloadMenu } from '@/components/qr/QrDownloadMenu';
import {
  getDefaultPayloadForType,
  QrPayloadFields,
} from '@/components/qr/QrPayloadFields';
import { QrModeBadge, QrTypeIcon } from '@/components/qr/QrTypeBadge';
import { useAuth } from '@/components/ui/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { formatInrFromPaise } from '@/lib/razorpay';
import type { QrCodeDto } from '@/types/api';

const QR_TYPES_ORDER: QRType[] = [
  'URL',
  'WHATSAPP',
  'VCARD',
  'PDF',
  'SOCIAL',
  'MULTILINK',
  'LOCATION',
  'PHONE',
  'EMAIL',
  'WIFI',
  'TEXT',
];

export default function CreateQrPage() {
  const { toast } = useToast();
  const { entitlements, refreshProfile } = useAuth();

  const [qrType, setQrType] = useState<QRType>('URL');
  const [qrMode, setQrMode] = useState<QRMode>('DYNAMIC');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [payload, setPayload] = useState<Record<string, unknown>>(() =>
    getDefaultPayloadForType('URL')
  );
  const [design, setDesign] = useState<QRDesignConfig>(DEFAULT_QR_DESIGN_CONFIG);
  const [logoStorageKey, setLogoStorageKey] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState(createEmptyAdvancedState);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdQr, setCreatedQr] = useState<QrCodeDto | null>(null);
  const [copied, setCopied] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const meta = QR_TYPE_METADATA[qrType];
  const defaultRedirectBase =
    process.env.NODE_ENV === 'production'
      ? 'https://qr-djcp.onrender.com'
      : 'http://localhost:4000';
  const redirectBase = (
    process.env.NEXT_PUBLIC_REDIRECT_BASE_URL ?? defaultRedirectBase
  ).replace(/\/+$/, '');

  const perQrRupees = Math.round((entitlements?.perQrUnlockPricePaise ?? 900) / 100);
  const dynamicLocked = qrMode === 'DYNAMIC' && entitlements && !entitlements.canCreateDynamicQr;

  function handleSelectType(nextType: QRType) {
    const nextMeta = QR_TYPE_METADATA[nextType];
    setQrType(nextType);
    if (entitlements && !entitlements.canCreateDynamicQr) {
      setQrMode('STATIC');
    } else {
      setQrMode(nextMeta.defaultMode);
    }
    setPayload(getDefaultPayloadForType(nextType));
    setErrorMsg(null);
    setFieldErrors({});
  }

  // Every QR uses permanent /r/:code internally so Static -> Dynamic unlocks preserve printed image
  const livePreviewPayload = useMemo(() => {
    if (createdQr) return createdQr.encodedPayload;
    const alias = advanced.customSlug.trim() || 'preview9x';
    return `${redirectBase}/r/${alias}`;
  }, [createdQr, redirectBase, advanced.customSlug]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const routingRules = toRoutingRules(advanced);
      const created = await apiClient.post<QrCodeDto>('/qr-codes', {
        title: title.trim() || `${meta.label} QR`,
        description: description.trim(),
        qrType,
        qrMode,
        payload,
        designConfig: design,
        logoStorageKey,
        ...(advanced.customSlug.trim() ? { customSlug: advanced.customSlug.trim() } : {}),
        ...(advanced.password.trim() ? { password: advanced.password.trim() } : {}),
        ...(advanced.activeFrom
          ? { activeFrom: new Date(advanced.activeFrom).toISOString() }
          : {}),
        ...(advanced.expiresAt
          ? { expiresAt: new Date(advanced.expiresAt).toISOString() }
          : {}),
        ...(advanced.maxScans ? { maxScans: Number(advanced.maxScans) } : {}),
        ...(routingRules ? { routingRules } : {}),
      });

      setCreatedQr(created);
      void refreshProfile();
      toast({
        title: 'QR Code Created!',
        description:
          created.qrMode === 'DYNAMIC'
            ? 'Your permanent redirect URL is active and editable anytime.'
            : `Static QR generated cleanly. Unlock editing anytime for ₹${perQrRupees}.`,
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
        if (err.code === 'PAYMENT_REQUIRED') {
          setUpgradeOpen(true);
        }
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
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            QR Code Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Choose a content type, configure Dynamic or unlimited Static mode, and style every pixel
            live.
          </p>
        </div>
      </div>

      {createdQr ? (
        <div className="mx-auto max-w-3xl rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8 dark:border-emerald-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {createdQr.title} is Ready!
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {createdQr.qrMode === 'DYNAMIC'
                  ? 'You can update the destination anytime without changing this QR image.'
                  : `Static QR created with an immutable destination. Unlock editing anytime for ₹${perQrRupees}.`}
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
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Permanent Unique URL
                  </span>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                      {createdQr.permanentUrl ?? createdQr.encodedPayload}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPermanentUrl}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-600"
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
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Target Destination
                    </span>
                    <p className="mt-1 break-all rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                      {createdQr.currentDestination.destinationUrl}
                    </p>
                  </div>
                ) : null}

                <div>
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
                    setAdvanced(createEmptyAdvancedState());
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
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
            {/* Step 1: Select QR Type & Mode */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  1. Choose QR Content Type &amp; Mode
                </h2>
                <QrModeBadge mode={qrMode} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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
                          ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600 dark:border-indigo-400 dark:bg-indigo-950/60 dark:ring-indigo-400'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <QrTypeIcon
                        type={type}
                        className={`h-4 w-4 ${
                          selected
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      />
                      <span className="mt-2 text-xs font-semibold text-slate-900 dark:text-white">
                        {tMeta.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic vs Static Mode Switch */}
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <div className="flex-1">
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      {meta.capabilityNote}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setQrMode('DYNAMIC')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          qrMode === 'DYNAMIC'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700'
                        }`}
                      >
                        Dynamic (Editable Anytime)
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrMode('STATIC')}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          qrMode === 'STATIC'
                            ? 'bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-900'
                            : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700'
                        }`}
                      >
                        <Lock className="h-3 w-3" />
                        Static (Unlimited Free · ₹{perQrRupees} to Unlock Later)
                      </button>
                    </div>

                    {dynamicLocked ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                        <span>
                          You&apos;ve used {entitlements?.dynamicQrCount}/
                          {entitlements?.dynamicQrAllowance} free Dynamic QRs. Switch to Static
                          (free) or buy a credit/subscription.
                        </span>
                        <button
                          type="button"
                          onClick={() => setUpgradeOpen(true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
                        >
                          <Crown className="h-3 w-3" /> Unlock / Upgrade
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </section>

            {/* Step 2: Content & Metadata */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                2. Content &amp; Details
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="qr-title"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qr-desc"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Description (optional)
                  </label>
                  <input
                    id="qr-desc"
                    type="text"
                    maxLength={1000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Internal note or campaign placement"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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

            {/* Step 3: Advanced Controls */}
            <AdvancedQrOptions
              value={advanced}
              onChange={setAdvanced}
              canUseCustomSlug={Boolean(entitlements?.features.customSlugEnabled)}
            />

            {/* Step 4: Customize Appearance */}
            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                3. Customize Design Studio
              </h2>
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
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {errorMsg}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-3">
              <Link
                href="/dashboard"
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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
            <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Live Preview
                </h2>
                <QrModeBadge mode={qrMode} />
              </div>

              <div className="mt-5">
                <LiveQrPreview payload={livePreviewPayload} designConfig={design} />
              </div>

              <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <span className="font-semibold text-slate-800 dark:text-white">
                  Permanent Short Link Preview:
                </span>
                <p className="mt-1 truncate font-mono text-indigo-700 dark:text-indigo-400">
                  {livePreviewPayload}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {qrMode === 'DYNAMIC'
                    ? 'Editable anytime without altering the printed QR image.'
                    : `Locked to initial destination until unlocked (${formatInrFromPaise(
                        entitlements?.perQrUnlockPricePaise ?? 900
                      )}) or subscribed — preserving the same QR image.`}
                </p>
              </div>
            </div>
          </div>
        </form>
      )}

      <UpgradeModal
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        context="dynamic_quota"
        onSuccess={() => {
          setErrorMsg(null);
          void refreshProfile();
        }}
      />
    </DashboardShell>
  );
}
