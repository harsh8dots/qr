import bcrypt from 'bcryptjs';
import JSZip from 'jszip';
import { Prisma } from '@prisma/client';
import {
  buildDynamicDestinationUrl,
  createQrInputSchema,
  createUpdateDestinationSchema,
  createUpdateQrMetadataSchema,
  formatPermanentRedirectUrl,
  mergeDesignConfig,
  QR_TYPE_METADATA,
  updateQrStatusSchema,
  validateSafeHttpUrl,
  type QRDesignConfig,
  type QRMode,
  type QRPayloadData,
  type QRType,
} from '@qr-platform/shared';
import { env, getUrlValidationOptions } from '../../config/env';
import { prisma } from '../../config/prisma';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors';
import { generateShortCode } from '../../utils/short-code';
import {
  assertCanEditQr,
  canEditQrWithEntitlements,
  getUserEntitlements,
  PaymentRequiredError,
  type UserEntitlements,
} from '../billing/entitlement.service';
import { getStorageProvider } from '../storage/storage.service';
import { renderQrExport, type ExportFormat } from './qr.export';

type QrWithCurrentDest = Prisma.QrCodeGetPayload<{
  include: { currentDestination: true };
}>;

export function getPermanentUrlForQr(qr: {
  shortCode: string;
  customSlug?: string | null;
}): string {
  const code = qr.customSlug || qr.shortCode;
  return formatPermanentRedirectUrl(env.QR_REDIRECT_BASE_URL, code);
}

export function serializeQrCode(qr: QrWithCurrentDest, canEdit = true) {
  const permanentUrl = getPermanentUrlForQr(qr);

  return {
    id: qr.id,
    userId: qr.userId,
    shortCode: qr.shortCode,
    customSlug: qr.customSlug,
    qrMode: qr.qrMode as QRMode,
    qrType: qr.qrType as QRType,
    title: qr.title,
    description: qr.description ?? '',
    encodedPayload: permanentUrl,
    permanentUrl,
    staticStructuredData: qr.staticStructuredData,
    status: qr.status,
    isUnlockedPaid: qr.isUnlockedPaid,
    unlockedAt: qr.unlockedAt,
    canEdit,
    hasPassword: Boolean(qr.passwordHash),
    activeFrom: qr.activeFrom,
    expiresAt: qr.expiresAt,
    maxScans: qr.maxScans !== null ? Number(qr.maxScans) : null,
    routingRules: qr.routingRules,
    designConfig: mergeDesignConfig(qr.designConfig as Partial<QRDesignConfig>),
    logoUrl: qr.logoUrl,
    totalScans: Number(qr.totalScans),
    lastScannedAt: qr.lastScannedAt,
    createdAt: qr.createdAt,
    updatedAt: qr.updatedAt,
    currentDestination: qr.currentDestination
      ? {
          id: qr.currentDestination.id,
          version: qr.currentDestination.version,
          destinationUrl: qr.currentDestination.destinationUrl,
          payloadData: qr.currentDestination.payloadData,
          changeNote: qr.currentDestination.changeNote,
          createdAt: qr.currentDestination.createdAt,
        }
      : null,
  };
}

function validateLogoUrlIfPresent(design: QRDesignConfig): void {
  const url = design.logo?.url?.trim();
  if (!url) return;
  if (url.startsWith('data:image/')) {
    throw new BadRequestError('Inline data URI logos must be uploaded via /uploads/logo');
  }
  const check = validateSafeHttpUrl(url, getUrlValidationOptions());
  if (!check.valid) {
    throw new BadRequestError(check.error ?? 'Invalid logo URL');
  }
}

