'use client';

import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/ToastProvider';

interface QrDownloadMenuProps {
  qrId: string;
  qrTitle: string;
  compact?: boolean;
}

const FORMATS = ['png', 'svg', 'webp', 'pdf'] as const;

export function QrDownloadMenu({ qrId, qrTitle, compact = false }: QrDownloadMenuProps) {
  const { toast } = useToast();
  const [size, setSize] = useState<number>(1024);
  const [downloading, setDownloading] = useState<(typeof FORMATS)[number] | null>(null);

  async function handleDownload(format: (typeof FORMATS)[number]) {
    setDownloading(format);
    try {
      await apiClient.downloadQrAsset(qrId, format, size);
      toast({
        title: `Downloaded ${format.toUpperCase()}`,
        description: `${qrTitle} (${format === 'png' || format === 'webp' ? `${size}px` : 'vector'})`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Download failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to export QR file',
        variant: 'error',
      });
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!compact ? (
        <select
          aria-label="Raster Export Resolution"
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value={512}>512 px</option>
          <option value={1024}>1024 px (HD)</option>
          <option value={2048}>2048 px (Print)</option>
          <option value={4096}>4096 px (Ultra)</option>
        </select>
      ) : null}

      {FORMATS.map((fmt) => (
        <button
          key={fmt}
          type="button"
          disabled={downloading !== null}
          onClick={() => handleDownload(fmt)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
        >
          {downloading === fmt ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          {fmt}
        </button>
      ))}
    </div>
  );
}
