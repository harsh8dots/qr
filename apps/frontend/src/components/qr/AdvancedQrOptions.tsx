'use client';

import React, { useState } from 'react';
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Link2,
  Smartphone,
} from 'lucide-react';
import type { RoutingRules } from '@qr-platform/shared';

export interface AdvancedQrControlsState {
  customSlug: string;
  password: string;
  clearPassword?: boolean;
  activeFrom: string;
  expiresAt: string;
  maxScans: string;
  androidUrl: string;
  iosUrl: string;
  desktopUrl: string;
}

export function createEmptyAdvancedState(): AdvancedQrControlsState {
  return {
    customSlug: '',
    password: '',
    clearPassword: false,
    activeFrom: '',
    expiresAt: '',
    maxScans: '',
    androidUrl: '',
    iosUrl: '',
    desktopUrl: '',
  };
}

export function toRoutingRules(state: AdvancedQrControlsState): RoutingRules | null {
  const androidUrl = state.androidUrl.trim();
  const iosUrl = state.iosUrl.trim();
  const desktopUrl = state.desktopUrl.trim();
  if (!androidUrl && !iosUrl && !desktopUrl) return null;
  return {
    ...(androidUrl ? { androidUrl } : {}),
    ...(iosUrl ? { iosUrl } : {}),
    ...(desktopUrl ? { desktopUrl } : {}),
  };
}

interface AdvancedQrOptionsProps {
  value: AdvancedQrControlsState;
  onChange: (next: AdvancedQrControlsState) => void;
  canUseCustomSlug: boolean;
  hasExistingPassword?: boolean;
  isEditMode?: boolean;
}

const INPUT_CLASS =
  'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-400';

export function AdvancedQrOptions({
  value,
  onChange,
  canUseCustomSlug,
  hasExistingPassword = false,
  isEditMode = false,
}: AdvancedQrOptionsProps) {
  const [open, setOpen] = useState(
    Boolean(
      value.customSlug ||
        value.password ||
        value.activeFrom ||
        value.expiresAt ||
        value.maxScans ||
        value.androidUrl ||
        value.iosUrl ||
        value.desktopUrl ||
        hasExistingPassword
    )
  );

  const set = (patch: Partial<AdvancedQrControlsState>) => onChange({ ...value, ...patch });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-5 py-4 text-left"
      >
        <div>
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            Advanced Controls (Password, Expiry, Scan Limit, Custom URL &amp; OS Routing)
          </span>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Optional access restrictions, scheduling, and Android/iOS smart redirects
          </p>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {open ? (
        <div className="space-y-5 border-t border-slate-200 px-5 py-5 dark:border-slate-800">
          {/* Custom Slug */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Link2 className="h-3.5 w-3.5 text-indigo-500" />
              Custom Short URL Slug
              {!canUseCustomSlug ? (
                <span className="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  Pro Plan
                </span>
              ) : null}
            </label>
            <input
              type="text"
              disabled={!canUseCustomSlug}
              value={value.customSlug}
              onChange={(e) => set({ customSlug: e.target.value.toLowerCase() })}
              placeholder={
                canUseCustomSlug
                  ? 'e.g. summer-sale-2026 (lowercase, numbers, hyphens)'
                  : 'Upgrade to Pro to set custom short URLs'
              }
              className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:opacity-60`}
            />
          </div>

          {/* Password & Max Scans */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <KeyRound className="h-3.5 w-3.5 text-indigo-500" />
                Password Protection
              </label>
              <input
                type="password"
                value={value.password}
                onChange={(e) => set({ password: e.target.value, clearPassword: false })}
                placeholder={
                  isEditMode && hasExistingPassword
                    ? 'Leave blank to keep existing password'
                    : 'Optional (min 4 chars)'
                }
                className={INPUT_CLASS}
              />
              {isEditMode && hasExistingPassword ? (
                <label className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={Boolean(value.clearPassword)}
                    onChange={(e) =>
                      set({
                        clearPassword: e.target.checked,
                        password: e.target.checked ? '' : value.password,
                      })
                    }
                  />
                  Remove existing password protection
                </label>
              ) : null}
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Maximum Scan Limit
              </label>
              <input
                type="number"
                min={1}
                value={value.maxScans}
                onChange={(e) => set({ maxScans: e.target.value })}
                placeholder="Unlimited if empty"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Active From & Expires At */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <CalendarClock className="h-3.5 w-3.5 text-indigo-500" />
                Activation Date (Optional)
              </label>
              <input
                type="datetime-local"
                value={value.activeFrom}
                onChange={(e) => set({ activeFrom: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <CalendarClock className="h-3.5 w-3.5 text-amber-500" />
                Expiry Date (Optional)
              </label>
              <input
                type="datetime-local"
                value={value.expiresAt}
                onChange={(e) => set({ expiresAt: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Device / OS Routing */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Smartphone className="h-3.5 w-3.5 text-indigo-500" />
              Android / iOS Device Redirect Overrides
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Android Destination URL
                </label>
                <input
                  type="url"
                  value={value.androidUrl}
                  onChange={(e) => set({ androidUrl: e.target.value })}
                  placeholder="https://play.google.com/..."
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  iOS Destination URL
                </label>
                <input
                  type="url"
                  value={value.iosUrl}
                  onChange={(e) => set({ iosUrl: e.target.value })}
                  placeholder="https://apps.apple.com/..."
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Desktop URL (Optional)
                </label>
                <input
                  type="url"
                  value={value.desktopUrl}
                  onChange={(e) => set({ desktopUrl: e.target.value })}
                  placeholder="https://yoursite.com/app"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
