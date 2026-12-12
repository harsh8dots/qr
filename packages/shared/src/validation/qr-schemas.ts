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
]);
export const qrStatusSchema = z.enum(['ACTIVE', 'INACTIVE']);

const hexColorSchema = z
  .string()
  .refine(isValidHexColor, 'Color must be a valid 6-digit hex code (e.g. #0F172A)');

export const qrDesignConfigSchema = z.object({
  errorCorrectionLevel: z.enum(['L', 'M', 'Q', 'H']).default('M'),
  size: z.number().int().min(256).max(4096).default(512),
  margin: z.number().int().min(2).max(10).default(4),
  foreground: z.object({
    type: z.enum(['solid', 'gradient']).default('solid'),
    color: hexColorSchema.default('#0F172A'),
    gradientEnd: hexColorSchema.nullable().optional(),
    gradientDirection: z.enum(['linear-45', 'linear-90', 'radial']).optional(),
  }),
  background: z.object({
    color: hexColorSchema.default('#FFFFFF'),
    transparent: z.boolean().optional().default(false),
  }),
  moduleStyle: z.enum(['square', 'rounded', 'dots', 'diamond']).default('square'),
  cornerSquareStyle: z.enum(['square', 'rounded', 'extra-rounded', 'dots']).default('square'),
  cornerDotStyle: z.enum(['square', 'dot', 'rounded']).default('square'),
  frame: z.object({
    style: z.enum(['none', 'simple', 'bottom-label', 'top-label', 'badge']).default('none'),
    label: z.string().trim().max(32).optional(),
    color: hexColorSchema.optional(),
    textColor: hexColorSchema.optional(),
  }),
  logo: z
    .object({
      url: z.string().trim().max(2048).optional(),
      sizeRatio: z.number().min(0.1).max(0.25).optional(),
      margin: z.number().min(0).max(16).optional(),
      shape: z.enum(['square', 'rounded', 'circle']).optional(),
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

export const updateQrMetadataSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  designConfig: qrDesignConfigSchema.optional(),
  logoStorageKey: z.string().trim().max(512).optional().nullable(),
});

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
