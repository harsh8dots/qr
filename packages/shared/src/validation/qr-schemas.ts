import { z } from 'zod';
import {
  QR_TYPE_METADATA,
  type QRMode,
  type QRType,
} from '../types/qr';
import {
  isValidHexColor,
  isValidPhoneNumber,
  validateGoogleMapsUrl,
  validateSafeHttpUrl,
  type UrlValidationOptions,
} from './url-security';

export const qrModeSchema = z.enum(['DYNAMIC', 'STATIC']);
export const qrTypeSchema = z.enum([
  'URL',
  'TEXT',
  'PHONE',
  'EMAIL',
  'WHATSAPP',
  'WIFI',
  'LOCATION',
  'VCARD',
  'SOCIAL',
  'PDF',
  'MULTILINK',
]);
export const qrStatusSchema = z.enum(['ACTIVE', 'INACTIVE']);

const RESERVED_SLUGS = new Set([
  'api',
  'r',
  'v',
  'q',
  'admin',
  'dashboard',
  'login',
  'register',
  'auth',
  'health',
  'uploads',
  'billing',
  'pricing',
]);

export const customSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9-]{2,47}$/,
    'Custom slug must be 3-48 characters (lowercase letters, numbers, hyphens)'
  )
  .refine((val) => !RESERVED_SLUGS.has(val), 'This custom alias is reserved');

const hexColorSchema = z
  .string()
  .refine(isValidHexColor, 'Color must be a valid 6-digit hex code (e.g. #0F172A)');

const gradientDirectionSchema = z.enum(['linear-45', 'linear-90', 'linear-135', 'radial']);

export const presetIconSchema = z.enum([
  'whatsapp',
  'instagram',
  'youtube',
  'wifi',
  'mail',
  'phone',
  'map',
  'pdf',
  'link',
  'star',
]);

export const qrDesignConfigSchema = z.object({
  errorCorrectionLevel: z.enum(['L', 'M', 'Q', 'H']).default('M'),
  size: z.number().int().min(256).max(4096).default(512),
  margin: z.number().int().min(2).max(10).default(4),
  foreground: z.object({
    type: z.enum(['solid', 'gradient']).default('solid'),
    color: hexColorSchema.default('#0F172A'),
    gradientEnd: hexColorSchema.nullable().optional(),
    gradientDirection: gradientDirectionSchema.optional(),
    eyeFrameColor: hexColorSchema.nullable().optional(),
    eyeDotColor: hexColorSchema.nullable().optional(),
  }),
  background: z.object({
    type: z.enum(['solid', 'gradient']).optional().default('solid'),
    color: hexColorSchema.default('#FFFFFF'),
    gradientEnd: hexColorSchema.nullable().optional(),
    gradientDirection: gradientDirectionSchema.optional(),
    transparent: z.boolean().optional().default(false),
  }),
  moduleStyle: z
    .enum(['square', 'rounded', 'dots', 'diamond', 'classy', 'classy-rounded', 'star'])
    .default('square'),
  cornerSquareStyle: z
    .enum(['square', 'rounded', 'extra-rounded', 'dots', 'leaf'])
    .default('square'),
  cornerDotStyle: z.enum(['square', 'dot', 'rounded', 'diamond']).default('square'),
  frame: z.object({
    style: z
      .enum(['none', 'simple', 'bottom-label', 'top-label', 'badge', 'ribbon', 'card-caption'])
      .default('none'),
    label: z.string().trim().max(32).optional(),
    color: hexColorSchema.optional(),
    textColor: hexColorSchema.optional(),
    fontFamily: z.enum(['sans', 'serif', 'mono', 'rounded']).optional().default('sans'),
    fontSize: z.enum(['sm', 'md', 'lg']).optional().default('md'),
  }),
  logo: z
    .object({
      url: z.string().trim().max(2048).optional(),
      presetIcon: presetIconSchema.nullable().optional(),
      sizeRatio: z.number().min(0.1).max(0.25).optional(),
      margin: z.number().min(0).max(16).optional(),
      shape: z.enum(['square', 'rounded', 'circle']).optional(),
      bgColor: hexColorSchema.nullable().optional(),
      borderColor: hexColorSchema.nullable().optional(),
      borderWidth: z.number().min(0).max(8).optional(),
    })
    .nullable()
    .optional(),
});

export function createSafeHttpUrlSchema(options?: UrlValidationOptions) {
  return z.string().trim().superRefine((val, ctx) => {
    const res = validateSafeHttpUrl(val, options);
    if (!res.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.error ?? 'Invalid URL',
      });
    }
  });
}

