'use client';

import React, { useState } from 'react';
import { FileUp, Loader2, CheckCircle2 } from 'lucide-react';
import type { QRType } from '@qr-platform/shared';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/ToastProvider';

export function getDefaultPayloadForType(type: QRType): Record<string, unknown> {
  switch (type) {
    case 'URL':
      return { url: 'https://' };
    case 'TEXT':
      return { text: '' };
    case 'PHONE':
      return { phone: '' };
    case 'EMAIL':
      return { email: '', subject: '', body: '' };
    case 'WHATSAPP':
      return { phone: '', message: '' };
    case 'WIFI':
      return { ssid: '', password: '', encryption: 'WPA', hidden: false };
    case 'LOCATION':
      return { mode: 'coordinates', latitude: 37.422, longitude: -122.084, url: '', label: '' };
    case 'VCARD':
      return {
        firstName: '',
        lastName: '',
        organization: '',
        jobTitle: '',
        phone: '',
        email: '',
        website: '',
        address: '',
        note: '',
      };
    case 'SOCIAL':
      return { platform: 'instagram', url: 'https://instagram.com/', handle: '' };
    case 'PDF':
      return { url: '', fileName: '', fileSize: undefined, storageKey: '' };
  }
}

interface QrPayloadFieldsProps {
  qrType: QRType;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  fieldErrors?: Record<string, string>;
}

const INPUT_CLASS =
  'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';

