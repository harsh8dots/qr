import type {
  QRDesignConfig,
  QRMode,
  QRStatus,
  QRType,
  RoutingRules,
} from '@qr-platform/shared';
import type { ThemePreference } from '@/components/ui/ThemeProvider';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  authProvider: 'LOCAL' | 'GOOGLE' | 'HYBRID';
  role: 'USER' | 'ADMIN';
  preferredTheme?: ThemePreference;
  extraDynamicCredits?: number;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface SubscriptionInfo {
  id: string;
  planId?: string | null;
  planTier: 'FREE' | 'PRO' | 'BUSINESS';
  status: 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED';
  maxDynamicQrs: number | null;
  maxMonthlyScans: number;
  analyticsEnabled?: boolean;
  currentPeriodStart: string;
  currentPeriodEnd: string;
}

export interface PlanFeaturesDto {
  customSlugEnabled: boolean;
  bulkEnabled: boolean;
  advancedQrFeatures: boolean;
  brandPresetsEnabled: boolean;
}

export interface UserEntitlementsDto {
  userId: string;
  role: 'USER' | 'ADMIN';
  isAdmin: boolean;
  isPaidSubscriber: boolean;
  subscriptionExpired: boolean;
  activePlan: {
    id: string | null;
    slug: string;
    name: string;
    priceInrPaise: number;
    currentPeriodStart: string;
    currentPeriodEnd: string;
  } | null;
  freeDynamicQrLimit: number;
  perQrUnlockPricePaise: number;
  extraDynamicCredits: number;
  dynamicQrCount: number;
  staticQrCount: number;
  dynamicQrAllowance: number | null;
  canCreateDynamicQr: boolean;
  canAccessAnalytics: boolean;
  features: PlanFeaturesDto;
}

export interface UsageInfo {
  dynamicQrCount: number;
  monthlyScans: number;
}

export interface AuthSessionPayload {
  user: AuthUser;
  subscription: SubscriptionInfo | null;
  usage: UsageInfo;
  entitlements: UserEntitlementsDto;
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
  customSlug: string | null;
  qrMode: QRMode;
  qrType: QRType;
  title: string;
  description: string;
  encodedPayload: string;
  permanentUrl: string | null;
  staticStructuredData: Record<string, unknown> | null;
  status: QRStatus;
  isUnlockedPaid: boolean;
  unlockedAt: string | null;
  canEdit: boolean;
  hasPassword: boolean;
  activeFrom: string | null;
  expiresAt: string | null;
  maxScans: number | null;
  routingRules: RoutingRules | null;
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
  analyticsLocked?: boolean;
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
    customSlug?: string | null;
    title: string;
    qrMode: QRMode;
    qrType: QRType;
    status: QRStatus;
    isUnlockedPaid?: boolean;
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
  referers: Array<{ name: string; count: number; percentage: number }>;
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

export interface SubscriptionPlanDto {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priceInrPaise: number;
  durationDays: number;
  maxDynamicQrs: number | null;
  analyticsEnabled: boolean;
  featuresJson: PlanFeaturesDto;
  badgeText: string | null;
  isActive: boolean;
  isArchived: boolean;
  sortOrder: number;
}

export interface BillingSettingsDto {
  id: number;
  freeDynamicQrLimit: number;
  perQrUnlockPricePaise: number;
  currency: string;
  updatedAt?: string;
}

export interface PublicPlansResponse {
  plans: SubscriptionPlanDto[];
  settings: {
    freeDynamicQrLimit: number;
    perQrUnlockPricePaise: number;
    currency: string;
  };
  razorpayKeyId: string | null;
  demoMode?: boolean;
  razorpayConfigured?: boolean;
}

export interface PaymentTransactionDto {
  id: string;
  purpose: 'SUBSCRIPTION' | 'QR_UNLOCK' | 'DYNAMIC_CREDIT';
  amountPaise: number;
  currency: string;
  status: 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED';
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
  plan?: { id: string; name: string; slug: string } | null;
  qrCode?: { id: string; title: string; shortCode: string } | null;
  user?: { id: string; email: string; fullName: string } | null;
}

export interface BillingStatusDto {
  entitlements: UserEntitlementsDto;
  razorpayKeyId: string | null;
  transactions: PaymentTransactionDto[];
  unlocks: Array<{
    id: string;
    qrCodeId: string;
    unlockedVia: 'RAZORPAY_PER_QR' | 'ADMIN_GRANT';
    createdAt: string;
    qrCode: { id: string; title: string; shortCode: string };
  }>;
}

export interface BrandPresetDto {
  id: string;
  name: string;
  designConfig: QRDesignConfig;
  createdAt: string;
}

export interface AdminOverviewDto {
  totalUsers: number;
  activePaidSubscribers: number;
  totalQrCodes: number;
  dynamicQrCodes: number;
  staticQrCodes: number;
  totalScans: number;
  totalRevenuePaise: number;
  paidTransactionsCount: number;
  failedTransactionsCount: number;
}

export interface AdminUserDto {
  id: string;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  isActive: boolean;
  extraDynamicCredits: number;
  qrCount: number;
  createdAt: string;
  lastLoginAt: string | null;
  subscription: {
    id: string;
    planId: string | null;
    planName: string;
    status: string;
    isPaidActive: boolean;
    currentPeriodEnd: string;
    analyticsEnabled: boolean;
  } | null;
}

export interface AdminQrDto {
  id: string;
  title: string;
  shortCode: string;
  customSlug: string | null;
  qrMode: QRMode;
  qrType: QRType;
  status: QRStatus;
  isUnlockedPaid: boolean;
  totalScans: number;
  permanentUrl: string;
  destinationUrl: string | null;
  owner: { id: string; email: string; fullName: string };
  createdAt: string;
}
