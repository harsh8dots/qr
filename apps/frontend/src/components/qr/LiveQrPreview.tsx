'use client';

import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  assessScanability,
  renderQrSvg,
  type QRDesignConfig,
} from '@qr-platform/shared';

interface LiveQrPreviewProps {
  payload: string;
  designConfig: Partial<QRDesignConfig>;
  sizeClassName?: string;
  showScanability?: boolean;
  compact?: boolean;
}

export function LiveQrPreview({
  payload,
  designConfig,
  sizeClassName = 'max-w-[260px]',
  showScanability = true,
  compact = false,
}: LiveQrPreviewProps) {
  const rendered = useMemo(() => {
    try {
      return renderQrSvg(payload || 'https://qrforge.app', designConfig, {
        sizeOverride: compact ? 160 : 440,
      });
    } catch {
      return renderQrSvg('https://qrforge.app', designConfig, {
        sizeOverride: compact ? 160 : 440,
      });
    }
  }, [payload, designConfig, compact]);

  const scanability = useMemo(() => assessScanability(designConfig), [designConfig]);

  if (compact) {
    return (
      <div
        className={`qr-svg-container ${sizeClassName}`}
        dangerouslySetInnerHTML={{ __html: rendered.svg }}
      />
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div
        className={`w-full ${sizeClassName} overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-700`}
        style={
          designConfig.background?.transparent
            ? {
                backgroundImage:
                  'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
              }
            : undefined
        }
      >
        <div
          className="qr-svg-container"
          dangerouslySetInnerHTML={{ __html: rendered.svg }}
        />
      </div>

      {showScanability ? (
        <div className="mt-3 w-full">
          {scanability.warnings.length > 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                Contrast {scanability.contrastRatio}:1 — Check scanability
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {scanability.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                High contrast ({scanability.contrastRatio}:1)
              </span>
              <span className="font-mono text-[11px] font-semibold">
                ECC: {scanability.effectiveErrorCorrection}
              </span>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
