import React from 'react';
import {
  Contact,
  FileText,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  Type,
  Wifi,
} from 'lucide-react';
import { QR_TYPE_METADATA, type QRMode, type QRStatus, type QRType } from '@qr-platform/shared';

const TYPE_ICONS: Record<QRType, React.ComponentType<{ className?: string }>> = {
  URL: Globe,
  TEXT: Type,
  PHONE: Phone,
  EMAIL: Mail,
  WHATSAPP: MessageCircle,
  WIFI: Wifi,
  LOCATION: MapPin,
  VCARD: Contact,
  SOCIAL: Share2,
  PDF: FileText,
};

export function QrTypeIcon({
  type,
  className = 'h-4 w-4',
}: {
  type: QRType;
  className?: string;
}) {
  const Icon = TYPE_ICONS[type] ?? Globe;
  return <Icon className={className} />;
}

export function QrTypePill({ type }: { type: QRType }) {
  const meta = QR_TYPE_METADATA[type];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
      <QrTypeIcon type={type} className="h-3.5 w-3.5 text-slate-500" />
      {meta?.label ?? type}
    </span>
  );
}

export function QrModeBadge({ mode }: { mode: QRMode }) {
  if (mode === 'DYNAMIC') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
        <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
        Dynamic
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-300">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
      Static Direct
    </span>
  );
}

export function QrStatusBadge({ status }: { status: QRStatus }) {
  if (status === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
        Active
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
      Inactive
    </span>
  );
}
