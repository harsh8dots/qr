'use client';

import React, { useState } from 'react';
import { ImagePlus, Loader2, Palette, Shapes, Frame, Trash2 } from 'lucide-react';
import type {
  CornerDotStyle,
  CornerSquareStyle,
  ErrorCorrectionLevel,
  FrameStyle,
  LogoShape,
  ModuleStyle,
  QRDesignConfig,
} from '@qr-platform/shared';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/ToastProvider';

type DesignTab = 'colors' | 'shapes' | 'logo' | 'frame';

const PRESET_THEMES: Array<{
  name: string;
  fg: string;
  gradientEnd?: string;
  bg: string;
}> = [
  { name: 'Classic Slate', fg: '#0F172A', bg: '#FFFFFF' },
  { name: 'Indigo Pulse', fg: '#4338CA', gradientEnd: '#06B6D4', bg: '#FFFFFF' },
  { name: 'Emerald Brand', fg: '#065F46', gradientEnd: '#10B981', bg: '#FFFFFF' },
  { name: 'Crimson Studio', fg: '#9F1239', bg: '#FFF1F2' },
  { name: 'Midnight Gold', fg: '#1E293B', gradientEnd: '#B45309', bg: '#FFFBEB' },
];

interface QrDesignCustomizerProps {
  design: QRDesignConfig;
  onChange: (next: QRDesignConfig) => void;
  logoStorageKey: string | null;
  onLogoStorageKeyChange: (key: string | null) => void;
}