export function createRoutingRulesSchema(options?: UrlValidationOptions) {
  const optionalUrl = z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine(
      (v) => !v || validateSafeHttpUrl(v, options).valid,
      'Routing URL must be a valid http:// or https:// URL'
    );

  return z
    .object({
      iosUrl: optionalUrl,
      androidUrl: optionalUrl,
      desktopUrl: optionalUrl,
    })
    .nullable()
    .optional();
}

export function createPayloadSchemaForType(
  qrType: QRType,
  urlOptions?: UrlValidationOptions
) {
  const safeHttpUrl = createSafeHttpUrlSchema(urlOptions);

  switch (qrType) {
    case 'URL':
      return z.object({ url: safeHttpUrl });

    case 'TEXT':
      return z.object({
        text: z
          .string()
          .trim()
          .min(1, 'Text content is required')
          .max(2000, 'Text content cannot exceed 2000 characters'),
      });

    case 'PHONE':
      return z.object({
        phone: z
          .string()
          .trim()
          .refine(isValidPhoneNumber, 'Enter a valid phone number (6-16 digits, optional +)'),
      });

    case 'EMAIL':
      return z.object({
        email: z.string().trim().email('Enter a valid email address').max(255),
        subject: z.string().trim().max(200).optional().default(''),
        body: z.string().trim().max(1500).optional().default(''),
      });

    case 'WHATSAPP':
      return z.object({
        phone: z
          .string()
          .trim()
          .refine(isValidPhoneNumber, 'Enter a valid WhatsApp phone number with country code'),
        message: z.string().trim().max(1000).optional().default(''),
      });

    case 'WIFI':
      return z
        .object({
          ssid: z.string().trim().min(1, 'Network SSID is required').max(64),
          password: z.string().max(128).optional().default(''),
          encryption: z.enum(['WPA', 'WEP', 'nopass']).default('WPA'),
          hidden: z.boolean().optional().default(false),
        })
        .superRefine((data, ctx) => {
          if (data.encryption !== 'nopass' && (!data.password || data.password.length < 4)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['password'],
              message: 'Password must be at least 4 characters for secured Wi-Fi networks',
            });
          }
        });

    case 'LOCATION':
      return z
        .object({
          mode: z.enum(['coordinates', 'url']),
          latitude: z.number().min(-90).max(90).optional(),
          longitude: z.number().min(-180).max(180).optional(),
          url: z.string().trim().optional(),
          label: z.string().trim().max(120).optional(),
        })
        .superRefine((data, ctx) => {
          if (data.mode === 'coordinates') {
            if (typeof data.latitude !== 'number' || Number.isNaN(data.latitude)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['latitude'],
                message: 'Valid latitude (-90 to 90) is required',
              });
            }
            if (typeof data.longitude !== 'number' || Number.isNaN(data.longitude)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['longitude'],
                message: 'Valid longitude (-180 to 180) is required',
              });
            }
          } else {
            const check = validateGoogleMapsUrl(data.url ?? '', urlOptions);
            if (!check.valid) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['url'],
                message: check.error ?? 'Valid Google Maps URL is required',
              });
            }
          }
        });

    case 'VCARD':
      return z.object({
        firstName: z.string().trim().min(1, 'First name is required').max(80),
        lastName: z.string().trim().max(80).optional().default(''),
        organization: z.string().trim().max(120).optional().default(''),
        jobTitle: z.string().trim().max(120).optional().default(''),
        phone: z
          .string()
          .trim()
          .optional()
          .default('')
          .refine((v) => !v || isValidPhoneNumber(v), 'Invalid phone number'),
        email: z
          .string()
          .trim()
          .optional()
          .default('')
          .refine((v) => !v || z.string().email().safeParse(v).success, 'Invalid email address'),
        website: z
          .string()
          .trim()
          .optional()
          .default('')
          .refine(
            (v) => !v || validateSafeHttpUrl(v, urlOptions).valid,
            'Invalid website URL (must start with http:// or https://)'
          ),
        address: z.string().trim().max(240).optional().default(''),
        note: z.string().trim().max(400).optional().default(''),
      });

    case 'SOCIAL':
      return z.object({
        platform: z.enum([
          'instagram',
          'linkedin',
          'x',
          'youtube',
          'tiktok',
          'facebook',
          'github',
          'other',
        ]),
        url: safeHttpUrl,
        handle: z.string().trim().max(100).optional().default(''),
      });

    case 'PDF':
      return z.object({
        url: safeHttpUrl,
        fileName: z.string().trim().max(255).optional(),
        fileSize: z.number().int().positive().optional(),
        storageKey: z.string().trim().max(512).optional(),
      });

    case 'MULTILINK':
      return z.object({
        title: z.string().trim().min(1, 'Page title is required').max(120),
        subtitle: z.string().trim().max(240).optional().default(''),
        themeColor: hexColorSchema.optional().default('#4F46E5'),
        links: z
          .array(
            z.object({
              label: z.string().trim().min(1, 'Link label is required').max(80),
              url: safeHttpUrl,
              platform: z.string().trim().max(40).optional(),
            })
          )
          .min(1, 'Add at least one link')
          .max(20, 'Maximum 20 links per multi-link page'),
      });
  }
}

