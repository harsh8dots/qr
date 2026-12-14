'use client';

import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Frame,
  ImagePlus,
  Loader2,
  Palette,
  Save,
  Shapes,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CornerDotStyle,
  CornerSquareStyle,
  ErrorCorrectionLevel,
  FrameFontFamily,
  FrameFontSize,
  FrameStyle,
  GradientDirection,
  LogoShape,
  ModuleStyle,
  PresetIconId,
  QRDesignConfig,
} from '@qr-platform/shared';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/ToastProvider';
import type { BrandPresetDto } from '@/types/api';

type DesignTab = 'colors' | 'shapes' | 'logo' | 'frame' | 'presets';

const PRESET_THEMES: Array<{
  name: string;
  fg: string;
  gradientEnd?: string;
  bg: string;
  eyeFrame?: string;
}> = [
  { name: 'Classic Slate', fg: '#0F172A', bg: '#FFFFFF' },
  { name: 'Indigo Pulse', fg: '#4338CA', gradientEnd: '#06B6D4', bg: '#FFFFFF', eyeFrame: '#312E81' },
  { name: 'Emerald Brand', fg: '#065F46', gradientEnd: '#10B981', bg: '#FFFFFF', eyeFrame: '#064E3B' },
  { name: 'Crimson Studio', fg: '#9F1239', bg: '#FFF1F2', eyeFrame: '#881337' },
  { name: 'Midnight Gold', fg: '#1E293B', gradientEnd: '#B45309', bg: '#FFFBEB', eyeFrame: '#92400E' },
];

