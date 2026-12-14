import { Prisma } from '@prisma/client';
import {
  buildDirectPayload,
  buildDynamicDestinationUrl,
  createQrInputSchema,
  createUpdateDestinationSchema,
  formatPermanentRedirectUrl,
  mergeDesignConfig,
  QR_TYPE_METADATA,
  updateQrMetadataSchema,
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
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors';
import { generateShortCode } from '../../utils/short-code';
import { getStorageProvider } from '../storage/storage.service';
import { renderQrExport, type ExportFormat } from './qr.export';

type QrWithCurrentDest = Prisma.QrCodeGetPayload<{
  include: { currentDestination: true };
}>;

export function serializeQrCode(qr: QrWithCurrentDest) {
  const permanentUrl =
    qr.qrMode === 'DYNAMIC'
      ? formatPermanentRedirectUrl(env.QR_REDIRECT_BASE_URL, qr.shortCode)
      : null;

  return {
    id: qr.id,
    userId: qr.userId,
    shortCode: qr.shortCode,
    qrMode: qr.qrMode as QRMode,
    qrType: qr.qrType as QRType,
    title: qr.title,
    description: qr.description ?? '',
    encodedPayload: permanentUrl ?? qr.encodedPayload,
    permanentUrl,
    staticStructuredData: qr.staticStructuredData,
    status: qr.status,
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
    const existing = await prisma.qrCode.findUnique({
      where: { shortCode: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error('Failed to generate unique QR short code after retries');
}

export async function createQrCode(userId: string, rawBody: unknown) {
  const urlOpts = getUrlValidationOptions();
  const parsed = createQrInputSchema(urlOpts).parse(rawBody);
  const qrType = parsed.qrType as QRType;
  const qrMode = (parsed.qrMode ?? QR_TYPE_METADATA[qrType].defaultMode) as QRMode;

  if (qrMode === 'DYNAMIC') {
    const subscription = await prisma.subscription.findFirst({
      where: { userId, status: { in: ['ACTIVE', 'TRIALING'] } },
      orderBy: { createdAt: 'desc' },
    });
    if (subscription) {
      const dynamicCount = await prisma.qrCode.count({
        where: { userId, qrMode: 'DYNAMIC' },
      });
      if (dynamicCount >= subscription.maxDynamicQrs) {
        throw new ForbiddenError(
          `Dynamic QR quota reached (${subscription.maxDynamicQrs} max on ${subscription.planTier} plan). Delete unused dynamic QRs or upgrade your plan.`
        );
      }
    }
  }

  const designConfig = mergeDesignConfig(parsed.designConfig);
  validateLogoUrlIfPresent(designConfig);

  const shortCode = await generateUniqueShortCode();
  const payload = parsed.payload as unknown as QRPayloadData;

  const created = await prisma.$transaction(async (tx) => {
    if (qrMode === 'DYNAMIC') {
      const encodedPayload = formatPermanentRedirectUrl(env.QR_REDIRECT_BASE_URL, shortCode);
      const destinationUrl = buildDynamicDestinationUrl(
        qrType,
        payload,
        shortCode,
        env.FRONTEND_URL
      );

      const qr = await tx.qrCode.create({
        data: {
          userId,
          shortCode,
          qrMode: 'DYNAMIC',
          qrType,
          title: parsed.title,
          description: parsed.description || null,
          encodedPayload,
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
    }

    const encodedPayload = buildDirectPayload(qrType, payload);
    return tx.qrCode.create({
      data: {
        userId,
        shortCode,
        qrMode: 'STATIC',
        qrType,
        title: parsed.title,
        description: parsed.description || null,
        encodedPayload,
        staticStructuredData: payload as unknown as Prisma.InputJsonValue,
        designConfig: designConfig as unknown as Prisma.InputJsonValue,
        logoUrl: designConfig.logo?.url ?? null,
        logoStorageKey: parsed.logoStorageKey ?? null,
        status: 'ACTIVE',
      },
      include: { currentDestination: true },
    });
  });

  return serializeQrCode(created);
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

  const [total, rows] = await Promise.all([
    prisma.qrCode.count({ where }),
    prisma.qrCode.findMany({
      where,
      include: { currentDestination: true },
      orderBy,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
  ]);

  return {
    items: rows.map(serializeQrCode),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getQrCodeById(userId: string, qrId: string) {
  const qr = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    include: { currentDestination: true },
  });
  if (!qr) {
    throw new NotFoundError('QR code not found');
  }
  return serializeQrCode(qr);
}

export async function updateQrMetadata(userId: string, qrId: string, rawBody: unknown) {
  const parsed = updateQrMetadataSchema.parse(rawBody);
  const existing = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
  });
  if (!existing) {
    throw new NotFoundError('QR code not found');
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

  const oldStorageKey = existing.logoStorageKey;

  const updated = await prisma.qrCode.update({
    where: { id: existing.id },
    data: {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.description !== undefined ? { description: parsed.description || null } : {}),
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

  return serializeQrCode(updated);
}

export async function updateQrDestination(userId: string, qrId: string, rawBody: unknown) {
  const existing = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    include: { currentDestination: true },
  });
  if (!existing) {
    throw new NotFoundError('QR code not found');
  }
  if (existing.qrMode !== 'DYNAMIC') {
    throw new BadRequestError(
      'Static direct-payload QR codes cannot change destination after generation. Create a dynamic QR code instead.'
    );
  }

  const schema = createUpdateDestinationSchema(
    existing.qrType as QRType,
    getUrlValidationOptions()
  );
  const parsed = schema.parse(rawBody);
  const payload = parsed.payload as QRPayloadData;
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

  return serializeQrCode(updated);
}

export async function getQrDestinationHistory(userId: string, qrId: string) {
  const existing = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    select: { id: true, qrMode: true },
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
  const existing = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError('QR code not found');
  }

  const updated = await prisma.qrCode.update({
    where: { id: existing.id },
    data: { status: parsed.status },
    include: { currentDestination: true },
  });

  return serializeQrCode(updated);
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

  const permanentUrl =
    qr.qrMode === 'DYNAMIC'
      ? formatPermanentRedirectUrl(env.QR_REDIRECT_BASE_URL, qr.shortCode)
      : null;

  const rendered = await renderQrExport({
    title: qr.title,
    encodedPayload: permanentUrl ?? qr.encodedPayload,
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
