import React from 'react';
import {
  Contact,
  FileText,
  Globe,
  LayoutList,
  Lock,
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
  MULTILINK: LayoutList,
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
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <QrTypeIcon type={type} className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
      {meta?.label ?? type}
    </span>
  );
}

export function QrModeBadge({
  mode,
  isUnlockedPaid,
}: {
  mode: QRMode;
  isUnlockedPaid?: boolean;
}) {
  if (mode === 'DYNAMIC') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-500/30">
        <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
        {isUnlockedPaid ? 'Dynamic (Unlocked)' : 'Dynamic'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
      <Lock className="h-3 w-3 text-slate-500 dark:text-slate-400" />
      Static
    </span>
  );
}

export function QrStatusBadge({ status }: { status: QRStatus }) {
  if (status === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30">
        Active
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30">
      Inactive
    </span>
  );
}