export function QrPayloadFields({
  qrType,
  value,
  onChange,
  fieldErrors = {},
}: QrPayloadFieldsProps) {
  const { toast } = useToast();
  const [uploadingPdf, setUploadingPdf] = useState(false);

  const setField = (key: string, val: unknown) => {
    onChange({ ...value, [key]: val });
  };

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPdf(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploaded = await apiClient.upload<{
        url: string;
        storageKey: string;
        fileName: string;
        fileSize: number;
      }>('/uploads/document', formData);

      onChange({
        ...value,
        url: uploaded.url,
        fileName: uploaded.fileName,
        fileSize: uploaded.fileSize,
        storageKey: uploaded.storageKey,
      });
      toast({
        title: 'PDF uploaded',
        description: `${uploaded.fileName} is ready as your QR destination`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'PDF upload failed',
        description:
          err instanceof ApiClientError ? err.message : 'Please select a valid PDF under 10 MB',
        variant: 'error',
      });
    } finally {
      setUploadingPdf(false);
      e.target.value = '';
    }
  }

  const renderError = (key: string) =>
    fieldErrors[key] ? (
      <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors[key]}</p>
    ) : null;

  switch (qrType) {
    case 'URL':
      return (
        <div>
          <label htmlFor="field-url" className="block text-sm font-medium text-slate-700">
            Destination Website URL
          </label>
          <input
            id="field-url"
            type="url"
            required
            value={String(value.url ?? '')}
            onChange={(e) => setField('url', e.target.value)}
            placeholder="https://example.com"
            className={INPUT_CLASS}
          />
          {renderError('url')}
        </div>
      );

    case 'TEXT':
      return (
        <div>
          <label htmlFor="field-text" className="block text-sm font-medium text-slate-700">
            Plain Text Content
          </label>
          <textarea
            id="field-text"
            required
            rows={4}
            maxLength={2000}
            value={String(value.text ?? '')}
            onChange={(e) => setField('text', e.target.value)}
            placeholder="Enter the exact text to encode directly into the QR code..."
            className={INPUT_CLASS}
          />
          <p className="mt-1 text-xs text-slate-500">
            {String(value.text ?? '').length}/2000 characters
          </p>
          {renderError('text')}
        </div>
      );

    case 'PHONE':
      return (
        <div>
          <label htmlFor="field-phone" className="block text-sm font-medium text-slate-700">
            Phone Number (include country code)
          </label>
          <input
            id="field-phone"
            type="tel"
            required
            value={String(value.phone ?? '')}
            onChange={(e) => setField('phone', e.target.value)}
            placeholder="+1 555 234 5678"
            className={INPUT_CLASS}
          />
          {renderError('phone')}
        </div>
      );

    case 'EMAIL':
      return (
        <div className="space-y-4">
          <div>
            <label htmlFor="field-email" className="block text-sm font-medium text-slate-700">
              Recipient Email Address
            </label>
            <input
              id="field-email"
              type="email"
              required
              value={String(value.email ?? '')}
              onChange={(e) => setField('email', e.target.value)}
              placeholder="hello@company.com"
              className={INPUT_CLASS}
            />
            {renderError('email')}
          </div>
          <div>
            <label
              htmlFor="field-email-subject"
              className="block text-sm font-medium text-slate-700"
            >
              Subject (optional)
            </label>
            <input
              id="field-email-subject"
              type="text"
              value={String(value.subject ?? '')}
              onChange={(e) => setField('subject', e.target.value)}
              placeholder="Inquiry from QR Code"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="field-email-body"
              className="block text-sm font-medium text-slate-700"
            >
              Pre-filled Message (optional)
            </label>
            <textarea
              id="field-email-body"
              rows={3}
              value={String(value.body ?? '')}
              onChange={(e) => setField('body', e.target.value)}
              placeholder="Hi team, I scanned your QR code..."
              className={INPUT_CLASS}
            />
          </div>
        </div>
      );

    case 'WHATSAPP':
      return (
        <div className="space-y-4">
          <div>
            <label htmlFor="field-wa-phone" className="block text-sm font-medium text-slate-700">
              WhatsApp Number (with country code)
            </label>
            <input
              id="field-wa-phone"
              type="tel"
              required
              value={String(value.phone ?? '')}
              onChange={(e) => setField('phone', e.target.value)}
              placeholder="+1 555 234 5678"
              className={INPUT_CLASS}
            />
            {renderError('phone')}
          </div>
          <div>
            <label htmlFor="field-wa-msg" className="block text-sm font-medium text-slate-700">
              Pre-filled Chat Message (optional)
            </label>
            <textarea
              id="field-wa-msg"
              rows={3}
              value={String(value.message ?? '')}
              onChange={(e) => setField('message', e.target.value)}
              placeholder="Hello! I would like to learn more."
              className={INPUT_CLASS}
            />
          </div>
        </div>
      );

    case 'WIFI':
      return (
        <div className="space-y-4">
          <div>
            <label htmlFor="field-ssid" className="block text-sm font-medium text-slate-700">
              Network Name (SSID)
            </label>
            <input
              id="field-ssid"
              type="text"
              required
              value={String(value.ssid ?? '')}
              onChange={(e) => setField('ssid', e.target.value)}
              placeholder="Office_Guest_5G"
              className={INPUT_CLASS}
            />
            {renderError('ssid')}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="field-enc" className="block text-sm font-medium text-slate-700">
                Security Type
              </label>
              <select
                id="field-enc"
                value={String(value.encryption ?? 'WPA')}
                onChange={(e) => setField('encryption', e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">No Password (Open)</option>
              </select>
            </div>

            {value.encryption !== 'nopass' ? (
              <div>
                <label htmlFor="field-wifi-pass" className="block text-sm font-medium text-slate-700">
                  Wi-Fi Password
                </label>
                <input
                  id="field-wifi-pass"
                  type="text"
                  required
                  value={String(value.password ?? '')}
                  onChange={(e) => setField('password', e.target.value)}
                  placeholder="Network password"
                  className={INPUT_CLASS}
                />
                {renderError('password')}
              </div>
            ) : null}
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={Boolean(value.hidden)}
              onChange={(e) => setField('hidden', e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Hidden SSID network
          </label>
        </div>
      );

    case 'LOCATION': {
      const mode = value.mode === 'url' ? 'url' : 'coordinates';
      return (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setField('mode', 'coordinates')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'coordinates'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Latitude &amp; Longitude
            </button>
            <button
              type="button"
              onClick={() => setField('mode', 'url')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'url'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Google Maps Link
            </button>
          </div>

          {mode === 'coordinates' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="field-lat" className="block text-sm font-medium text-slate-700">
                  Latitude
                </label>
                <input
                  id="field-lat"
                  type="number"
                  step="any"
                  required
                  value={value.latitude !== undefined ? String(value.latitude) : ''}
                  onChange={(e) =>
                    setField('latitude', e.target.value === '' ? '' : Number(e.target.value))
                  }
                  placeholder="37.4220"
                  className={INPUT_CLASS}
                />
                {renderError('latitude')}
              </div>
              <div>
                <label htmlFor="field-lng" className="block text-sm font-medium text-slate-700">
                  Longitude
                </label>
                <input
                  id="field-lng"
                  type="number"
                  step="any"
                  required
                  value={value.longitude !== undefined ? String(value.longitude) : ''}
                  onChange={(e) =>
                    setField('longitude', e.target.value === '' ? '' : Number(e.target.value))
                  }
                  placeholder="-122.0841"
                  className={INPUT_CLASS}
                />
                {renderError('longitude')}
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="field-map-url" className="block text-sm font-medium text-slate-700">
                Google Maps Place URL
              </label>
              <input
                id="field-map-url"
                type="url"
                required
                value={String(value.url ?? '')}
                onChange={(e) => setField('url', e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className={INPUT_CLASS}
              />
              {renderError('url')}
            </div>
          )}
        </div>
      );
    }

    case 'VCARD':
      return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="field-vc-first" className="block text-sm font-medium text-slate-700">
              First Name *
            </label>
            <input
              id="field-vc-first"
              type="text"
              required
              value={String(value.firstName ?? '')}
              onChange={(e) => setField('firstName', e.target.value)}
              placeholder="Jane"
              className={INPUT_CLASS}
            />
            {renderError('firstName')}
          </div>
          <div>
            <label htmlFor="field-vc-last" className="block text-sm font-medium text-slate-700">
              Last Name
            </label>
            <input
              id="field-vc-last"
              type="text"
              value={String(value.lastName ?? '')}
              onChange={(e) => setField('lastName', e.target.value)}
              placeholder="Doe"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="field-vc-org" className="block text-sm font-medium text-slate-700">
              Company / Organization
            </label>
            <input
              id="field-vc-org"
              type="text"
              value={String(value.organization ?? '')}
              onChange={(e) => setField('organization', e.target.value)}
              placeholder="Acme Corp"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="field-vc-title" className="block text-sm font-medium text-slate-700">
              Job Title
            </label>
            <input
              id="field-vc-title"
              type="text"
              value={String(value.jobTitle ?? '')}
              onChange={(e) => setField('jobTitle', e.target.value)}
              placeholder="Product Lead"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="field-vc-phone" className="block text-sm font-medium text-slate-700">
              Phone Number
            </label>
            <input
              id="field-vc-phone"
              type="tel"
              value={String(value.phone ?? '')}
              onChange={(e) => setField('phone', e.target.value)}
              placeholder="+1 555 234 5678"
              className={INPUT_CLASS}
            />
            {renderError('phone')}
          </div>
          <div>
            <label htmlFor="field-vc-email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="field-vc-email"
              type="email"
              value={String(value.email ?? '')}
              onChange={(e) => setField('email', e.target.value)}
              placeholder="jane@acme.com"
              className={INPUT_CLASS}
            />
            {renderError('email')}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="field-vc-web" className="block text-sm font-medium text-slate-700">
              Website
            </label>
            <input
              id="field-vc-web"
              type="url"
              value={String(value.website ?? '')}
              onChange={(e) => setField('website', e.target.value)}
              placeholder="https://acme.com"
              className={INPUT_CLASS}
            />
            {renderError('website')}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="field-vc-addr" className="block text-sm font-medium text-slate-700">
              Address
            </label>
            <input
              id="field-vc-addr"
              type="text"
              value={String(value.address ?? '')}
              onChange={(e) => setField('address', e.target.value)}
              placeholder="123 Market St, San Francisco, CA"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      );

    case 'SOCIAL':
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="field-soc-plat" className="block text-sm font-medium text-slate-700">
                Social Platform
              </label>
              <select
                id="field-soc-plat"
                value={String(value.platform ?? 'instagram')}
                onChange={(e) => setField('platform', e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="instagram">Instagram</option>
                <option value="linkedin">LinkedIn</option>
                <option value="youtube">YouTube</option>
                <option value="x">X (Twitter)</option>
                <option value="tiktok">TikTok</option>
                <option value="facebook">Facebook</option>
                <option value="github">GitHub</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="field-soc-handle" className="block text-sm font-medium text-slate-700">
                Handle / Label (optional)
              </label>
              <input
                id="field-soc-handle"
                type="text"
                value={String(value.handle ?? '')}
                onChange={(e) => setField('handle', e.target.value)}
                placeholder="@yourbrand"
                className={INPUT_CLASS}
              />
            </div>
          </div>
          <div>
            <label htmlFor="field-soc-url" className="block text-sm font-medium text-slate-700">
              Profile or Page URL
            </label>
            <input
              id="field-soc-url"
              type="url"
              required
              value={String(value.url ?? '')}
              onChange={(e) => setField('url', e.target.value)}
              placeholder="https://instagram.com/yourbrand"
              className={INPUT_CLASS}
            />
            {renderError('url')}
          </div>
        </div>
      );

    case 'PDF':
      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-slate-800">Upload a PDF File</p>
                <p className="text-xs text-slate-500">
                  Max 10 MB • Stored securely and linked dynamically
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs ring-1 ring-slate-200 transition hover:bg-slate-50">
                {uploadingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                ) : (
                  <FileUp className="h-4 w-4 text-indigo-600" />
                )}
                {uploadingPdf ? 'Uploading...' : 'Choose PDF'}
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={uploadingPdf}
                  onChange={handlePdfUpload}
                  className="hidden"
                />
              </label>
            </div>

            {value.fileName ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate font-medium">{String(value.fileName)}</span>
              </div>
            ) : null}
          </div>

          <div>
            <label htmlFor="field-pdf-url" className="block text-sm font-medium text-slate-700">
              Or Paste Document / PDF URL
            </label>
            <input
              id="field-pdf-url"
              type="url"
              required
              value={String(value.url ?? '')}
              onChange={(e) => setField('url', e.target.value)}
              placeholder="https://example.com/brochure.pdf"
              className={INPUT_CLASS}
            />
            {renderError('url')}
          </div>
        </div>
      );
  }
}
