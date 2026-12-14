'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Layers,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/components/ui/AuthProvider';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { apiClient } from '@/lib/api-client';
import { formatInrFromPaise } from '@/lib/razorpay';
import type { PublicPlansResponse } from '@/types/api';

export default function HomePage() {
  const { user } = useAuth();
  const [plansData, setPlansData] = useState<PublicPlansResponse | null>(null);

  useEffect(() => {
    apiClient
      .get<PublicPlansResponse>('/plans', true)
      .then((res) => setPlansData(res))
      .catch(() => undefined);
  }, []);

  const paidPlans = (plansData?.plans ?? []).filter((p) => p.priceInrPaise > 0);
  const perQrPaise = plansData?.settings.perQrUnlockPricePaise ?? 900;
  const freeLimit = plansData?.settings.freeDynamicQrLimit ?? 10;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <QrCode className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              QRForge
            </span>
          </Link>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <ThemeToggle compact />
            {user ? (
              <Link
                href={user.role === 'ADMIN' ? '/admin' : '/dashboard'}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                {user.role === 'ADMIN' ? 'Open Admin' : 'Open Dashboard'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-6 lg:px-8 lg:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-500/30">
              <Sparkles className="h-3.5 w-3.5" />
              Unlimited Static QRs · {freeLimit} Free Dynamic QRs · Real-Time Analytics
            </span>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white">
              Print once. Update your QR destination anytime.
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-600 dark:text-slate-400">
              Every QR uses an immutable short redirect link internally—so you can switch links,
              unlock Static QRs for {formatInrFromPaise(perQrPaise)}, route Android vs iOS, and
              never reprint your packaging or flyers.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link
                href={user ? '/dashboard/create' : '/register'}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                Create QR Code Free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={user ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                View Dashboard
              </Link>
            </div>
          </div>

          <div className="mt-20 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: RefreshCw,
                title: 'Same QR Image Forever',
                desc: 'Every QR points to /r/:code internally. Edit destinations immediately or unlock any Static QR without changing the printed code.',
              },
              {
                icon: Layers,
                title: '11 QR Types & Smart Routing',
                desc: 'URL, Text, Phone, Email, WhatsApp, Wi-Fi, Maps, vCard, Social, PDF & Multi-Link pages—with OS routing & password protection.',
              },
              {
                icon: BarChart3,
                title: 'Pro Scan Analytics',
                desc: 'Track daily, weekly, and monthly scans, unique visitors, devices, OS, browsers, referrers, and country/city breakdowns.',
              },
              {
                icon: ShieldCheck,
                title: 'Studio Design & Bulk ZIP',
                desc: '3-color eyes, gradients, icon presets, brand presets, contrast validation, PNG (up to 4K), SVG, WebP & Print PDF.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Dynamic Pricing Preview */}
          {paidPlans.length > 0 ? (
            <div className="mt-20">
              <div className="text-center">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Simple, Transparent Pricing
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Start free with unlimited Static QRs + {freeLimit} Dynamic QRs, or unlock single
                  QRs for {formatInrFromPaise(perQrPaise)}.
                </p>
              </div>
              <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
                {paidPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                          {plan.name}
                        </h3>
                        {plan.badgeText ? (
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                            {plan.badgeText}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white">
                        {formatInrFromPaise(plan.priceInrPaise)}
                        <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          / {plan.durationDays}d
                        </span>
                      </p>
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                        {plan.description}
                      </p>
                    </div>
                    <Link
                      href={user ? '/dashboard/billing' : '/register'}
                      className="mt-6 block rounded-xl bg-slate-900 px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      Get {plan.name}
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-16 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Static vs. Dynamic Modes — Both Backed by Permanent Redirect URLs
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Create unlimited Static QRs free, and unlock destination editing on any QR for{' '}
                  {formatInrFromPaise(perQrPaise)} or upgrade to a Pro subscription—keeping the
                  exact same QR image unchanged.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/30">
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Dynamic Mode
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {[
                      `${freeLimit} Free Dynamic QRs + unlimited on Pro`,
                      'Edit target URL or content anytime',
                      'Password lock, expiry & scan limits',
                      'Android vs iOS OS routing rules',
                    ].map((line) => (
                      <li key={line} className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Static Mode
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    {[
                      'Unlimited free generation',
                      'Works across all 11 QR formats',
                      `Unlock editing anytime (${formatInrFromPaise(perQrPaise)})`,
                      'Scan events tracked safely',
                    ].map((line) => (
                      <li key={line} className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
