export type QRMode = 'DYNAMIC' | 'STATIC';

export type QRType =
  | 'URL'
  | 'TEXT'
  | 'PHONE'
  | 'EMAIL'
  | 'WHATSAPP'
  | 'WIFI'
  | 'LOCATION'
  | 'VCARD'
  | 'SOCIAL'
  | 'PDF';

export type QRStatus = 'ACTIVE' | 'INACTIVE';

export type UserRole = 'USER' | 'ADMIN';
export type AuthProvider = 'LOCAL' | 'GOOGLE' | 'HYBRID';
export type PlanTier = 'FREE' | 'PRO' | 'BUSINESS';
export type SubscriptionStatus = 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED';

export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
export type ModuleStyle = 'square' | 'rounded' | 'dots' | 'diamond';
export type CornerSquareStyle = 'square' | 'rounded' | 'extra-rounded' | 'dots';
export type CornerDotStyle = 'square' | 'dot' | 'rounded';
export type FrameStyle = 'none' | 'simple' | 'bottom-label' | 'top-label' | 'badge';
export type LogoShape = 'square' | 'rounded' | 'circle';
export type GradientDirection = 'linear-45' | 'linear-90' | 'radial';

export interface QRDesignConfig {
  errorCorrectionLevel: ErrorCorrectionLevel;
  size: number;
  margin: number;
  foreground: {
    type: 'solid' | 'gradient';
    color: string;
    gradientEnd?: string | null;
    gradientDirection?: GradientDirection;
  };
  background: {
    color: string;
    transparent?: boolean;
  };
  moduleStyle: ModuleStyle;
  cornerSquareStyle: CornerSquareStyle;
  cornerDotStyle: CornerDotStyle;
  frame: {
    style: FrameStyle;
    label?: string;
    color?: string;
    textColor?: string;
  };
  logo?: {
    url?: string;
    sizeRatio?: number;
    margin?: number;
    shape?: LogoShape;
  } | null;
}

export const DEFAULT_QR_DESIGN_CONFIG: QRDesignConfig = {
  errorCorrectionLevel: 'M',
  size: 512,
  margin: 4,
  foreground: {
    type: 'solid',
    color: '#0F172A',
    gradientEnd: '#4F46E5',
    gradientDirection: 'linear-45',
  },
  background: {
    color: '#FFFFFF',
    transparent: false,
  },
  moduleStyle: 'square',
  cornerSquareStyle: 'square',
  cornerDotStyle: 'square',
  frame: {
    style: 'none',
    label: 'SCAN ME',
    color: '#0F172A',
    textColor: '#FFFFFF',
  },
  logo: null,
};

export interface UrlPayloadData {
  url: string;
}

export interface TextPayloadData {
  text: string;
}

export interface PhonePayloadData {
  phone: string;
}

export interface EmailPayloadData {
  email: string;
  subject?: string;
  body?: string;
}

export interface WhatsappPayloadData {
  phone: string;
  message?: string;
}

export interface WifiPayloadData {
  ssid: string;
  password?: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
}

export interface LocationPayloadData {
  mode: 'coordinates' | 'url';
  latitude?: number;
  longitude?: number;
  url?: string;
  label?: string;
}

export interface VCardPayloadData {
  firstName: string;
  lastName?: string;
  organization?: string;
  jobTitle?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  note?: string;
}

export type SocialPlatform =
  | 'instagram'
  | 'linkedin'
  | 'x'
  | 'youtube'
  | 'tiktok'
  | 'facebook'
  | 'github'
  | 'other';

export interface SocialPayloadData {
  platform: SocialPlatform;
  url: string;
  handle?: string;
}

export interface PdfPayloadData {
  url: string;
  fileName?: string;
  fileSize?: number;
  storageKey?: string;
}

export type QRPayloadData =
  | UrlPayloadData
  | TextPayloadData
  | PhonePayloadData
  | EmailPayloadData
  | WhatsappPayloadData
  | WifiPayloadData
  | LocationPayloadData
  | VCardPayloadData
  | SocialPayloadData
  | PdfPayloadData;

export interface QRTypeMetadata {
  type: QRType;
  label: string;
  shortDesc: string;
  defaultMode: QRMode;
  allowedModes: QRMode[];
  capabilityNote: string;
}

export const QR_TYPE_METADATA: Record<QRType, QRTypeMetadata> = {
  URL: {
    type: 'URL',
    label: 'Website URL',
    shortDesc: 'Redirect visitors to any web link',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC'],
    capabilityNote:
      'Dynamic redirect: destination URL can be updated anytime without changing the QR image.',
  },
  TEXT: {
    type: 'TEXT',
    label: 'Custom Text',
    shortDesc: 'Plain text displayed offline',
    defaultMode: 'STATIC',
    allowedModes: ['STATIC'],
    capabilityNote:
      'Direct payload (Static): text is encoded directly inside the QR matrix for offline scanning and cannot be edited after printing.',
  },
  PHONE: {
    type: 'PHONE',
    label: 'Phone Number',
    shortDesc: 'Tap to call a phone number',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Supports Dynamic redirect (editable number + scan tracking) or Static direct tel: payload (offline dialer, immutable).',
  },
  EMAIL: {
    type: 'EMAIL',
    label: 'Email',
    shortDesc: 'Pre-filled email compose link',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Supports Dynamic redirect (editable recipient/subject + scan tracking) or Static direct mailto: payload (offline, immutable).',
  },
  WHATSAPP: {
    type: 'WHATSAPP',
    label: 'WhatsApp',
    shortDesc: 'Start a WhatsApp chat with message',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC'],
    capabilityNote:
      'Dynamic redirect via official wa.me link; phone number and pre-filled message remain editable after printing.',
  },
  WIFI: {
    type: 'WIFI',
    label: 'Wi-Fi',
    shortDesc: 'Auto-join a wireless network',
    defaultMode: 'STATIC',
    allowedModes: ['STATIC'],
    capabilityNote:
      'Direct payload (Static): iOS/Android cameras require WIFI: credentials encoded directly in the matrix; credentials cannot be updated via redirect.',
  },
  LOCATION: {
    type: 'LOCATION',
    label: 'Google Maps Location',
    shortDesc: 'Open coordinates or place pin',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC'],
    capabilityNote:
      'Dynamic redirect to Google Maps; coordinates or place links can be updated anytime.',
  },
  VCARD: {
    type: 'VCARD',
    label: 'vCard Contact',
    shortDesc: 'Digital business card & .vcf save',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Dynamic mode opens a hosted contact card with 1-tap .vcf download (editable anytime). Static mode encodes raw VCARD offline (immutable).',
  },
  SOCIAL: {
    type: 'SOCIAL',
    label: 'Social Media Links',
    shortDesc: 'Link to social profiles or channels',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC'],
    capabilityNote:
      'Dynamic redirect to your social profile; switch channels or handles without reprinting.',
  },
  PDF: {
    type: 'PDF',
    label: 'PDF & Document Links',
    shortDesc: 'Share hosted PDFs or documents',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC'],
    capabilityNote:
      'Dynamic redirect to uploaded PDF or document URL; replace the file anytime while keeping the printed QR unchanged.',
  },
};
