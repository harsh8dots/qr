'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, hasAccessToken } from '@/lib/api-client';

export type ThemePreference = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (next: ThemePreference, persistToServer?: boolean) => void;
}

const STORAGE_KEY = 'qrforge_theme';
const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyHtmlThemeClass(pref: ThemePreference): 'light' | 'dark' {
  const resolved = pref === 'system' ? resolveSystemTheme() : pref;
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (resolved === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }
  return resolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>('system');
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      let stored: ThemePreference = 'system';
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === 'light' || raw === 'dark' || raw === 'system') {
          stored = raw;
        }
      } catch {
        // ignore storage failure
      }
      setThemeState(stored);
      setResolvedTheme(applyHtmlThemeClass(stored));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (theme === 'system') {
        setResolvedTheme(applyHtmlThemeClass('system'));
      }
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [theme]);

  const setTheme = useCallback((next: ThemePreference, persistToServer = true) => {
    setThemeState(next);
    const resolved = applyHtmlThemeClass(next);
    setResolvedTheme(resolved);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    if (persistToServer && hasAccessToken()) {
      void apiClient.patch('/auth/theme', { preferredTheme: next }).catch(() => {
        // Non-blocking background preference sync
      });
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
