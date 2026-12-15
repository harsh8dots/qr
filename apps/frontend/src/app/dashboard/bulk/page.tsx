'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  CheckCircle2,
  Crown,
  Download,
  Layers,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { DEFAULT_QR_DESIGN_CONFIG, type QRMode } from '@qr-platform/shared';
import { UpgradeModal } from '@/components/billing/UpgradeModal';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { QrModeBadge } from '@/components/qr/QrTypeBadge';
import { useAuth } from '@/components/ui/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { apiClient, ApiClientError } from '@/lib/api-client';
import type { QrCodeDto, QrListResponse } from '@/types/api';

const SAMPLE_LINES = [
  'Store Mumbai, https://example.com/mumbai',
  'Store Pune, https://example.com/pune',
  'Event Pass VIP, https://example.com/vip',
].join('\n');

export default function BulkStudioPage() {
  const { user, entitlements, isLoading: authLoading, refreshProfile } = useAuth();
  const { toast } = useToast();

  const [csvText, setCsvText] = useState(SAMPLE_LINES);
  const [qrMode, setQrMode] = useState<QRMode>('STATIC');
  const [generating, setGenerating] = useState(false);
  const [createdBatch, setCreatedBatch] = useState<QrCodeDto[]>([]);

  const [existingQrs, setExistingQrs] = useState<QrCodeDto[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [zipFormat, setZipFormat] = useState<'png' | 'svg' | 'webp' | 'pdf'>('png');
  const [zipSize, setZipSize] = useState<number>(1024);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const loadExistingQrs = useCallback(async () => {
    setLoadingExisting(true);
    try {
      const res = await apiClient.get<QrListResponse>('/qr-codes?page=1&limit=50&sortBy=createdAt');
      setExistingQrs(res.items);
    } catch {
      // handled gracefully
    } finally {
      setLoadingExisting(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadExistingQrs();
    });
    return () => {
      active = false;
    };
  }, [authLoading, user, loadExistingQrs]);

  const bulkAllowed = Boolean(entitlements?.features.bulkEnabled);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    e.target.value = '';
  }

  async function handleGenerateBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkAllowed) {
      setUpgradeOpen(true);
      return;
    }

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.toLowerCase().startsWith('title,url'));

    if (lines.length === 0) {
      toast({ title: 'Add at least one row', variant: 'error' });
      return;
    }
    if (lines.length > 50) {
      toast({ title: 'Max 50 QRs per batch', variant: 'error' });
      return;
    }

    const items = lines.map((line, i) => {
      const parts = line.split(',').map((p) => p.trim());
      const hasTitle = parts.length >= 2 && /^https?:\/\//i.test(parts[1]);
      const title = hasTitle ? parts[0] : `Batch QR #${i + 1}`;
      const url = hasTitle ? parts[1] : parts[0];
      return {
        title,
        qrType: 'URL',
        qrMode,
        payload: { url },
        designConfig: DEFAULT_QR_DESIGN_CONFIG,
      };
    });

    setGenerating(true);
    try {
      const res = await apiClient.post<{ createdCount: number; items: QrCodeDto[] }>(
        '/qr-codes/bulk',
        { items }
      );
      setCreatedBatch(res.items);
      setSelectedIds(new Set(res.items.map((item) => item.id)));
      void refreshProfile();
      await loadExistingQrs();
      toast({
        title: `Generated ${res.createdCount} QR codes!`,
        description: 'Ready for one-click ZIP download below.',
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'PAYMENT_REQUIRED') {
        setUpgradeOpen(true);
      }
      toast({
        title: 'Bulk generation failed',
        description: err instanceof ApiClientError ? err.message : 'Check CSV URL formatting',
        variant: 'error',
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleDownloadZip() {
    if (!bulkAllowed) {
      setUpgradeOpen(true);
      return;
    }
    if (selectedIds.size === 0) {
      toast({ title: 'Select at least one QR code', variant: 'error' });
      return;
    }
    setDownloadingZip(true);
    try {
      await apiClient.downloadBulkZip(Array.from(selectedIds), zipFormat, zipSize);
      toast({
        title: 'Bulk ZIP downloaded',
        description: `${selectedIds.size} QR files packaged cleanly`,
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'PAYMENT_REQUIRED') {
        setUpgradeOpen(true);
      }
      toast({
        title: 'ZIP export failed',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setDownloadingZip(false);
    }
  }

  function toggleId(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              <Layers className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
              Bulk QR &amp; ZIP Studio
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Batch-create up to 50 URL QR codes from CSV or text and download any selection in a
              single ZIP archive.
            </p>
          </div>

          {!bulkAllowed ? (
            <button
              type="button"
              onClick={() => setUpgradeOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <Crown className="h-4 w-4" />
              Pro Plan Feature — Upgrade
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Batch Generator */}
          <form
            onSubmit={handleGenerateBatch}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                1. Batch Create URL QR Codes
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5 text-indigo-600" />
                Load CSV File
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              {(['DYNAMIC', 'STATIC'] as QRMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setQrMode(m)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    qrMode === m
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {m === 'DYNAMIC' ? 'Dynamic Mode' : 'Static Mode'}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Enter one per line: <code className="font-mono">Title, https://url.com</code> (or
                URLs only, max 50)
              </label>
              <textarea
                rows={8}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={generating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {generating ? 'Creating Batch...' : 'Generate Batch QR Codes'}
            </button>

            {createdBatch.length > 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Created {createdBatch.length} QR codes — pre-selected in the ZIP exporter!
                </div>
              </div>
            ) : null}
          </form>

          {/* Bulk ZIP Exporter */}
          <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <Archive className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  2. Bulk ZIP Export ({selectedIds.size} selected)
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.size === existingQrs.length
                        ? new Set()
                        : new Set(existingQrs.map((q) => q.id))
                    )
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {selectedIds.size === existingQrs.length ? 'Clear All' : 'Select All'}
                </button>
              </div>

              <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
                {loadingExisting ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                  </div>
                ) : existingQrs.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No QR codes yet. Generate some on the left or in QR Studio.
                  </p>
                ) : (
                  existingQrs.map((qr) => (
                    <label
                      key={qr.id}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 text-xs transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(qr.id)}
                          onChange={() => toggleId(qr.id)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900 dark:text-white">
                            {qr.title}
                          </p>
                          <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            /r/{qr.customSlug || qr.shortCode}
                          </p>
                        </div>
                      </div>
                      <QrModeBadge mode={qr.qrMode} isUnlockedPaid={qr.isUnlockedPaid} />
                    </label>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-3">
                <select
                  aria-label="ZIP export file format"
                  value={zipFormat}
                  onChange={(e) =>
                    setZipFormat(e.target.value as 'png' | 'svg' | 'webp' | 'pdf')
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold uppercase text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="png">PNG Format</option>
                  <option value="svg">SVG Vector</option>
                  <option value="webp">WebP Format</option>
                  <option value="pdf">Print PDF</option>
                </select>
                <select
                  aria-label="Export resolution"
                  value={zipSize}
                  onChange={(e) => setZipSize(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value={512}>512 px</option>
                  <option value={1024}>1024 px</option>
                  <option value={2048}>2048 px</option>
                  <option value={4096}>4096 px</option>
                </select>
              </div>

              <button
                type="button"
                disabled={downloadingZip || selectedIds.size === 0}
                onClick={handleDownloadZip}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                {downloadingZip ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Download ZIP Archive ({selectedIds.size})
              </button>

              <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                Or manage individual QR codes on your{' '}
                <Link href="/dashboard" className="font-semibold text-indigo-600 hover:underline">
                  Dashboard
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </div>

      <UpgradeModal
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        context="general"
        onSuccess={() => {
          void refreshProfile();
        }}
      />
    </DashboardShell>
  );
}