export function QrDesignCustomizer({
  design,
  onChange,
  onLogoStorageKeyChange,
}: QrDesignCustomizerProps) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<DesignTab>('colors');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const hasLogo = Boolean(design.logo?.url);

  async function handleLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploaded = await apiClient.upload<{ url: string; storageKey: string }>(
        '/uploads/logo',
        formData
      );

      onLogoStorageKeyChange(uploaded.storageKey);
      onChange({
        ...design,
        errorCorrectionLevel: 'H',
        logo: {
          url: uploaded.url,
          sizeRatio: design.logo?.sizeRatio ?? 0.2,
          margin: design.logo?.margin ?? 6,
          shape: design.logo?.shape ?? 'rounded',
        },
      });
      toast({
        title: 'Logo uploaded',
        description: 'Error correction automatically set to High (H) for optimal scanability',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Logo upload failed',
        description:
          err instanceof ApiClientError
            ? err.message
            : 'Upload a PNG, JPG, or WebP image under 2 MB',
        variant: 'error',
      });
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  }

  function removeLogo() {
    onLogoStorageKeyChange(null);
    onChange({
      ...design,
      logo: null,
    });
  }

  const tabs: Array<{ id: DesignTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'colors', label: 'Colors', icon: Palette },
    { id: 'shapes', label: 'Pattern & Eyes', icon: Shapes },
    { id: 'logo', label: 'Logo', icon: ImagePlus },
    { id: 'frame', label: 'Frame', icon: Frame },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap border-b border-slate-200 px-2 pt-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                active
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="p-5">
        {activeTab === 'colors' ? (
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Quick Presets
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {PRESET_THEMES.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...design,
                        foreground: {
                          ...design.foreground,
                          type: preset.gradientEnd ? 'gradient' : 'solid',
                          color: preset.fg,
                          gradientEnd: preset.gradientEnd ?? '#4F46E5',
                        },
                        background: {
                          ...design.background,
                          color: preset.bg,
                          transparent: false,
                        },
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-slate-50"
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-slate-200"
                      style={{
                        background: preset.gradientEnd
                          ? `linear-gradient(135deg, ${preset.fg}, ${preset.gradientEnd})`
                          : preset.fg,
                      }}
                    />
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Foreground Style
                </label>
                <div className="mt-1.5 flex rounded-xl border border-slate-200 p-1">
                  {(['solid', 'gradient'] as const).map((fgType) => (
                    <button
                      key={fgType}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...design,
                          foreground: { ...design.foreground, type: fgType },
                        })
                      }
                      className={`flex-1 rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
                        design.foreground.type === fgType
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {fgType}
                    </button>
                  ))}
                </div>
              </div>

              {design.foreground.type === 'gradient' ? (
                <div>
                  <label
                    htmlFor="grad-direction"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Gradient Direction
                  </label>
                  <select
                    id="grad-direction"
                    value={design.foreground.gradientDirection ?? 'linear-45'}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        foreground: {
                          ...design.foreground,
                          gradientDirection: e.target.value as 'linear-45' | 'linear-90' | 'radial',
                        },
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="linear-45">Diagonal (45°)</option>
                    <option value="linear-90">Vertical</option>
                    <option value="radial">Radial Center</option>
                  </select>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="fg-color" className="block text-sm font-medium text-slate-700">
                  Foreground Color
                </label>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 p-2">
                  <input
                    id="fg-color"
                    type="color"
                    value={design.foreground.color}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        foreground: { ...design.foreground, color: e.target.value.toUpperCase() },
                      })
                    }
                    className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-xs text-slate-700">
                    {design.foreground.color}
                  </span>
                </div>
              </div>

              {design.foreground.type === 'gradient' ? (
                <div>
                  <label htmlFor="fg-end" className="block text-sm font-medium text-slate-700">
                    Gradient End
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 p-2">
                    <input
                      id="fg-end"
                      type="color"
                      value={design.foreground.gradientEnd ?? '#4F46E5'}
                      onChange={(e) =>
                        onChange({
                          ...design,
                          foreground: {
                            ...design.foreground,
                            gradientEnd: e.target.value.toUpperCase(),
                          },
                        })
                      }
                      className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs text-slate-700">
                      {design.foreground.gradientEnd ?? '#4F46E5'}
                    </span>
                  </div>
                </div>
              ) : null}

              <div>
                <label htmlFor="bg-color" className="block text-sm font-medium text-slate-700">
                  Background
                </label>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 p-2">
                  <input
                    id="bg-color"
                    type="color"
                    disabled={Boolean(design.background.transparent)}
                    value={design.background.color}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        background: {
                          ...design.background,
                          color: e.target.value.toUpperCase(),
                        },
                      })
                    }
                    className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0 disabled:opacity-40"
                  />
                  <span className="font-mono text-xs text-slate-700">
                    {design.background.transparent ? 'Transparent' : design.background.color}
                  </span>
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(design.background.transparent)}
                onChange={(e) =>
                  onChange({
                    ...design,
                    background: { ...design.background, transparent: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Transparent background (PNG / SVG)
            </label>
          </div>
        ) : null}

        {activeTab === 'shapes' ? (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700">Data Module Shape</label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(['square', 'rounded', 'dots', 'diamond'] as ModuleStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => onChange({ ...design, moduleStyle: style })}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
                      design.moduleStyle === style
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Finder Corner Frame
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'square', label: 'Square' },
                    { id: 'rounded', label: 'Rounded' },
                    { id: 'extra-rounded', label: 'Soft Pill' },
                    { id: 'dots', label: 'Circle' },
                  ] as Array<{ id: CornerSquareStyle; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChange({ ...design, cornerSquareStyle: item.id })}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      design.cornerSquareStyle === item.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Finder Inner Center
                </label>
                <div className="mt-2 flex gap-2">
                  {(['square', 'rounded', 'dot'] as CornerDotStyle[]).map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => onChange({ ...design, cornerDotStyle: style })}
                      className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
                        design.cornerDotStyle === style
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="ecc-select" className="block text-sm font-medium text-slate-700">
                  Error Correction Level
                </label>
                <select
                  id="ecc-select"
                  disabled={hasLogo}
                  value={hasLogo ? 'H' : design.errorCorrectionLevel}
                  onChange={(e) =>
                    onChange({
                      ...design,
                      errorCorrectionLevel: e.target.value as ErrorCorrectionLevel,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100"
                >
                  <option value="L">L — 7% recovery (smallest matrix)</option>
                  <option value="M">M — 15% recovery (recommended)</option>
                  <option value="Q">Q — 25% recovery</option>
                  <option value="H">H — 30% recovery (required for logos)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <label htmlFor="margin-range" className="font-medium text-slate-700">
                  Quiet Zone Margin
                </label>
                <span className="font-mono text-xs text-slate-600">{design.margin} modules</span>
              </div>
              <input
                id="margin-range"
                type="range"
                min={2}
                max={8}
                step={1}
                value={design.margin}
                onChange={(e) => onChange({ ...design, margin: Number(e.target.value) })}
                className="mt-2 w-full accent-indigo-600"
              />
            </div>
          </div>
        ) : null}

        {activeTab === 'logo' ? (
          <div className="space-y-4">
            <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-slate-800">Brand Logo Overlay</p>
                <p className="text-xs text-slate-500">
                  PNG, JPG, or WebP up to 2 MB. Center modules automatically clear for scanning.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700">
                  {uploadingLogo ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  {uploadingLogo ? 'Uploading...' : hasLogo ? 'Replace Logo' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingLogo}
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                </label>
                {hasLogo ? (
                  <button
                    type="button"
                    onClick={removeLogo}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                ) : null}
              </div>
            </div>

            {hasLogo && design.logo ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex justify-between text-sm">
                    <label htmlFor="logo-size" className="font-medium text-slate-700">
                      Logo Coverage
                    </label>
                    <span className="font-mono text-xs text-slate-600">
                      {Math.round((design.logo.sizeRatio ?? 0.2) * 100)}%
                    </span>
                  </div>
                  <input
                    id="logo-size"
                    type="range"
                    min={0.12}
                    max={0.24}
                    step={0.02}
                    value={design.logo.sizeRatio ?? 0.2}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        logo: { ...design.logo, sizeRatio: Number(e.target.value) },
                      })
                    }
                    className="mt-2 w-full accent-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Logo Cutout</label>
                  <div className="mt-2 flex gap-2">
                    {(['square', 'rounded', 'circle'] as LogoShape[]).map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...design,
                            logo: { ...design.logo, shape },
                          })
                        }
                        className={`flex-1 rounded-xl border px-3 py-1.5 text-xs font-semibold capitalize ${
                          (design.logo?.shape ?? 'rounded') === shape
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {shape}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'frame' ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Frame Preset</label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(
                  [
                    { id: 'none', label: 'None' },
                    { id: 'simple', label: 'Border' },
                    { id: 'bottom-label', label: 'Bottom CTA' },
                    { id: 'top-label', label: 'Top CTA' },
                    { id: 'badge', label: 'Badge Card' },
                  ] as Array<{ id: FrameStyle; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...design,
                        frame: { ...design.frame, style: item.id },
                      })
                    }
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      design.frame.style === item.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {design.frame.style !== 'none' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {design.frame.style !== 'simple' ? (
                  <div>
                    <label htmlFor="frame-label" className="block text-sm font-medium text-slate-700">
                      Call-to-Action Text
                    </label>
                    <input
                      id="frame-label"
                      type="text"
                      maxLength={32}
                      value={design.frame.label ?? 'SCAN ME'}
                      onChange={(e) =>
                        onChange({
                          ...design,
                          frame: { ...design.frame, label: e.target.value },
                        })
                      }
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                ) : null}

                <div>
                  <label htmlFor="frame-color" className="block text-sm font-medium text-slate-700">
                    Frame Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 p-2">
                    <input
                      id="frame-color"
                      type="color"
                      value={design.frame.color ?? '#0F172A'}
                      onChange={(e) =>
                        onChange({
                          ...design,
                          frame: { ...design.frame, color: e.target.value.toUpperCase() },
                        })
                      }
                      className="h-7 w-9 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs text-slate-700">
                      {design.frame.color ?? '#0F172A'}
                    </span>
                  </div>
                </div>

                {design.frame.style !== 'simple' ? (
                  <div>
                    <label
                      htmlFor="frame-text-color"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Label Text Color
                    </label>
                    <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 p-2">
                      <input
                        id="frame-text-color"
                        type="color"
                        value={design.frame.textColor ?? '#FFFFFF'}
                        onChange={(e) =>
                          onChange({
                            ...design,
                            frame: { ...design.frame, textColor: e.target.value.toUpperCase() },
                          })
                        }
                        className="h-7 w-9 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-xs text-slate-700">
                        {design.frame.textColor ?? '#FFFFFF'}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
