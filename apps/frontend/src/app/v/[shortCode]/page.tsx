'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  Building2,
  Download,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  UserCircle2,
  AlertCircle,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { getPublicApiBase } from '@/lib/api-client';

interface PublicVCardResponse {
  shortCode: string;
  title: string;
  description: string | null;
  contact: {
    firstName: string;
    lastName?: string;
    organization?: string;
    jobTitle?: string;
    phone?: string;
    email?: string;
    website?: string;
    address?: string;
    note?: string;
  };
  updatedAt: string;
}

export default function HostedVCardPage() {
  const params = useParams<{ shortCode: string }>();
  const shortCode = params?.shortCode ?? '';
  const apiBase = getPublicApiBase();

  const [data, setData] = useState<PublicVCardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!shortCode) return;
    let active = true;

    (async () => {
      try {
        const res = await fetch(`${apiBase}/public/qr/${encodeURIComponent(shortCode)}/vcard`, {
          cache: 'no-store',
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message ?? 'Contact card is unavailable');
        }
        if (active) setData(json.data as PublicVCardResponse);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Contact card not found');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [shortCode, apiBase]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            Contact Card Unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {error ?? 'This QR code could not be loaded.'}
          </p>
        </div>
      </div>
    );
  }

  const c = data.contact;
  const fullName = [c.firstName, c.lastName].filter(Boolean).join(' ');
  const vcfHref = `${apiBase}/public/qr/${encodeURIComponent(data.shortCode)}/vcard.vcf`;

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-100 to-slate-50 p-4 dark:from-slate-950 dark:to-slate-900">
      <div className="absolute right-4 top-4">
        <ThemeToggle compact />
      </div>
      <main className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
        <div className="bg-indigo-600 px-6 pb-8 pt-10 text-center text-white">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/15">
            <UserCircle2 className="h-10 w-10 text-white" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">{fullName}</h1>
          {c.jobTitle || c.organization ? (
            <p className="mt-1 text-sm text-indigo-100">
              {[c.jobTitle, c.organization].filter(Boolean).join(' • ')}
            </p>
          ) : null}
        </div>

        <div className="p-6">
          <a
            href={vcfHref}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Download className="h-4 w-4" />
            Save to Contacts (.vcf)
          </a>

          <div className="mt-6 space-y-3">
            {c.phone ? (
              <a
                href={`tel:${c.phone}`}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-sm text-slate-800 transition hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Phone className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span className="truncate font-medium">{c.phone}</span>
              </a>
            ) : null}

            {c.email ? (
              <a
                href={`mailto:${c.email}`}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-sm text-slate-800 transition hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Mail className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span className="truncate font-medium">{c.email}</span>
              </a>
            ) : null}

            {c.website ? (
              <a
                href={c.website}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-sm text-slate-800 transition hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Globe className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span className="truncate font-medium">{c.website}</span>
              </a>
            ) : null}

            {c.organization ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{c.organization}</span>
              </div>
            ) : null}

            {c.address ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{c.address}</span>
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