const BUILT_IN_ICONS: Array<{ id: PresetIconId; label: string }> = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'mail', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'map', label: 'Map Pin' },
  { id: 'pdf', label: 'PDF' },
  { id: 'link', label: 'Web Link' },
  { id: 'star', label: 'Star' },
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

  // Saved brand presets
  const [presets, setPresets] = useState<BrandPresetDto[]>([]);
  const [loadingPresets, setLoadingPresets] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);

  useEffect(() => {
    if (activeTab !== 'presets') return;
    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingPresets(true);
      try {
        const list = await apiClient.get<BrandPresetDto[]>('/presets');
        if (active) setPresets(list);
      } catch {
        // ignore
      } finally {
        if (active) setLoadingPresets(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeTab]);

  const hasCustomLogoUrl = Boolean(design.logo?.url);
  const hasPresetIcon = Boolean(design.logo?.presetIcon);
  const hasAnyLogo = hasCustomLogoUrl || hasPresetIcon;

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
          presetIcon: null,
          sizeRatio: design.logo?.sizeRatio ?? 0.2,
          margin: design.logo?.margin ?? 6,
          shape: design.logo?.shape ?? 'rounded',
          bgColor: design.logo?.bgColor ?? '#FFFFFF',
          borderColor: design.logo?.borderColor ?? null,
          borderWidth: design.logo?.borderWidth ?? 0,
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

  function selectBuiltInIcon(iconId: PresetIconId) {
    onLogoStorageKeyChange(null);
    onChange({
      ...design,
      errorCorrectionLevel: 'H',
      logo: {
        url: undefined,
        presetIcon: iconId,
        sizeRatio: design.logo?.sizeRatio ?? 0.22,
        margin: design.logo?.margin ?? 6,
        shape: design.logo?.shape ?? 'circle',
        bgColor: design.logo?.bgColor ?? '#FFFFFF',
        borderColor: design.logo?.borderColor ?? design.foreground.color,
        borderWidth: design.logo?.borderWidth ?? 2,
      },
    });
  }

  function removeLogo() {
    onLogoStorageKeyChange(null);
    onChange({
      ...design,
      logo: null,
    });
  }

  async function handleSavePreset() {
    if (!presetName.trim()) return;
    setSavingPreset(true);
    try {
      const created = await apiClient.post<BrandPresetDto>('/presets', {
        name: presetName.trim(),
        designConfig: { ...design, logo: null },
      });
      setPresets((prev) => [created, ...prev]);
      setPresetName('');
      toast({ title: 'Brand preset saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Failed to save preset',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingPreset(false);
    }
  }

  async function handleDeletePreset(id: string) {
    try {
      await apiClient.delete(`/presets/${id}`);
      setPresets((prev) => prev.filter((p) => p.id !== id));
      toast({ title: 'Preset deleted', variant: 'info' });
    } catch {
      toast({ title: 'Failed to delete preset', variant: 'error' });
    }
  }

  const tabs: Array<{
    id: DesignTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'colors', label: 'Colors & Eyes', icon: Palette },
    { id: 'shapes', label: 'Patterns', icon: Shapes },
    { id: 'logo', label: 'Logo & Icons', icon: ImagePlus },
    { id: 'frame', label: 'Frame & Text', icon: Frame },
    { id: 'presets', label: 'Brand Presets', icon: Bookmark },
  ];

  const boxInput =
    'mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap border-b border-slate-200 px-2 pt-2 dark:border-slate-800">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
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
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Quick Color Themes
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
                          eyeFrameColor: preset.eyeFrame ?? null,
                        },
                        background: {
                          ...design.background,
                          type: 'solid',
                          color: preset.bg,
                          transparent: false,
                        },
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-slate-800"
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-slate-200 dark:border-slate-600"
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

            {/* Foreground Colors */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Foreground Fill
                </label>
                <div className="mt-1.5 flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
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
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {fgType}
                    </button>
                  ))}
                </div>
              </div>

              {design.foreground.type === 'gradient' ? (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Gradient Style
                  </label>
                  <select
                    value={design.foreground.gradientDirection ?? 'linear-45'}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        foreground: {
                          ...design.foreground,
                          gradientDirection: e.target.value as GradientDirection,
                        },
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="linear-45">Diagonal (45°)</option>
                    <option value="linear-90">Vertical (Top → Bottom)</option>
                    <option value="linear-135">Reverse Diagonal (135°)</option>
                    <option value="radial">Radial Glow</option>
                  </select>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {design.foreground.type === 'gradient' ? 'Gradient Start' : 'QR Module Color'}
                </label>
                <div className={boxInput}>
                  <input
                    type="color"
                    value={design.foreground.color}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        foreground: {
                          ...design.foreground,
                          color: e.target.value.toUpperCase(),
                        },
                      })
                    }
                    className="h-7 w-9 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                    {design.foreground.color}
                  </span>
                </div>
              </div>

              {design.foreground.type === 'gradient' ? (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Gradient End
                  </label>
                  <div className={boxInput}>
                    <input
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
                      className="h-7 w-9 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                      {design.foreground.gradientEnd ?? '#4F46E5'}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Independent 3-Color Finder Eye Controls */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/40">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Corner Eye Frame Color
                  </label>
                  {design.foreground.eyeFrameColor ? (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...design,
                          foreground: { ...design.foreground, eyeFrameColor: null },
                        })
                      }
                      className="text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
                <div className={boxInput}>
                  <input
                    type="color"
                    value={design.foreground.eyeFrameColor ?? design.foreground.color}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        foreground: {
                          ...design.foreground,
                          eyeFrameColor: e.target.value.toUpperCase(),
                        },
                      })
                    }
                    className="h-7 w-9 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                    {design.foreground.eyeFrameColor ?? 'Match foreground'}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Corner Inner Eye Dot Color
                  </label>
                  {design.foreground.eyeDotColor ? (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...design,
                          foreground: { ...design.foreground, eyeDotColor: null },
                        })
                      }
                      className="text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
                <div className={boxInput}>
                  <input
                    type="color"
                    value={design.foreground.eyeDotColor ?? design.foreground.color}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        foreground: {
                          ...design.foreground,
                          eyeDotColor: e.target.value.toUpperCase(),
                        },
                      })
                    }
                    className="h-7 w-9 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                    {design.foreground.eyeDotColor ?? 'Match foreground'}
                  </span>
                </div>
              </div>
            </div>

            {/* Background Colors */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Background Fill
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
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
                  Transparent background
                </label>
              </div>

              {!design.background.transparent ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <div className="flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
                      {(['solid', 'gradient'] as const).map((bgType) => (
                        <button
                          key={bgType}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...design,
                              background: { ...design.background, type: bgType },
                            })
                          }
                          className={`flex-1 rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
                            (design.background.type ?? 'solid') === bgType
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {bgType}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
                    <input
                      type="color"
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
                      className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                      {design.background.color}
                    </span>
                  </div>

                  {(design.background.type ?? 'solid') === 'gradient' ? (
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
                      <input
                        type="color"
                        value={design.background.gradientEnd ?? '#EEF2FF'}
                        onChange={(e) =>
                          onChange({
                            ...design,
                            background: {
                              ...design.background,
                              gradientEnd: e.target.value.toUpperCase(),
                            },
                          })
                        }
                        className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                        {design.background.gradientEnd ?? '#EEF2FF'}
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {activeTab === 'shapes' ? (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Data Module Pattern
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'square', label: 'Square' },
                    { id: 'rounded', label: 'Rounded' },
                    { id: 'dots', label: 'Dots' },
                    { id: 'diamond', label: 'Diamond' },
                    { id: 'classy', label: 'Classy' },
                    { id: 'classy-rounded', label: 'Classy Soft' },
                    { id: 'star', label: 'Star' },
                  ] as Array<{ id: ModuleStyle; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChange({ ...design, moduleStyle: item.id })}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      design.moduleStyle === item.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Corner Eye Frame
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'square', label: 'Square' },
                      { id: 'rounded', label: 'Rounded' },
                      { id: 'extra-rounded', label: 'Soft Pill' },
                      { id: 'dots', label: 'Circular' },
                      { id: 'leaf', label: 'Leaf' },
                    ] as Array<{ id: CornerSquareStyle; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChange({ ...design, cornerSquareStyle: item.id })}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        design.cornerSquareStyle === item.id
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Corner Eye Center Dot
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'square', label: 'Square' },
                      { id: 'dot', label: 'Circle Dot' },
                      { id: 'rounded', label: 'Rounded' },
                      { id: 'diamond', label: 'Diamond' },
                    ] as Array<{ id: CornerDotStyle; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChange({ ...design, cornerDotStyle: item.id })}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        design.cornerDotStyle === item.id
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Error Correction Level
                </label>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {(['L', 'M', 'Q', 'H'] as ErrorCorrectionLevel[]).map((ecc) => (
                    <button
                      key={ecc}
                      type="button"
                      onClick={() => onChange({ ...design, errorCorrectionLevel: ecc })}
                      className={`rounded-xl border py-2 text-xs font-bold transition ${
                        design.errorCorrectionLevel === ecc
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {ecc}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Quiet Margin ({design.margin} modules)
                </label>
                <input
                  type="range"
                  min={2}
                  max={8}
                  value={design.margin}
                  onChange={(e) => onChange({ ...design, margin: Number(e.target.value) })}
                  className="mt-3 w-full accent-indigo-600"
                />
              </div>
            </div>
          </div>
        ) : null}

        {activeTab === 'logo' ? (
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Built-In Vector Center Icons
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {BUILT_IN_ICONS.map((ic) => {
                  const selected = design.logo?.presetIcon === ic.id;
                  return (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => selectBuiltInIcon(ic.id)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {ic.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-800/40">
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">
                  Or Upload Custom Center Logo
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  PNG, JPG, or WebP up to 2 MB. ECC upgrades to High (H) automatically.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700">
                  {uploadingLogo ? (
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  ) : (
                    <ImagePlus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                  {uploadingLogo ? 'Uploading...' : hasCustomLogoUrl ? 'Replace Logo' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingLogo}
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                </label>

                {hasAnyLogo ? (
                  <button
                    type="button"
                    onClick={removeLogo}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                ) : null}
              </div>
            </div>

            {hasAnyLogo ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Logo Size ({Math.round((design.logo?.sizeRatio ?? 0.2) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={14}
                    max={28}
                    value={Math.round((design.logo?.sizeRatio ?? 0.2) * 100)}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        logo: { ...design.logo, sizeRatio: Number(e.target.value) / 100 },
                      })
                    }
                    className="mt-3 w-full accent-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Container Shape
                  </label>
                  <div className="mt-1.5 flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
                    {(['square', 'rounded', 'circle'] as LogoShape[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() =>
                          onChange({ ...design, logo: { ...design.logo, shape: s } })
                        }
                        className={`flex-1 rounded-lg py-1 text-xs font-semibold capitalize ${
                          (design.logo?.shape ?? 'rounded') === s
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Badge Background
                  </label>
                  <div className={boxInput}>
                    <input
                      type="color"
                      value={design.logo?.bgColor ?? '#FFFFFF'}
                      onChange={(e) =>
                        onChange({
                          ...design,
                          logo: { ...design.logo, bgColor: e.target.value.toUpperCase() },
                        })
                      }
                      className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                      {design.logo?.bgColor ?? '#FFFFFF'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Border Color
                  </label>
                  <div className={boxInput}>
                    <input
                      type="color"
                      value={design.logo?.borderColor ?? '#CBD5E1'}
                      onChange={(e) =>
                        onChange({
                          ...design,
                          logo: {
                            ...design.logo,
                            borderColor: e.target.value.toUpperCase(),
                            borderWidth: Math.max(design.logo?.borderWidth ?? 2, 1),
                          },
                        })
                      }
                      className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                      {design.logo?.borderColor ?? 'None'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Border Width ({design.logo?.borderWidth ?? 0}px)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    value={design.logo?.borderWidth ?? 0}
                    onChange={(e) =>
                      onChange({
                        ...design,
                        logo: { ...design.logo, borderWidth: Number(e.target.value) },
                      })
                    }
                    className="mt-3 w-full accent-indigo-600"
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'frame' ? (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Frame Style
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'none', label: 'No Frame' },
                    { id: 'simple', label: 'Clean Border' },
                    { id: 'bottom-label', label: 'Bottom Label' },
                    { id: 'top-label', label: 'Top Label' },
                    { id: 'badge', label: 'Pill Badge' },
                    { id: 'ribbon', label: 'Ribbon Banner' },
                    { id: 'card-caption', label: 'Card Caption' },
                  ] as Array<{ id: FrameStyle; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onChange({ ...design, frame: { ...design.frame, style: item.id } })
                    }
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      design.frame.style === item.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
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
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Call-to-Action Text
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={design.frame.label ?? 'SCAN ME'}
                      onChange={(e) =>
                        onChange({
                          ...design,
                          frame: { ...design.frame, label: e.target.value },
                        })
                      }
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Frame Color
                  </label>
                  <div className={boxInput}>
                    <input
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
                    <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                      {design.frame.color ?? '#0F172A'}
                    </span>
                  </div>
                </div>

                {design.frame.style !== 'simple' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Label Text Color
                      </label>
                      <div className={boxInput}>
                        <input
                          type="color"
                          value={design.frame.textColor ?? '#FFFFFF'}
                          onChange={(e) =>
                            onChange({
                              ...design,
                              frame: {
                                ...design.frame,
                                textColor: e.target.value.toUpperCase(),
                              },
                            })
                          }
                          className="h-7 w-9 cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                          {design.frame.textColor ?? '#FFFFFF'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Font Family
                      </label>
                      <select
                        value={design.frame.fontFamily ?? 'sans'}
                        onChange={(e) =>
                          onChange({
                            ...design,
                            frame: {
                              ...design.frame,
                              fontFamily: e.target.value as FrameFontFamily,
                            },
                          })
                        }
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        <option value="sans">Modern Sans</option>
                        <option value="serif">Editorial Serif</option>
                        <option value="mono">Technical Mono</option>
                        <option value="rounded">Friendly Rounded</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Text Size
                      </label>
                      <div className="mt-1.5 flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
                        {(['sm', 'md', 'lg'] as FrameFontSize[]).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() =>
                              onChange({
                                ...design,
                                frame: { ...design.frame, fontSize: sz },
                              })
                            }
                            className={`flex-1 rounded-lg py-1 text-xs font-semibold uppercase ${
                              (design.frame.fontSize ?? 'md') === sz
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'presets' ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                maxLength={60}
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Save current styling as a brand preset..."
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                disabled={savingPreset || !presetName.trim()}
                onClick={handleSavePreset}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingPreset ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save Preset
              </button>
            </div>

            {loadingPresets ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              </div>
            ) : presets.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No saved brand presets yet. Customize colors, eyes, and frames, then save one for
                one-click reuse.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {presets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onChange({ ...p.designConfig, logo: design.logo ?? null });
                        toast({ title: `Applied "${p.name}"`, variant: 'success' });
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                        style={{ backgroundColor: p.designConfig.foreground?.color ?? '#0F172A' }}
                      />
                      <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {p.name}
                      </span>
                      <Sparkles className="h-3 w-3 shrink-0 text-indigo-500" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(p.id)}
                      aria-label={`Delete preset ${p.name}`}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
