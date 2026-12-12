import type {
  QRDesignConfig,
  QRMode,
  QRStatus,
  QRType,
} from '@qr-platform/shared';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  authProvider: 'LOCAL' | 'GOOGLE' | 'HYBRID';
  role: 'USER' | 'ADMIN';
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface SubscriptionInfo {
  id: string;
  planTier: 'FREE' | 'PRO' | 'BUSINESS';
  status: 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED';
  maxDynamicQrs: number;
  maxMonthlyScans: number;
  currentPeriodStart: string;
  currentPeriodEnd: string;
}

export interface UsageInfo {
  dynamicQrCount: number;
  monthlyScans: number;
}

export interface AuthSessionPayload {
  user: AuthUser;
  subscription: SubscriptionInfo | null;
  usage: UsageInfo;
  accessToken: string;
}

export interface QrDestinationDto {
  id: string;
  version: number;
  destinationUrl: string;
  payloadData: Record<string, unknown> | null;
  isActive?: boolean;
  changeNote: string | null;
  createdAt: string;
}

export interface QrCodeDto {
  id: string;
  userId: string;
  shortCode: string;
  qrMode: QRMode;
  qrType: QRType;
  title: string;
  description: string;
  encodedPayload: string;
  permanentUrl: string | null;
  staticStructuredData: Record<string, unknown> | null;
  status: QRStatus;
  designConfig: QRDesignConfig;
  logoUrl: string | null;
  totalScans: number;
  lastScannedAt: string | null;
  createdAt: string;
  updatedAt: string;
  currentDestination: QrDestinationDto | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface QrListResponse {
  items: QrCodeDto[];
  pagination: PaginationMeta;
}

export interface OverviewAnalyticsDto {
  summary: {
    totalQrCodes: number;
    activeQrCodes: number;
    inactiveQrCodes: number;
    dynamicQrCodes: number;
    staticQrCodes: number;
    totalScans: number;
    scansLast30Days: number;
    approxUniqueVisitorsLast30Days: number;
  };
  dailyTrend: Array<{
    date: string;
    scans: number;
    uniqueScans: number;
  }>;
  recentQrCodes: Array<{
    id: string;
    shortCode: string;
    title: string;
    qrMode: QRMode;
    qrType: QRType;
    status: QRStatus;
    permanentUrl: string | null;
    destinationUrl: string | null;
    totalScans: number;
    lastScannedAt: string | null;
    createdAt: string;
  }>;
}

export interface QrAnalyticsDto {
  qrId: string;
  qrMode: QRMode;
  summary: {
    allTimeTotalScans: number;
    periodScans: number;
    approxUniqueScans: number;
    botScansFiltered: number;
    lastScannedAt: string | null;
    topCountry: string | null;
    topDevice: string | null;
  };
  timeSeries: Array<{
    bucket: string;
    scans: number;
    uniqueScans: number;
  }>;
  devices: Array<{ name: string; count: number; percentage: number }>;
  browsers: Array<{ name: string; count: number; percentage: number }>;
  operatingSystems: Array<{ name: string; count: number; percentage: number }>;
  locations: Array<{
    countryCode: string | null;
    countryName: string;
    city: string;
    count: number;
  }>;
}

export interface QrScanLogDto {
  id: string;
  scannedAt: string;
  destinationUrlSnapshot: string;
  deviceType: string;
  osName: string | null;
  browserName: string | null;
  countryCode: string | null;
  countryName: string;
  city: string;
  refererDomain: string | null;
  isBot: boolean;
}

export interface QrScanLogsResponse {
  items: QrScanLogDto[];
  pagination: PaginationMeta;
}
