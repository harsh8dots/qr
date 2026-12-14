'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Clock,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  History,
  KeyRound,
  Loader2,
  Lock,
  LockOpen,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import type { QRStatus } from '@qr-platform/shared';
import { QrAnalyticsPanel } from '@/components/analytics/QrAnalyticsPanel';
import { UpgradeModal } from '@/components/billing/UpgradeModal';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LiveQrPreview } from '@/components/qr/LiveQrPreview';
import { QrDownloadMenu } from '@/components/qr/QrDownloadMenu';
import {
  getDefaultPayloadForType,
  QrPayloadFields,
} from '@/components/qr/QrPayloadFields';
import {
  QrModeBadge,
  QrStatusBadge,
  QrTypePill,
} from '@/components/qr/QrTypeBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAuth } from '@/components/ui/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { formatInrFromPaise } from '@/lib/razorpay';
import type { QrCodeDto, QrDestinationDto } from '@/types/api';

export default function QrDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, entitlements, isLoading: authLoading, refreshProfile } = useAuth();
  const { toast } = useToast();
  const qrId = params?.id ?? '';

  const [qr, setQr] = useState<QrCodeDto | null>(null);
  const [history, setHistory] = useState<QrDestinationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [destPayload, setDestPayload] = useState<Record<string, unknown>>({});
  const [changeNote, setChangeNote] = useState('');
  const [savingDest, setSavingDest] = useState(false);
  const [destFieldErrors, setDestFieldErrors] = useState<Record<string, string>>({});
  const [destErrorMsg, setDestErrorMsg] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [upgradeMode, setUpgradeMode] = useState<'qr_unlock' | 'analytics' | null>(null);

  const loadQrDetails = useCallback(async () => {
    if (!qrId) return;
    const qrData = await apiClient.get<QrCodeDto>(`/qr-codes/${qrId}`);
    setQr(qrData);
    setDestPayload(
      qrData.currentDestination?.payloadData ??
        qrData.staticStructuredData ??
        getDefaultPayloadForType(qrData.qrType)
    );
    const destHist = await apiClient
      .get<QrDestinationDto[]>(`/qr-codes/${qrId}/destinations`)
      .catch(() => []);
    setHistory(destHist);
  }, [qrId]);

  useEffect(() => {
    if (authLoading || !user || !qrId) return;
    let active = true;
    (async () => {
      try {
        await loadQrDetails();
        if (active) setErrorMsg(null);
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to load QR code');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [authLoading, user, qrId, loadQrDetails]);

  async function handleCopy() {
    if (!qr) return;
    const text = qr.permanentUrl ?? qr.encodedPayload;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast({ title: 'Copied to clipboard', description: text, variant: 'success' });
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleToggleStatus() {
    if (!qr) return;
    const nextStatus: QRStatus = qr.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingStatus(true);
    try {
      const updated = await apiClient.patch<QrCodeDto>(`/qr-codes/${qr.id}/status`, {
        status: nextStatus,
      });
      setQr(updated);
      toast({
        title: `QR code ${nextStatus === 'ACTIVE' ? 'activated' : 'paused'}`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Status update failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update status',
        variant: 'error',
      });
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleSaveDestination(e: React.FormEvent) {
    e.preventDefault();
    if (!qr) return;
    setSavingDest(true);
    setDestErrorMsg(null);
    setDestFieldErrors({});

    try {
      const updated = await apiClient.patch<QrCodeDto>(`/qr-codes/${qr.id}/destination`, {
        payload: destPayload,
        changeNote: changeNote.trim() || undefined,
      });
      setQr(updated);
      setChangeNote('');
      const hist = await apiClient.get<QrDestinationDto[]>(`/qr-codes/${qr.id}/destinations`);
      setHistory(hist);
      toast({
        title: 'Destination updated',
        description: 'Permanent QR URL and QR image remain unchanged.',
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setDestErrorMsg(err.message);
        if (err.code === 'PAYMENT_REQUIRED') {
          setUpgradeMode('qr_unlock');
        }
        if (Array.isArray(err.details)) {
          const map: Record<string, string> = {};
          for (const issue of err.details as Array<{ path?: string; message?: string }>) {
            if (issue.path && issue.message) {
              map[issue.path.replace(/^payload\./, '')] = issue.message;
            }
          }
          setDestFieldErrors(map);
        }
      } else {
        setDestErrorMsg('Failed to update destination');
      }
    } finally {
      setSavingDest(false);
    }
  }

  async function handleRestoreVersion(versionItem: QrDestinationDto) {
    if (!qr || !versionItem.payloadData) return;
    setSavingDest(true);
    setDestErrorMsg(null);
    try {
      const updated = await apiClient.patch<QrCodeDto>(`/qr-codes/${qr.id}/destination`, {
        payload: versionItem.payloadData,
        changeNote: `Restored from v${versionItem.version}`,
      });
      setQr(updated);
      setDestPayload(versionItem.payloadData);
      const hist = await apiClient.get<QrDestinationDto[]>(`/qr-codes/${qr.id}/destinations`);
      setHistory(hist);
      toast({
        title: `Restored v${versionItem.version}`,
        description: updated.currentDestination?.destinationUrl,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Restore failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to restore version',
        variant: 'error',
      });
    } finally {
      setSavingDest(false);
    }
  }

  async function handleDelete() {
    if (!qr) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/qr-codes/${qr.id}`);
      toast({ title: 'QR code deleted', variant: 'success' });
      router.push('/dashboard');
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to delete QR code',
        variant: 'error',
      });
      setDeleting(false);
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

  if (errorMsg || !qr) {
    return (
      <DashboardShell>
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center dark:border-rose-900 dark:bg-slate-900">
          <p className="text-base font-semibold text-rose-600 dark:text-rose-400">
            {errorMsg ?? 'QR code not found'}
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Dashboard
          </Link>
        </div>
      </DashboardShell>
    );
  }

  const perQrPrice = formatInrFromPaise(entitlements?.perQrUnlockPricePaise ?? 900);
  const canEditDestination = qr.canEdit;
  const canViewAnalytics = Boolean(entitlements?.canAccessAnalytics);

  return (
    <DashboardShell>
      {/* Top Bar */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {qr.title}
            </h1>
            <QrTypePill type={qr.qrType} />
            <QrModeBadge mode={qr.qrMode} isUnlockedPaid={qr.isUnlockedPaid} />
            <QrStatusBadge status={qr.status} />
            {qr.hasPassword ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                <KeyRound className="h-3 w-3" /> Password Protected
              </span>
            ) : null}
          </div>
          {qr.description ? (
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{qr.description}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingStatus}
            onClick={handleToggleStatus}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              qr.status === 'ACTIVE'
                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
            }`}
          >
            {qr.status === 'ACTIVE' ? 'Pause / Disable QR' : 'Activate QR'}
          </button>

          <Link
            href={`/dashboard/qr/${qr.id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Design &amp; Controls
          </Link>

          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </div>

      {/* Main Summary + Destination Editor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: QR Image, Permanent URL, Downloads */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <LiveQrPreview payload={qr.encodedPayload} designConfig={qr.designConfig} />

          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Permanent Redirect URL
                </span>
                {qr.permanentUrl ? (
                  <a
                    href={qr.permanentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Open Link <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {qr.permanentUrl ?? qr.encodedPayload}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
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
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Code: #{qr.customSlug || qr.shortCode}</span>
                <span>Scans: {qr.totalScans.toLocaleString()}</span>
                {qr.maxScans ? <span>Max: {qr.maxScans}</span> : null}
                <span>Updated: {new Date(qr.updatedAt).toLocaleDateString()}</span>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Download High-Res QR
              </p>
              <QrDownloadMenu qrId={qr.id} qrTitle={qr.title} />
            </div>
          </div>
        </div>

        {/* Right: Editable Destination OR Static Lock Paywall */}
        <div className="space-y-6 lg:col-span-7">
          {!canEditDestination ? (
            <div className="rounded-2xl border border-amber-200 bg-white p-6 dark:border-amber-900/60 dark:bg-slate-900">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Static QR Code — Destination Editing Locked
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    This Static QR uses your permanent link{' '}
                    <code className="font-mono text-indigo-600 dark:text-indigo-400">
                      /r/{qr.shortCode}
                    </code>{' '}
                    internally, so unlocking it lets you change its destination anytime while
                    keeping your already-printed QR image untouched.
                  </p>
                </div>
              </div>

              {qr.currentDestination ? (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Locked Destination:{' '}
                  </span>
                  <span className="break-all font-mono text-slate-900 dark:text-slate-200">
                    {qr.currentDestination.destinationUrl}
                  </span>
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setUpgradeMode('qr_unlock')}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  <LockOpen className="h-4 w-4" />
                  Unlock Editing Forever ({perQrPrice})
                </button>
                <Link
                  href="/dashboard/billing"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Crown className="h-4 w-4 text-amber-500" />
                  View Pro Plans
                </Link>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSaveDestination}
              className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Update Dynamic Destination
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Changing the destination immediately updates where{' '}
                    <code className="font-mono text-indigo-700 dark:text-indigo-400">
                      /r/{qr.customSlug || qr.shortCode}
                    </code>{' '}
                    redirects—without altering your QR image.
                  </p>
                </div>
                {qr.currentDestination ? (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                    v{qr.currentDestination.version}
                  </span>
                ) : null}
              </div>

              {qr.currentDestination ? (
                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Current Destination:{' '}
                  </span>
                  <span className="break-all font-mono text-slate-900 dark:text-slate-200">
                    {qr.currentDestination.destinationUrl}
                  </span>
                </div>
              ) : null}

              <div className="mt-5 space-y-4">
                <QrPayloadFields
                  qrType={qr.qrType}
                  value={destPayload}
                  onChange={setDestPayload}
                  fieldErrors={destFieldErrors}
                />

                <div>
                  <label
                    htmlFor="dest-note"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Change Note (optional)
                  </label>
                  <input
                    id="dest-note"
                    type="text"
                    maxLength={255}
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="e.g. Switched campaign landing page to Q4 offer"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {destErrorMsg ? (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {destErrorMsg}
                </div>
              ) : null}

              <div className="mt-5 flex justify-end">
                <button
                  type="submit"
                  disabled={savingDest}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingDest ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save New Destination
                </button>
              </div>
            </form>
          )}

          {/* Destination Version History */}
          {history.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Destination History
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Full audit log of previous destinations—restore any prior target in one click.
              </p>

              <div className="mt-4 space-y-3">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
                      item.isActive
                        ? 'border-indigo-200 bg-indigo-50/40 dark:border-indigo-800 dark:bg-indigo-950/30'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          v{item.version}
                        </span>
                        {item.isActive ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            Active
                          </span>
                        ) : null}
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <Clock className="h-3 w-3" />
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-xs text-slate-700 dark:text-slate-300">
                        {item.destinationUrl}
                      </p>
                      {item.changeNote ? (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {item.changeNote}
                        </p>
                      ) : null}
                    </div>

                    {canEditDestination && !item.isActive && item.payloadData ? (
                      <button
                        type="button"
                        disabled={savingDest}
                        onClick={() => handleRestoreVersion(item)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Analytics Section: Subscription-Gated */}
      <div className="mt-8">
        {canViewAnalytics ? (
          <QrAnalyticsPanel qrId={qr.id} />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <BarChart3 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
              Detailed Scan Analytics Require a Pro Subscription
            </h2>
            <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-600 dark:text-slate-400">
              Your QR has safely recorded <strong>{qr.totalScans.toLocaleString()}</strong> scans
              already. Upgrade to a Pro plan (starting at ₹99/mo) to unlock time-series charts,
              device/OS breakdowns, referrers, and city/country logs.
            </p>
            <button
              type="button"
              onClick={() => setUpgradeMode('analytics')}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Crown className="h-4 w-4" />
              Upgrade to Unlock Analytics
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete QR Code?"
        description={`Deleting "${qr.title}" permanently breaks existing printed copies of this QR code and deletes its destination history and scan logs.`}
        confirmLabel="Delete Permanently"
        isLoading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      <UpgradeModal
        open={upgradeMode !== null}
        onClose={() => setUpgradeMode(null)}
        context={upgradeMode ?? 'general'}
        unlockQrTarget={{ id: qr.id, title: qr.title }}
        onSuccess={() => {
          void refreshProfile();
          void loadQrDetails();
        }}
      />
    </DashboardShell>
  );
}