async function generateUniqueShortCode(): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = generateShortCode(9);
    const existing = await prisma.qrCode.findFirst({
      where: { OR: [{ shortCode: candidate }, { customSlug: candidate.toLowerCase() }] },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error('Failed to generate unique QR short code after retries');
}

async function assertCustomSlugAvailable(slug: string, excludeQrId?: string): Promise<void> {
  const existing = await prisma.qrCode.findFirst({
    where: {
      OR: [{ customSlug: slug }, { shortCode: slug }],
      ...(excludeQrId ? { NOT: { id: excludeQrId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError(`Custom short alias "${slug}" is already taken`);
  }
}

async function createSingleQrInternal(
  userId: string,
  rawBody: unknown,
  entitlements: UserEntitlements
) {
  const urlOpts = getUrlValidationOptions();
  const parsed = createQrInputSchema(urlOpts).parse(rawBody);
  const qrType = parsed.qrType as QRType;
  const qrMode = (parsed.qrMode ?? QR_TYPE_METADATA[qrType].defaultMode) as QRMode;

  if (qrMode === 'DYNAMIC' && !entitlements.canCreateDynamicQr) {
    const rupees = Math.round(entitlements.perQrUnlockPricePaise / 100);
    throw new PaymentRequiredError(
      `Free limit of ${entitlements.freeDynamicQrLimit} Dynamic QRs reached. Create unlimited Static QRs, purchase 1 Dynamic QR credit for ₹${rupees}, or upgrade to a subscription.`,
      {
        limit: entitlements.dynamicQrAllowance,
        used: entitlements.dynamicQrCount,
        perQrUnlockPricePaise: entitlements.perQrUnlockPricePaise,
      }
    );
  }

  if (parsed.customSlug) {
    if (!entitlements.features.customSlugEnabled) {
      throw new ForbiddenError(
        'Custom short URL aliases require an active Pro subscription plan'
      );
    }
    await assertCustomSlugAvailable(parsed.customSlug);
  }

  const designConfig = mergeDesignConfig(parsed.designConfig);
  validateLogoUrlIfPresent(designConfig);

  const shortCode = await generateUniqueShortCode();
  const effectiveCode = parsed.customSlug || shortCode;
  const encodedPayload = formatPermanentRedirectUrl(env.QR_REDIRECT_BASE_URL, effectiveCode);
  const payload = parsed.payload as unknown as QRPayloadData;
  const destinationUrl = buildDynamicDestinationUrl(
    qrType,
    payload,
    shortCode,
    env.FRONTEND_URL
  );
  const passwordHash = parsed.password ? await bcrypt.hash(parsed.password, 10) : null;

  const created = await prisma.$transaction(async (tx) => {
    const qr = await tx.qrCode.create({
      data: {
        userId,
        shortCode,
        customSlug: parsed.customSlug ?? null,
        qrMode,
        qrType,
        title: parsed.title,
        description: parsed.description || null,
        encodedPayload,
        staticStructuredData:
          qrMode === 'STATIC' ? (payload as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
        passwordHash,
        activeFrom: parsed.activeFrom ? new Date(parsed.activeFrom) : null,
        expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : null,
        maxScans: parsed.maxScans ? BigInt(parsed.maxScans) : null,
        routingRules: parsed.routingRules
          ? (parsed.routingRules as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        designConfig: designConfig as unknown as Prisma.InputJsonValue,
        logoUrl: designConfig.logo?.url ?? null,
        logoStorageKey: parsed.logoStorageKey ?? null,
        status: 'ACTIVE',
      },
    });

    const dest = await tx.qrDestination.create({
      data: {
        qrCodeId: qr.id,
        version: 1,
        destinationUrl,
        payloadData: payload as unknown as Prisma.InputJsonValue,
        isActive: true,
        changeNote: 'Initial destination',
        createdBy: userId,
      },
    });

    return tx.qrCode.update({
      where: { id: qr.id },
      data: { currentDestinationId: dest.id },
      include: { currentDestination: true },
    });
  });

  const editCheck = await canEditQrWithEntitlements(entitlements, created);
  return serializeQrCode(created, editCheck.allowed);
}

export async function createQrCode(userId: string, rawBody: unknown) {
  const entitlements = await getUserEntitlements(userId);
  return createSingleQrInternal(userId, rawBody, entitlements);
}

export async function createBulkQrCodes(userId: string, items: unknown[]) {
  const entitlements = await getUserEntitlements(userId);
  if (!entitlements.features.bulkEnabled) {
    throw new PaymentRequiredError(
      'Bulk QR generation requires an active Pro subscription plan'
    );
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new BadRequestError('Provide at least 1 QR item for bulk generation');
  }
  if (items.length > 50) {
    throw new BadRequestError('Maximum 50 QR codes can be generated in a single bulk batch');
  }

  const createdItems = [];
  for (const rawItem of items) {
    const freshEntitlements = await getUserEntitlements(userId);
    const created = await createSingleQrInternal(userId, rawItem, freshEntitlements);
    createdItems.push(created);
  }

  return {
    createdCount: createdItems.length,
    items: createdItems,
  };
}

export interface ListQrQuery {
  page: number;
  limit: number;
  q?: string;
  status?: 'ACTIVE' | 'INACTIVE';
  qrType?: QRType;
  qrMode?: QRMode;
  sortBy: 'createdAt' | 'updatedAt' | 'totalScans' | 'title';
  sortDir: 'asc' | 'desc';
}

export async function listQrCodes(userId: string, query: ListQrQuery) {
  const where: Prisma.QrCodeWhereInput = { userId };

  if (query.status) {
    where.status = query.status;
  }
  if (query.qrType) {
    where.qrType = query.qrType;
  }
  if (query.qrMode) {
    where.qrMode = query.qrMode;
  }
  if (query.q?.trim()) {
    const search = query.q.trim();
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
      { shortCode: { contains: search, mode: 'insensitive' } },
      { customSlug: { contains: search, mode: 'insensitive' } },
      {
        currentDestination: {
          destinationUrl: { contains: search, mode: 'insensitive' },
        },
      },
    ];
  }

  const orderBy: Prisma.QrCodeOrderByWithRelationInput = {
    [query.sortBy]: query.sortDir,
  };

  const [entitlements, total, rows] = await Promise.all([
    getUserEntitlements(userId),
    prisma.qrCode.count({ where }),
    prisma.qrCode.findMany({
      where,
      include: { currentDestination: true },
      orderBy,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
  ]);

  const serialized = await Promise.all(
    rows.map(async (qr) => {
      const check = await canEditQrWithEntitlements(entitlements, qr);
      return serializeQrCode(qr, check.allowed);
    })
  );

  return {
    items: serialized,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getQrCodeById(userId: string, qrId: string) {
  const [entitlements, qr] = await Promise.all([
    getUserEntitlements(userId),
    prisma.qrCode.findFirst({
      where: { id: qrId, userId },
      include: { currentDestination: true },
    }),
  ]);
  if (!qr) {
    throw new NotFoundError('QR code not found');
  }
  const check = await canEditQrWithEntitlements(entitlements, qr);
  return serializeQrCode(qr, check.allowed);
}

export async function updateQrMetadata(userId: string, qrId: string, rawBody: unknown) {
  const parsed = createUpdateQrMetadataSchema(getUrlValidationOptions()).parse(rawBody);
  const [entitlements, existing] = await Promise.all([
    getUserEntitlements(userId),
    prisma.qrCode.findFirst({ where: { id: qrId, userId } }),
  ]);
  if (!existing) {
    throw new NotFoundError('QR code not found');
  }

  if (parsed.customSlug !== undefined && parsed.customSlug !== existing.customSlug) {
    if (parsed.customSlug) {
      if (!entitlements.features.customSlugEnabled) {
        throw new ForbiddenError(
          'Custom short URL aliases require an active Pro subscription plan'
        );
      }
      await assertCustomSlugAvailable(parsed.customSlug, existing.id);
    }
  }

  let nextDesign = existing.designConfig as unknown as QRDesignConfig;
  let nextLogoUrl = existing.logoUrl;
  let nextLogoStorageKey = existing.logoStorageKey;

  if (parsed.designConfig) {
    nextDesign = mergeDesignConfig(parsed.designConfig);
    validateLogoUrlIfPresent(nextDesign);
    nextLogoUrl = nextDesign.logo?.url ?? null;
    if (!nextLogoUrl) {
      nextLogoStorageKey = null;
    } else if (parsed.logoStorageKey !== undefined) {
      nextLogoStorageKey = parsed.logoStorageKey;
    }
  } else if (parsed.logoStorageKey !== undefined) {
    nextLogoStorageKey = parsed.logoStorageKey;
  }

  let nextPasswordHash = existing.passwordHash;
  if (parsed.clearPassword) {
    nextPasswordHash = null;
  } else if (parsed.password) {
    nextPasswordHash = await bcrypt.hash(parsed.password, 10);
  }

  const nextCustomSlug =
    parsed.customSlug !== undefined ? parsed.customSlug : existing.customSlug;
  const nextEncodedPayload = formatPermanentRedirectUrl(
    env.QR_REDIRECT_BASE_URL,
    nextCustomSlug || existing.shortCode
  );

  const oldStorageKey = existing.logoStorageKey;

  const updated = await prisma.qrCode.update({
    where: { id: existing.id },
    data: {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined ? { description: parsed.description || null } : {}),
      ...(parsed.customSlug !== undefined ? { customSlug: nextCustomSlug } : {}),
      encodedPayload: nextEncodedPayload,
      passwordHash: nextPasswordHash,
      ...(parsed.activeFrom !== undefined
        ? { activeFrom: parsed.activeFrom ? new Date(parsed.activeFrom) : null }
        : {}),
      ...(parsed.expiresAt !== undefined
        ? { expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : null }
        : {}),
      ...(parsed.maxScans !== undefined
        ? { maxScans: parsed.maxScans ? BigInt(parsed.maxScans) : null }
        : {}),
      ...(parsed.routingRules !== undefined
        ? {
            routingRules: parsed.routingRules
              ? (parsed.routingRules as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          }
        : {}),
      ...(parsed.designConfig
        ? { designConfig: nextDesign as unknown as Prisma.InputJsonValue }
        : {}),
      logoUrl: nextLogoUrl,
      logoStorageKey: nextLogoStorageKey,
    },
    include: { currentDestination: true },
  });

  if (oldStorageKey && oldStorageKey !== nextLogoStorageKey) {
    void getStorageProvider().deleteObject(oldStorageKey);
  }

  const check = await canEditQrWithEntitlements(entitlements, updated);
  return serializeQrCode(updated, check.allowed);
}

export async function updateQrDestination(userId: string, qrId: string, rawBody: unknown) {
  const existing = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    include: { currentDestination: true },
  });
  if (!existing) {
    throw new NotFoundError('QR code not found');
  }

  // Backend entitlement enforcement: locks STATIC QRs unless subscribed or Rs.9 unlocked
  await assertCanEditQr(userId, existing);

  const schema = createUpdateDestinationSchema(
    existing.qrType as QRType,
    getUrlValidationOptions()
  );
  const parsed = schema.parse(rawBody);
  const payload = parsed.payload as unknown as QRPayloadData;
  const newDestinationUrl = buildDynamicDestinationUrl(
    existing.qrType as QRType,
    payload,
    existing.shortCode,
    env.FRONTEND_URL
  );

  const updated = await prisma.$transaction(async (tx) => {
    const latest = await tx.qrDestination.findFirst({
      where: { qrCodeId: existing.id },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const nextVersion = (latest?.version ?? 0) + 1;

    await tx.qrDestination.updateMany({
      where: { qrCodeId: existing.id, isActive: true },
      data: { isActive: false },
    });

    const createdDest = await tx.qrDestination.create({
      data: {
        qrCodeId: existing.id,
        version: nextVersion,
        destinationUrl: newDestinationUrl,
        payloadData: payload as unknown as Prisma.InputJsonValue,
        isActive: true,
        changeNote: parsed.changeNote || `Updated to version ${nextVersion}`,
        createdBy: userId,
      },
    });

    return tx.qrCode.update({
      where: { id: existing.id },
      data: { currentDestinationId: createdDest.id },
      include: { currentDestination: true },
    });
  });

  return serializeQrCode(updated, true);
}

export async function getQrDestinationHistory(userId: string, qrId: string) {
  const existing = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError('QR code not found');
  }

  return prisma.qrDestination.findMany({
    where: { qrCodeId: existing.id },
    orderBy: { version: 'desc' },
    select: {
      id: true,
      version: true,
      destinationUrl: true,
      payloadData: true,
      isActive: true,
      changeNote: true,
      createdAt: true,
    },
  });
}

export async function updateQrStatus(userId: string, qrId: string, rawBody: unknown) {
  const parsed = updateQrStatusSchema.parse(rawBody);
  const [entitlements, existing] = await Promise.all([
    getUserEntitlements(userId),
    prisma.qrCode.findFirst({
      where: { id: qrId, userId },
      select: { id: true },
    }),
  ]);
  if (!existing) {
    throw new NotFoundError('QR code not found');
  }

  const updated = await prisma.qrCode.update({
    where: { id: existing.id },
    data: { status: parsed.status },
    include: { currentDestination: true },
  });

  const check = await canEditQrWithEntitlements(entitlements, updated);
  return serializeQrCode(updated, check.allowed);
}

export async function deleteQrCode(userId: string, qrId: string): Promise<void> {
  const existing = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    include: {
      destinations: {
        select: { payloadData: true },
      },
    },
  });
  if (!existing) {
    throw new NotFoundError('QR code not found');
  }

  const keysToDelete: string[] = [];
  if (existing.logoStorageKey) {
    keysToDelete.push(existing.logoStorageKey);
  }
  for (const dest of existing.destinations) {
    const data = dest.payloadData as Record<string, unknown> | null;
    if (data && typeof data.storageKey === 'string' && data.storageKey) {
      keysToDelete.push(data.storageKey);
    }
  }

  await prisma.qrCode.delete({ where: { id: existing.id } });

  const storage = getStorageProvider();
  for (const key of new Set(keysToDelete)) {
    void storage.deleteObject(key);
  }
}

export async function exportQrCodeAsset(
  userId: string,
  qrId: string,
  format: ExportFormat,
  size: number
) {
  const qr = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
  });
  if (!qr) {
    throw new NotFoundError('QR code not found');
  }

  const permanentUrl = getPermanentUrlForQr(qr);

  const rendered = await renderQrExport({
    title: qr.title,
    encodedPayload: permanentUrl,
    permanentUrl,
    designConfig: qr.designConfig as Partial<QRDesignConfig>,
    logoStorageKey: qr.logoStorageKey,
    format,
    size,
  });

  const safeSlug =
    qr.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'qr-code';

  return {
    ...rendered,
    filename: `${safeSlug}-${qr.shortCode}.${rendered.extension}`,
  };
}

export async function exportBulkQrZip(
  userId: string,
  qrIds: string[],
  format: ExportFormat,
  size: number
): Promise<Buffer> {
  const entitlements = await getUserEntitlements(userId);
  if (!entitlements.features.bulkEnabled) {
    throw new PaymentRequiredError(
      'Bulk ZIP downloads require an active Pro subscription plan'
    );
  }

  const qrs = await prisma.qrCode.findMany({
    where: { id: { in: qrIds }, userId },
  });
  if (qrs.length === 0) {
    throw new NotFoundError('No matching QR codes found');
  }

  const zip = new JSZip();
  for (const qr of qrs) {
    const permanentUrl = getPermanentUrlForQr(qr);
    const rendered = await renderQrExport({
      title: qr.title,
      encodedPayload: permanentUrl,
      permanentUrl,
      designConfig: qr.designConfig as Partial<QRDesignConfig>,
      logoStorageKey: qr.logoStorageKey,
      format,
      size,
    });
    const slug =
      qr.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) || 'qr';
    zip.file(`${slug}-${qr.shortCode}.${rendered.extension}`, rendered.buffer);
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
