'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Check,
  Copy,
  Edit3,
  Eye,
  ExternalLink,
  Layers,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  QR_TYPE_METADATA,
  type QRMode,
  type QRStatus,
  type QRType,
} from '@qr-platform/shared';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LiveQrPreview } from '@/components/qr/LiveQrPreview';
import { QrDownloadMenu } from '@/components/qr/QrDownloadMenu';
import {
  QrModeBadge,
  QrStatusBadge,
  QrTypePill,
} from '@/components/qr/QrTypeBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAuth } from '@/components/ui/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { apiClient, ApiClientError } from '@/lib/api-client';
import type {
  OverviewAnalyticsDto,
  QrCodeDto,
  QrListResponse,
} from '@/types/api';

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();

  const [overview, setOverview] = useState<OverviewAnalyticsDto | null>(null);
  const [qrList, setQrList] = useState<QrListResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingList, setLoadingList] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | QRStatus>('');
  const [typeFilter, setTypeFilter] = useState<'' | QRType>('');
  const [modeFilter, setModeFilter] = useState<'' | QRMode>('');
  const [sortBy, setSortBy] = useState<'createdAt' | 'totalScans' | 'updatedAt' | 'title'>(
    'createdAt'
  );
  const [page, setPage] = useState(1);

  // Interactive states
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [previewQr, setPreviewQr] = useState<QrCodeDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QrCodeDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchOverview = useCallback(async () => {
    try {
      const data = await apiClient.get<OverviewAnalyticsDto>('/analytics/overview');
      setOverview(data);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Failed to load dashboard overview'
      );
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const fetchQrList = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '10');
      params.set('sortBy', sortBy);
      params.set('sortDir', sortBy === 'title' ? 'asc' : 'desc');
      if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('qrType', typeFilter);
      if (modeFilter) params.set('qrMode', modeFilter);

      const data = await apiClient.get<QrListResponse>(`/qr-codes?${params.toString()}`);
      setQrList(data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load QR codes');
    } finally {
      setLoadingList(false);
    }
  }, [page, sortBy, debouncedSearch, statusFilter, typeFilter, modeFilter]);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    (async () => {
      try {
        const data = await apiClient.get<OverviewAnalyticsDto>('/analytics/overview');
        if (active) setOverview(data);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof ApiClientError ? err.message : 'Failed to load dashboard overview'
          );
        }
      } finally {
        if (active) setLoadingOverview(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('limit', '10');
        params.set('sortBy', sortBy);
        params.set('sortDir', sortBy === 'title' ? 'asc' : 'desc');
        if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
        if (statusFilter) params.set('status', statusFilter);
        if (typeFilter) params.set('qrType', typeFilter);
        if (modeFilter) params.set('qrMode', modeFilter);

        const data = await apiClient.get<QrListResponse>(`/qr-codes?${params.toString()}`);
        if (active) {
          setQrList(data);
          setErrorMsg(null);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load QR codes');
        }
      } finally {
        if (active) setLoadingList(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, user, page, sortBy, debouncedSearch, statusFilter, typeFilter, modeFilter]);

  async function handleCopyUrl(qr: QrCodeDto) {
    const textToCopy = qr.permanentUrl ?? qr.encodedPayload;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedId(qr.id);
      toast({
        title: qr.permanentUrl ? 'Permanent URL copied' : 'Payload copied',
        description: textToCopy,
        variant: 'success',
      });
      setTimeout(() => setCopiedId((prev) => (prev === qr.id ? null : prev)), 2000);
    } catch {
      toast({ title: 'Copy failed', variant: 'error' });
    }
  }

  async function handleToggleStatus(qr: QrCodeDto) {
    const nextStatus: QRStatus = qr.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingId(qr.id);
    try {
      const updated = await apiClient.patch<QrCodeDto>(`/qr-codes/${qr.id}/status`, {
        status: nextStatus,
      });
      setQrList((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) => (item.id === qr.id ? updated : item)),
            }
          : prev
      );
      void fetchOverview();
      toast({
        title: `QR code ${nextStatus === 'ACTIVE' ? 'activated' : 'paused'}`,
        description: updated.title,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Status update failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update status',
        variant: 'error',
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/qr-codes/${deleteTarget.id}`);
      toast({
        title: 'QR code deleted',
        description: `${deleteTarget.title} and its scan logs were removed`,
        variant: 'success',
      });
      setDeleteTarget(null);
      await Promise.all([fetchQrList(), fetchOverview()]);
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to delete QR code',
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  }

  const summary = overview?.summary;

  return (
    <DashboardShell>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor scan performance and manage your dynamic and static QR codes.
          </p>
        </div>
        <Link
          href="/dashboard/create"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Create QR Code
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loadingOverview ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            />
          ))
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total QR Codes
                </span>
                <QrCode className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {summary?.totalQrCodes ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary?.dynamicQrCodes ?? 0} dynamic • {summary?.staticQrCodes ?? 0} static
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Active QR Codes
                </span>
                <Layers className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {summary?.activeQrCodes ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary?.inactiveQrCodes ?? 0} paused / inactive
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Scans
                </span>
                <BarChart3 className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {(summary?.totalScans ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">Across all dynamic redirects</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Scans (30 Days)
                </span>
                <Activity className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {(summary?.scansLast30Days ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                ~{(summary?.approxUniqueVisitorsLast30Days ?? 0).toLocaleString()} approx. unique
              </p>
            </div>
          </>
        )}
      </div>

      {/* Scan Trend + Recent QRs */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">14-Day Scan Activity</h2>
              <p className="text-xs text-slate-500">Total scans vs approximate unique visitors</p>
            </div>
          </div>

          <div className="mt-4 h-60 w-full">
            {overview && overview.dailyTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overview.dailyTrend}>
                  <defs>
                    <linearGradient id="overviewScansGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#E2E8F0',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="scans"
                    name="Total Scans"
                    stroke="#4F46E5"
                    strokeWidth={2}
                    fill="url(#overviewScansGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="uniqueScans"
                    name="Approx. Unique"
                    stroke="#10B981"
                    strokeWidth={2}
                    fillOpacity={0}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-sm text-slate-500">
                Scan activity will appear here once your dynamic QR codes are scanned.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900">Recent QR Codes</h2>
          <p className="text-xs text-slate-500">Quick access to latest creations</p>

          <div className="mt-4 space-y-2.5">
            {loadingOverview ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
              ))
            ) : overview && overview.recentQrCodes.length > 0 ? (
              overview.recentQrCodes.map((qr) => (
                <Link
                  key={qr.id}
                  href={`/dashboard/qr/${qr.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/30"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{qr.title}</p>
                    <p className="truncate text-xs text-slate-500">
                      {qr.destinationUrl ?? QR_TYPE_METADATA[qr.qrType].label}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block font-mono text-xs font-semibold text-slate-800">
                      {qr.totalScans}
                    </span>
                    <span className="text-[10px] text-slate-400">scans</span>
                  </div>
                </Link>
              ))
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">No QR codes yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* QR Code Management Table */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="border-b border-slate-200 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Manage QR Codes</h2>
              <p className="text-xs text-slate-500">
                Search, filter, toggle active status, update destinations, or download assets
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="qr-search-input"
                  name="q"
                  type="search"
                  aria-label="Search QR codes"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, URL, or code..."
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <select
                id="qr-filter-mode"
                name="qrMode"
                aria-label="Filter by mode"
                value={modeFilter}
                onChange={(e) => {
                  setModeFilter(e.target.value as '' | QRMode);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="">All Modes</option>
                <option value="DYNAMIC">Dynamic Only</option>
                <option value="STATIC">Static Direct</option>
              </select>

              <select
                id="qr-filter-status"
                name="status"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as '' | QRStatus);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              <select
                id="qr-filter-type"
                name="qrType"
                aria-label="Filter by QR type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as '' | QRType);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="">All Types</option>
                {(Object.keys(QR_TYPE_METADATA) as QRType[]).map((t) => (
                  <option key={t} value={t}>
                    {QR_TYPE_METADATA[t].label}
                  </option>
                ))}
              </select>

              <select
                id="qr-sort-by"
                name="sortBy"
                aria-label="Sort QR codes"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'createdAt' | 'totalScans' | 'updatedAt' | 'title')
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="createdAt">Newest First</option>
                <option value="totalScans">Most Scanned</option>
                <option value="updatedAt">Recently Updated</option>
                <option value="title">Title (A–Z)</option>
              </select>
            </div>
          </div>
        </div>

        {errorMsg ? (
          <div className="flex flex-col items-center justify-center p-10 text-center">
            <p className="text-sm font-medium text-rose-600">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void fetchQrList()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : loadingList ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : !qrList || qrList.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <QrCode className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              {debouncedSearch || statusFilter || typeFilter || modeFilter
                ? 'No matching QR codes'
                : 'Create your first QR code'}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {debouncedSearch || statusFilter || typeFilter || modeFilter
                ? 'Try clearing your search query or adjusting the active filters.'
                : 'Generate a dynamic QR code with an editable destination and trackable scan analytics.'}
            </p>
            <div className="mt-5">
              {debouncedSearch || statusFilter || typeFilter || modeFilter ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('');
                    setTypeFilter('');
                    setModeFilter('');
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Reset Filters
                </button>
              ) : (
                <Link
                  href="/dashboard/create"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  Create QR Code
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3">QR Code</th>
                    <th className="px-4 py-3">Type &amp; Mode</th>
                    <th className="px-4 py-3">Permanent URL / Destination</th>
                    <th className="px-4 py-3">Scans</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {qrList.items.map((qr) => (
                    <tr key={qr.id} className="transition hover:bg-slate-50/60">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setPreviewQr(qr)}
                            title="Preview QR"
                            className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 hover:border-indigo-300"
                          >
                            <LiveQrPreview
                              payload={qr.encodedPayload}
                              designConfig={{
                                ...qr.designConfig,
                                margin: 2,
                                frame: { style: 'none' },
                              }}
                              sizeClassName="w-full"
                              showScanability={false}
                              compact
                            />
                          </button>
                          <div className="min-w-0">
                            <Link
                              href={`/dashboard/qr/${qr.id}`}
                              className="block max-w-[200px] truncate font-semibold text-slate-900 hover:text-indigo-600"
                            >
                              {qr.title}
                            </Link>
                            <span className="font-mono text-xs text-slate-400">
                              #{qr.shortCode}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <QrTypePill type={qr.qrType} />
                          <QrModeBadge mode={qr.qrMode} />
                        </div>
                      </td>

                      <td className="max-w-[280px] px-4 py-4">
                        {qr.permanentUrl ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-mono text-xs font-medium text-indigo-700">
                                {qr.permanentUrl}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyUrl(qr)}
                                aria-label="Copy permanent URL"
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                {copiedId === qr.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                            <p className="truncate text-xs text-slate-500">
                              → {qr.currentDestination?.destinationUrl ?? '—'}
                            </p>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <p className="truncate font-mono text-xs text-slate-600">
                              {qr.encodedPayload}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleCopyUrl(qr)}
                              aria-label="Copy static payload"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {qr.qrMode === 'DYNAMIC' ? qr.totalScans.toLocaleString() : '—'}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={qr.status === 'ACTIVE'}
                            aria-label={`Toggle ${qr.title} active status`}
                            disabled={togglingId === qr.id}
                            onClick={() => handleToggleStatus(qr)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                              qr.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-300'
                            } disabled:opacity-50`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                                qr.status === 'ACTIVE' ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <QrStatusBadge status={qr.status} />
                        </div>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewQr(qr)}
                            title="Preview & Download"
                            aria-label="Preview & Download"
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <Link
                            href={`/dashboard/qr/${qr.id}`}
                            title="Manage Destination & Analytics"
                            aria-label="Manage Destination & Analytics"
                            className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            <BarChart3 className="h-4 w-4" />
                          </Link>
                          <Link
                            href={`/dashboard/qr/${qr.id}/edit`}
                            title="Edit Design & Metadata"
                            aria-label="Edit Design & Metadata"
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Edit3 className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(qr)}
                            title="Delete QR Code"
                            aria-label="Delete QR Code"
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile/Tablet Cards */}
            <div className="divide-y divide-slate-100 lg:hidden">
              {qrList.items.map((qr) => (
                <div key={qr.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/qr/${qr.id}`}
                        className="block truncate text-sm font-bold text-slate-900"
                      >
                        {qr.title}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <QrTypePill type={qr.qrType} />
                        <QrModeBadge mode={qr.qrMode} />
                        <QrStatusBadge status={qr.status} />
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {qr.qrMode === 'DYNAMIC' ? `${qr.totalScans} scans` : 'Offline'}
                    </span>
                  </div>

                  <p className="truncate text-xs text-slate-600">
                    {qr.permanentUrl
                      ? `${qr.permanentUrl} → ${qr.currentDestination?.destinationUrl ?? ''}`
                      : qr.encodedPayload}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(qr)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewQr(qr)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/dashboard/qr/${qr.id}`}
                        className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700"
                      >
                        Manage
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(qr)}
                        aria-label="Delete"
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {qrList.pagination.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
                <span>
                  Page {qrList.pagination.page} of {qrList.pagination.totalPages} (
                  {qrList.pagination.total} total)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= qrList.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* Preview & Download Modal */}
      {previewQr ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-bold text-slate-900">{previewQr.title}</h3>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <QrTypePill type={previewQr.qrType} />
                  <QrModeBadge mode={previewQr.qrMode} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQr(null)}
                aria-label="Close preview"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <LiveQrPreview
                payload={previewQr.encodedPayload}
                designConfig={previewQr.designConfig}
              />
            </div>

            {previewQr.permanentUrl ? (
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">Permanent URL</span>
                  <a
                    href={previewQr.permanentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                  >
                    Test Link <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="mt-1 truncate font-mono text-slate-600">{previewQr.permanentUrl}</p>
              </div>
            ) : null}

            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Download High-Res Asset
              </p>
              <QrDownloadMenu qrId={previewQr.id} qrTitle={previewQr.title} />
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete QR Code?"
        description={
          deleteTarget
            ? `Deleting "${deleteTarget.title}" will permanently break any printed copies of its QR code and erase all scan analytics history.`
            : ''
        }
        confirmLabel="Delete Permanently"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardShell>
  );
}
