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
  | 'PDF'
  | 'MULTILINK';

export type QRStatus = 'ACTIVE' | 'INACTIVE';

export type UserRole = 'USER' | 'ADMIN';
export type AuthProvider = 'LOCAL' | 'GOOGLE' | 'HYBRID';
export type PlanTier = 'FREE' | 'PRO' | 'BUSINESS';
export type SubscriptionStatus = 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED';

export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
export type ModuleStyle =
  | 'square'
  | 'rounded'
  | 'dots'
  | 'diamond'
  | 'classy'
  | 'classy-rounded'
  | 'star';
export type CornerSquareStyle = 'square' | 'rounded' | 'extra-rounded' | 'dots' | 'leaf';
export type CornerDotStyle = 'square' | 'dot' | 'rounded' | 'diamond';
export type FrameStyle =
  | 'none'
  | 'simple'
  | 'bottom-label'
  | 'top-label'
  | 'badge'
  | 'ribbon'
  | 'card-caption';
export type FrameFontFamily = 'sans' | 'serif' | 'mono' | 'rounded';
export type FrameFontSize = 'sm' | 'md' | 'lg';
export type LogoShape = 'square' | 'rounded' | 'circle';
export type GradientDirection = 'linear-45' | 'linear-90' | 'linear-135' | 'radial';

export type PresetIconId =
  | 'whatsapp'
  | 'instagram'
  | 'youtube'
  | 'wifi'
  | 'mail'
  | 'phone'
  | 'map'
  | 'pdf'
  | 'link'
  | 'star';

export interface QRDesignConfig {
  errorCorrectionLevel: ErrorCorrectionLevel;
  size: number;
  margin: number;
  foreground: {
    type: 'solid' | 'gradient';
    color: string;
    gradientEnd?: string | null;
    gradientDirection?: GradientDirection;
    eyeFrameColor?: string | null;
    eyeDotColor?: string | null;
  };
  background: {
    type?: 'solid' | 'gradient';
    color: string;
    gradientEnd?: string | null;
    gradientDirection?: GradientDirection;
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
    fontFamily?: FrameFontFamily;
    fontSize?: FrameFontSize;
  };
  logo?: {
    url?: string;
    presetIcon?: PresetIconId | null;
    sizeRatio?: number;
    margin?: number;
    shape?: LogoShape;
    bgColor?: string | null;
    borderColor?: string | null;
    borderWidth?: number;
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
    eyeFrameColor: null,
    eyeDotColor: null,
  },
  background: {
    type: 'solid',
    color: '#FFFFFF',
    gradientEnd: '#EEF2FF',
    gradientDirection: 'linear-45',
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
    fontFamily: 'sans',
    fontSize: 'md',
  },
  logo: null,
};

export interface RoutingRules {
  iosUrl?: string;
  androidUrl?: string;
  desktopUrl?: string;
}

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

export interface MultilinkItem {
  label: string;
  url: string;
  platform?: string;
}

export interface MultilinkPayloadData {
  title: string;
  subtitle?: string;
  themeColor?: string;
  links: MultilinkItem[];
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
  | PdfPayloadData
  | MultilinkPayloadData;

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
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Uses permanent /r/:code redirect internally. Static is free & unlimited (locked from edits until ₹9 unlock or subscription); Dynamic is editable anytime.',
  },
  TEXT: {
    type: 'TEXT',
    label: 'Custom Text',
    shortDesc: 'Hosted text message or note',
    defaultMode: 'STATIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Uses permanent /r/:code redirect to a hosted text viewer so unlocking Static → Dynamic updates text without reprinting.',
  },
  PHONE: {
    type: 'PHONE',
    label: 'Phone Number',
    shortDesc: 'Tap to call a phone number',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Calls a phone number via permanent /r/:code redirect. Dynamic mode lets you change the target number anytime.',
  },
  EMAIL: {
    type: 'EMAIL',
    label: 'Email',
    shortDesc: 'Pre-filled email compose link',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Opens pre-filled email via permanent /r/:code redirect. Dynamic mode lets you update recipient or template anytime.',
  },
  WHATSAPP: {
    type: 'WHATSAPP',
    label: 'WhatsApp',
    shortDesc: 'Start a WhatsApp chat with message',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Routes through permanent /r/:code redirect to wa.me. Unlock or use Dynamic mode to update phone or pre-filled message.',
  },
  WIFI: {
    type: 'WIFI',
    label: 'Wi-Fi',
    shortDesc: 'Share wireless network credentials',
    defaultMode: 'STATIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Opens a mobile Wi-Fi credentials card with 1-tap password copy & direct join QR so credentials can be updated anytime when Dynamic/unlocked.',
  },
  LOCATION: {
    type: 'LOCATION',
    label: 'Google Maps Location',
    shortDesc: 'Open coordinates or place pin',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Redirects via permanent /r/:code URL to Google Maps; update coordinates or store location anytime in Dynamic mode.',
  },
  VCARD: {
    type: 'VCARD',
    label: 'vCard Contact',
    shortDesc: 'Digital business card & .vcf save',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Opens a mobile-friendly hosted contact card with 1-tap .vcf download; editable anytime in Dynamic mode or after ₹9 unlock.',
  },
  SOCIAL: {
    type: 'SOCIAL',
    label: 'Social Media Links',
    shortDesc: 'Link to social profiles or channels',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Permanent redirect to your social profile; swap channels or handles anytime without reprinting.',
  },
  PDF: {
    type: 'PDF',
    label: 'PDF & Document Links',
    shortDesc: 'Share hosted PDFs or documents',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Permanent redirect to an uploaded PDF or document link; replace the PDF anytime when Dynamic/unlocked.',
  },
  MULTILINK: {
    type: 'MULTILINK',
    label: 'Multi-Link Page',
    shortDesc: 'Mini landing page with multiple links',
    defaultMode: 'DYNAMIC',
    allowedModes: ['DYNAMIC', 'STATIC'],
    capabilityNote:
      'Hosted mobile link-in-bio page with customizable buttons and branding; update links anytime in Dynamic mode.',
  },
};
