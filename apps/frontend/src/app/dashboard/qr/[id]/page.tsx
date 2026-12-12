'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  History,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import type { QRStatus } from '@qr-platform/shared';
import { QrAnalyticsPanel } from '@/components/analytics/QrAnalyticsPanel';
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
import type { QrCodeDto, QrDestinationDto } from '@/types/api';

export default function QrDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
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

  useEffect(() => {
    if (authLoading || !user || !qrId) return;
    let active = true;
    (async () => {
      try {
        const qrData = await apiClient.get<QrCodeDto>(`/qr-codes/${qrId}`);
        if (!active) return;
        setQr(qrData);
        setErrorMsg(null);

        if (qrData.qrMode === 'DYNAMIC') {
          const destHist = await apiClient.get<QrDestinationDto[]>(
            `/qr-codes/${qrId}/destinations`
          );
          if (!active) return;
          setHistory(destHist);
          setDestPayload(
            qrData.currentDestination?.payloadData ??
              getDefaultPayloadForType(qrData.qrType)
          );
        }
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
  }, [authLoading, user, qrId]);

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
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
          <p className="text-base font-semibold text-rose-600">
            {errorMsg ?? 'QR code not found'}
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Dashboard
          </Link>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      {/* Top Bar */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{qr.title}</h1>
            <QrTypePill type={qr.qrType} />
            <QrModeBadge mode={qr.qrMode} />
            <QrStatusBadge status={qr.status} />
          </div>
          {qr.description ? (
            <p className="mt-1 text-sm text-slate-600">{qr.description}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingStatus}
            onClick={handleToggleStatus}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              qr.status === 'ACTIVE'
                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            {qr.status === 'ACTIVE' ? 'Pause / Disable QR' : 'Activate QR'}
          </button>

          <Link
            href={`/dashboard/qr/${qr.id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Design
          </Link>

          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </div>

      {/* Main Summary + Destination Editor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: QR Image, Permanent URL, Downloads */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <LiveQrPreview payload={qr.encodedPayload} designConfig={qr.designConfig} />

          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-slate-500">
                  {qr.permanentUrl ? 'Permanent Redirect URL' : 'Direct Payload'}
                </span>
                {qr.permanentUrl ? (
                  <a
                    href={qr.permanentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                  >
                    Open Link <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-xs font-semibold text-slate-800">
                  {qr.permanentUrl ?? qr.encodedPayload}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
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
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span>ID: {qr.id.slice(0, 8)}...</span>
                <span>Code: #{qr.shortCode}</span>
                <span>Updated: {new Date(qr.updatedAt).toLocaleDateString()}</span>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Download High-Res QR
              </p>
              <QrDownloadMenu qrId={qr.id} qrTitle={qr.title} />
            </div>
          </div>
        </div>

        {/* Right: Editable Destination + Version History (Dynamic) or Static Notice */}
        <div className="space-y-6 lg:col-span-7">
          {qr.qrMode === 'DYNAMIC' ? (
            <>
              <form
                onSubmit={handleSaveDestination}
                className="rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Update Dynamic Destination
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Changing the destination immediately updates where{' '}
                      <code className="font-mono text-indigo-700">/r/{qr.shortCode}</code>{' '}
                      redirects—without altering the QR image.
                    </p>
                  </div>
                  {qr.currentDestination ? (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-700">
                      v{qr.currentDestination.version}
                    </span>
                  ) : null}
                </div>

                {qr.currentDestination ? (
                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <span className="font-semibold text-slate-600">Current Destination: </span>
                    <span className="break-all font-mono text-slate-900">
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
                      className="block text-sm font-medium text-slate-700"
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
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </div>

                {destErrorMsg ? (
                  <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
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

              {/* Destination Version History */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">Destination History</h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Full audit log of previous destinations—restore any prior target in one click.
                </p>

                <div className="mt-4 space-y-3">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
                        item.isActive
                          ? 'border-indigo-200 bg-indigo-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            v{item.version}
                          </span>
                          {item.isActive ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Active
                            </span>
                          ) : null}
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <Clock className="h-3 w-3" />
                            {new Date(item.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-mono text-xs text-slate-700">
                          {item.destinationUrl}
                        </p>
                        {item.changeNote ? (
                          <p className="mt-0.5 text-xs text-slate-500">{item.changeNote}</p>
                        ) : null}
                      </div>

                      {!item.isActive && item.payloadData ? (
                        <button
                          type="button"
                          disabled={savingDest}
                          onClick={() => handleRestoreVersion(item)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">
                Static Direct-Payload QR Code
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                This QR code encodes its data directly inside the printed matrix so mobile
                devices can read it completely offline without hitting a redirect server.
                Because changing the payload would change the QR pattern itself, its encoded
                content is immutable—though you can still edit its title, description, and
                visual styling and re-download assets anytime.
              </p>
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Encoded Matrix Payload
                </p>
                <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-xs text-slate-800">
                  {qr.encodedPayload}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Analytics Section for Dynamic QRs */}
      {qr.qrMode === 'DYNAMIC' ? (
        <div className="mt-8">
          <QrAnalyticsPanel qrId={qr.id} />
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete QR Code?"
        description={`Deleting "${qr.title}" permanently breaks existing printed copies of this QR code and deletes its destination history and scan logs.`}
        confirmLabel="Delete Permanently"
        isLoading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </DashboardShell>
  );
}