export function validateModeForType(qrType: QRType, qrMode: QRMode): {
  valid: boolean;
  error?: string;
} {
  const meta = QR_TYPE_METADATA[qrType];
  if (!meta.allowedModes.includes(qrMode)) {
    return {
      valid: false,
      error: `${meta.label} only supports ${meta.allowedModes.join(' or ')} mode. ${meta.capabilityNote}`,
    };
  }
  return { valid: true };
}

const optionalDateString = z
  .string()
  .datetime({ offset: true })
  .or(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/))
  .nullable()
  .optional();

export function createQrInputSchema(urlOptions?: UrlValidationOptions) {
  return z
    .object({
      title: z.string().trim().min(1, 'Title is required').max(160),
      description: z.string().trim().max(1000).optional().default(''),
      qrType: qrTypeSchema,
      qrMode: qrModeSchema.optional(),
      payload: z.record(z.unknown()),
      designConfig: qrDesignConfigSchema.optional(),
      logoStorageKey: z.string().trim().max(512).optional().nullable(),
      customSlug: customSlugSchema.optional().nullable(),
      password: z.string().min(4, 'Password must be at least 4 characters').max(64).optional().nullable(),
      activeFrom: optionalDateString,
      expiresAt: optionalDateString,
      maxScans: z.number().int().positive().max(100000000).optional().nullable(),
      routingRules: createRoutingRulesSchema(urlOptions),
    })
    .superRefine((data, ctx) => {
      const effectiveMode = data.qrMode ?? QR_TYPE_METADATA[data.qrType].defaultMode;
      const modeCheck = validateModeForType(data.qrType, effectiveMode);
      if (!modeCheck.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['qrMode'],
          message: modeCheck.error ?? 'Invalid QR mode for selected type',
        });
      }

      if (data.activeFrom && data.expiresAt) {
        if (new Date(data.expiresAt) <= new Date(data.activeFrom)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['expiresAt'],
            message: 'Expiration date must be after activation date',
          });
        }
      }

      const payloadSchema = createPayloadSchemaForType(data.qrType, urlOptions);
      const parsedPayload = payloadSchema.safeParse(data.payload);
      if (!parsedPayload.success) {
        for (const issue of parsedPayload.error.issues) {
          ctx.addIssue({
            ...issue,
            path: ['payload', ...issue.path],
          });
        }
      }
    });
}

export function createUpdateQrMetadataSchema(urlOptions?: UrlValidationOptions) {
  return z
    .object({
      title: z.string().trim().min(1, 'Title is required').max(160).optional(),
      description: z.string().trim().max(1000).optional(),
      designConfig: qrDesignConfigSchema.optional(),
      logoStorageKey: z.string().trim().max(512).optional().nullable(),
      customSlug: customSlugSchema.optional().nullable(),
      password: z.string().min(4).max(64).optional().nullable(),
      clearPassword: z.boolean().optional(),
      activeFrom: optionalDateString,
      expiresAt: optionalDateString,
      maxScans: z.number().int().positive().max(100000000).optional().nullable(),
      routingRules: createRoutingRulesSchema(urlOptions),
    })
    .superRefine((data, ctx) => {
      if (data.activeFrom && data.expiresAt) {
        if (new Date(data.expiresAt) <= new Date(data.activeFrom)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['expiresAt'],
            message: 'Expiration date must be after activation date',
          });
        }
      }
    });
}

export const updateQrMetadataSchema = createUpdateQrMetadataSchema();

export const updateQrStatusSchema = z.object({
  status: qrStatusSchema,
});

export function createUpdateDestinationSchema(
  qrType: QRType,
  urlOptions?: UrlValidationOptions
) {
  return z.object({
    payload: createPayloadSchemaForType(qrType, urlOptions),
    changeNote: z.string().trim().max(255).optional(),
  });
}
