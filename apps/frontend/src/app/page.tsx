'use client';

import React from 'react';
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

export default function HomePage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <QrCode className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">QRForge</span>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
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
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
              <Sparkles className="h-3.5 w-3.5" />
              Permanent Redirect URLs + Real-Time Scan Analytics
            </span>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Print once. Update your QR destination anytime.
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-600">
              Generate custom, high-contrast QR codes backed by permanent short links. Change the
              destination from Google to YouTube—or swap a PDF brochure—without reprinting a single
              flyer or packaging label.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link
                href={user ? '/dashboard/create' : '/register'}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                Create Dynamic QR Code
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={user ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
              >
                View Dashboard
              </Link>
            </div>
          </div>

          <div className="mt-20 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: RefreshCw,
                title: 'Unchanging QR Image',
                desc: 'Every dynamic QR encodes an immutable redirect URL (/r/:code). Edit destinations anytime with full version history.',
              },
              {
                icon: Layers,
                title: '10 Supported QR Types',
                desc: 'Website URLs, WhatsApp, vCard, Google Maps, PDFs, Social, Phone, Email—plus honest offline Static Wi-Fi & Text.',
              },
              {
                icon: BarChart3,
                title: 'Granular Scan Analytics',
                desc: 'Track daily, weekly, and monthly scans, approximate unique visitors, devices, browsers, and country/city insights.',
              },
              {
                icon: ShieldCheck,
                title: 'Studio Design & Exports',
                desc: 'Customize gradients, eyes, frames, and brand logos with contrast checks. Download high-res PNG, SVG, and PDF.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-base font-bold text-slate-900">{item.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-16 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Dynamic Redirect vs. Static Direct-Payload
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  We clearly separate QR types by what mobile OS cameras support natively—never
                  claiming offline formats can be changed remotely after printing.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                    Dynamic Redirects
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                    {['Website URLs & Social Links', 'WhatsApp & Google Maps', 'PDF Documents & Hosted vCard', 'Phone & Email Redirects'].map(
                      (line) => (
                        <li key={line} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                          {line}
                        </li>
                      )
                    )}
                  </ul>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Static Direct-Payload
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                    {['Wi-Fi Auto-Join (WIFI:)', 'Offline Plain Text', 'Optional Offline tel: / mailto: / vCard', 'Works with zero internet'].map(
                      (line) => (
                        <li key={line} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          {line}
                        </li>
                      )
                    )}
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
