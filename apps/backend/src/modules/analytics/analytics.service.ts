import { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { formatPermanentRedirectUrl } from '@qr-platform/shared';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { NotFoundError } from '../../utils/errors';
import { extractScanMetadata } from '../../utils/scan-metadata';
import {
  getUserEntitlements,
  SubscriptionRequiredError,
} from '../billing/entitlement.service';

export interface RecordScanInput {
  qrCodeId: string;
  destinationId: string | null;
  destinationUrlSnapshot: string;
  req: Request;
}

export async function recordScanEvent(input: RecordScanInput): Promise<void> {
  try {
    const meta = extractScanMetadata(input.req);
    const now = new Date();

    await prisma.$transaction([
      prisma.qrScanLog.create({
        data: {
          qrCodeId: input.qrCodeId,
          destinationId: input.destinationId,
          destinationUrlSnapshot: input.destinationUrlSnapshot,
          scannedAt: now,
          visitorHash: meta.visitorHash,
          deviceType: meta.deviceType,
          osName: meta.osName,
          browserName: meta.browserName,
          countryCode: meta.countryCode,
          countryName: meta.countryName,
          city: meta.city,
          refererDomain: meta.refererDomain,
          isBot: meta.isBot,
        },
      }),
      prisma.qrCode.update({
        where: { id: input.qrCodeId },
        data: {
          totalScans: { increment: 1 },
          lastScannedAt: now,
        },
      }),
    ]);
  } catch (err) {
    // Scan logging failure must never break QR redirection
    console.error('Failed to record QR scan event:', err);
  }
}

export async function getOverviewAnalytics(userId: string) {
  const entitlements = await getUserEntitlements(userId);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const [totalQrCodes, activeQrCodes, dynamicQrCodes, recentQrs] = await Promise.all([
    prisma.qrCode.count({ where: { userId } }),
    prisma.qrCode.count({ where: { userId, status: 'ACTIVE' } }),
    prisma.qrCode.count({ where: { userId, qrMode: 'DYNAMIC' } }),
    prisma.qrCode.findMany({
      where: { userId },
      include: { currentDestination: true },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
  ]);

  if (!entitlements.canAccessAnalytics) {
    return {
      analyticsLocked: true,
      summary: {
        totalQrCodes,
        activeQrCodes,
        inactiveQrCodes: totalQrCodes - activeQrCodes,
        dynamicQrCodes,
        staticQrCodes: totalQrCodes - dynamicQrCodes,
        totalScans: null,
        scansLast30Days: null,
        approxUniqueVisitorsLast30Days: null,
      },
      dailyTrend: [],
      recentQrCodes: recentQrs.map((qr) => ({
        id: qr.id,
        shortCode: qr.shortCode,
        title: qr.title,
        qrMode: qr.qrMode,
        qrType: qr.qrType,
        status: qr.status,
        permanentUrl: formatPermanentRedirectUrl(
          env.QR_REDIRECT_BASE_URL,
          qr.customSlug || qr.shortCode
        ),
        destinationUrl: qr.currentDestination?.destinationUrl ?? null,
        totalScans: null,
        lastScannedAt: null,
        createdAt: qr.createdAt,
      })),
    };
  }

  const [scansAgg, scansLast30Days, uniqueVisitorsRows, dailyTrendRows] = await Promise.all([
    prisma.qrCode.aggregate({
      where: { userId },
      _sum: { totalScans: true },
    }),
    prisma.qrScanLog.count({
      where: {
        qrCode: { userId },
        scannedAt: { gte: thirtyDaysAgo },
      },
    }),
    prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
      SELECT COUNT(DISTINCT sl.visitor_hash)::int AS count
      FROM qr_scan_logs sl
      INNER JOIN qr_codes qr ON qr.id = sl.qr_code_id
      WHERE qr.user_id = ${userId}::uuid
        AND sl.scanned_at >= ${thirtyDaysAgo}
    `),
    prisma.$queryRaw<Array<{ bucket: Date; scans: number; unique_scans: number }>>(Prisma.sql`
      SELECT
        date_trunc('day', sl.scanned_at) AS bucket,
        COUNT(*)::int AS scans,
        COUNT(DISTINCT sl.visitor_hash)::int AS unique_scans
      FROM qr_scan_logs sl
      INNER JOIN qr_codes qr ON qr.id = sl.qr_code_id
      WHERE qr.user_id = ${userId}::uuid
        AND sl.scanned_at >= ${fourteenDaysAgo}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
  ]);

  return {
    analyticsLocked: false,
    summary: {
      totalQrCodes,
      activeQrCodes,
      inactiveQrCodes: totalQrCodes - activeQrCodes,
      dynamicQrCodes,
      staticQrCodes: totalQrCodes - dynamicQrCodes,
      totalScans: Number(scansAgg._sum.totalScans ?? 0n),
      scansLast30Days,
      approxUniqueVisitorsLast30Days: uniqueVisitorsRows[0]?.count ?? 0,
    },
    dailyTrend: dailyTrendRows.map((row) => ({
      date: row.bucket.toISOString().slice(0, 10),
      scans: row.scans,
      uniqueScans: row.unique_scans,
    })),
    recentQrCodes: recentQrs.map((qr) => ({
      id: qr.id,
      shortCode: qr.shortCode,
      title: qr.title,
      qrMode: qr.qrMode,
      qrType: qr.qrType,
      status: qr.status,
      permanentUrl: formatPermanentRedirectUrl(
        env.QR_REDIRECT_BASE_URL,
        qr.customSlug || qr.shortCode
      ),
      destinationUrl: qr.currentDestination?.destinationUrl ?? null,
      totalScans: Number(qr.totalScans),
      lastScannedAt: qr.lastScannedAt,
      createdAt: qr.createdAt,
    })),
  };
}

export type AnalyticsRange = '7d' | '30d' | '90d' | 'all';
export type AnalyticsGranularity = 'day' | 'week' | 'month';

function resolveRangeStart(range: AnalyticsRange): Date | null {
  const now = Date.now();
  switch (range) {
    case '7d':
      return new Date(now - 7 * 24 * 60 * 60 * 1000);
    case '30d':
      return new Date(now - 30 * 24 * 60 * 60 * 1000);
    case '90d':
      return new Date(now - 90 * 24 * 60 * 60 * 1000);
    case 'all':
      return null;
  }
}

export async function getQrAnalytics(
  userId: string,
  qrId: string,
  options: {
    range: AnalyticsRange;
    granularity: AnalyticsGranularity;
    excludeBots: boolean;
  }
) {
  const entitlements = await getUserEntitlements(userId);
  if (!entitlements.canAccessAnalytics) {
    throw new SubscriptionRequiredError(
      'Detailed QR scan analytics require an active subscription plan.'
    );
  }

  const qr = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    select: {
      id: true,
      title: true,
      shortCode: true,
      qrMode: true,
      totalScans: true,
      lastScannedAt: true,
    },
  });
  if (!qr) {
    throw new NotFoundError('QR code not found');
  }

  const startDate = resolveRangeStart(options.range);
  const dateFilterSql = startDate
    ? Prisma.sql`AND scanned_at >= ${startDate}`
    : Prisma.empty;
  const botFilterSql = options.excludeBots
    ? Prisma.sql`AND is_bot = false`
    : Prisma.empty;

  const truncUnit =
    options.granularity === 'week'
      ? Prisma.raw(`'week'`)
      : options.granularity === 'month'
        ? Prisma.raw(`'month'`)
        : Prisma.raw(`'day'`);

  const [
    summaryRows,
    botCountRows,
    timeSeriesRows,
    deviceRows,
    browserRows,
    osRows,
    locationRows,
    refererRows,
  ] = await Promise.all([
    prisma.$queryRaw<Array<{ scans: number; unique_scans: number }>>(Prisma.sql`
      SELECT
        COUNT(*)::int AS scans,
        COUNT(DISTINCT visitor_hash)::int AS unique_scans
      FROM qr_scan_logs
      WHERE qr_code_id = ${qrId}::uuid
        ${dateFilterSql}
        ${botFilterSql}
    `),
    prisma.$queryRaw<Array<{ bot_scans: number }>>(Prisma.sql`
      SELECT COUNT(*)::int AS bot_scans
      FROM qr_scan_logs
      WHERE qr_code_id = ${qrId}::uuid
        AND is_bot = true
        ${dateFilterSql}
    `),
    prisma.$queryRaw<Array<{ bucket: Date; scans: number; unique_scans: number }>>(Prisma.sql`
      SELECT
        date_trunc(${truncUnit}, scanned_at) AS bucket,
        COUNT(*)::int AS scans,
        COUNT(DISTINCT visitor_hash)::int AS unique_scans
      FROM qr_scan_logs
      WHERE qr_code_id = ${qrId}::uuid
        ${dateFilterSql}
        ${botFilterSql}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
    prisma.$queryRaw<Array<{ name: string; count: number }>>(Prisma.sql`
      SELECT
        COALESCE(device_type, 'unknown') AS name,
        COUNT(*)::int AS count
      FROM qr_scan_logs
      WHERE qr_code_id = ${qrId}::uuid
        ${dateFilterSql}
        ${botFilterSql}
      GROUP BY 1
      ORDER BY 2 DESC
    `),
    prisma.$queryRaw<Array<{ name: string; count: number }>>(Prisma.sql`
      SELECT
        COALESCE(browser_name, 'Unknown') AS name,
        COUNT(*)::int AS count
      FROM qr_scan_logs
      WHERE qr_code_id = ${qrId}::uuid
        ${dateFilterSql}
        ${botFilterSql}
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 10
    `),
    prisma.$queryRaw<Array<{ name: string; count: number }>>(Prisma.sql`
      SELECT
        COALESCE(os_name, 'Unknown') AS name,
        COUNT(*)::int AS count
      FROM qr_scan_logs
      WHERE qr_code_id = ${qrId}::uuid
        ${dateFilterSql}
        ${botFilterSql}
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 10
    `),
    prisma.$queryRaw<
      Array<{ country_code: string | null; country_name: string; city: string; count: number }>
    >(Prisma.sql`
      SELECT
        country_code,
        COALESCE(country_name, 'Unknown') AS country_name,
        COALESCE(city, 'Unknown') AS city,
        COUNT(*)::int AS count
      FROM qr_scan_logs
      WHERE qr_code_id = ${qrId}::uuid
        ${dateFilterSql}
        ${botFilterSql}
      GROUP BY 1, 2, 3
      ORDER BY 4 DESC
      LIMIT 25
    `),
    prisma.$queryRaw<Array<{ name: string; count: number }>>(Prisma.sql`
      SELECT
        COALESCE(referer_domain, 'Direct Camera / App') AS name,
        COUNT(*)::int AS count
      FROM qr_scan_logs
      WHERE qr_code_id = ${qrId}::uuid
        ${dateFilterSql}
        ${botFilterSql}
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 10
    `),
  ]);

  const periodScans = summaryRows[0]?.scans ?? 0;

  return {
    qrId: qr.id,
    qrMode: qr.qrMode,
    summary: {
      allTimeTotalScans: Number(qr.totalScans),
      periodScans,
      approxUniqueScans: summaryRows[0]?.unique_scans ?? 0,
      botScansFiltered: botCountRows[0]?.bot_scans ?? 0,
      lastScannedAt: qr.lastScannedAt,
      topCountry: locationRows[0]?.country_name ?? null,
      topDevice: deviceRows[0]?.name ?? null,
    },
    timeSeries: timeSeriesRows.map((row) => ({
      bucket: row.bucket.toISOString().slice(0, 10),
      scans: row.scans,
      uniqueScans: row.unique_scans,
    })),
    devices: deviceRows.map((d) => ({
      name: d.name,
      count: d.count,
      percentage: periodScans > 0 ? Math.round((d.count / periodScans) * 100) : 0,
    })),
    browsers: browserRows.map((b) => ({
      name: b.name,
      count: b.count,
      percentage: periodScans > 0 ? Math.round((b.count / periodScans) * 100) : 0,
    })),
    operatingSystems: osRows.map((o) => ({
      name: o.name,
      count: o.count,
      percentage: periodScans > 0 ? Math.round((o.count / periodScans) * 100) : 0,
    })),
    referers: refererRows.map((r) => ({
      name: r.name,
      count: r.count,
    })),
    locations: locationRows.map((loc) => ({
      countryCode: loc.country_code,
      countryName: loc.country_name,
      city: loc.city,
      count: loc.count,
    })),
  };
}

export async function getQrScanLogs(
  userId: string,
  qrId: string,
  options: { page: number; limit: number; excludeBots: boolean }
) {
  const entitlements = await getUserEntitlements(userId);
  if (!entitlements.canAccessAnalytics) {
    throw new SubscriptionRequiredError(
      'Scan history requires an active subscription plan.'
    );
  }

  const qr = await prisma.qrCode.findFirst({
    where: { id: qrId, userId },
    select: { id: true },
  });
  if (!qr) {
    throw new NotFoundError('QR code not found');
  }

  const where: Prisma.QrScanLogWhereInput = {
    qrCodeId: qrId,
    ...(options.excludeBots ? { isBot: false } : {}),
  };

  const [total, logs] = await Promise.all([
    prisma.qrScanLog.count({ where }),
    prisma.qrScanLog.findMany({
      where,
      orderBy: { scannedAt: 'desc' },
      skip: (options.page - 1) * options.limit,
      take: options.limit,
    }),
  ]);

  return {
    items: logs.map((log) => ({
      id: String(log.id),
      scannedAt: log.scannedAt,
      destinationUrlSnapshot: log.destinationUrlSnapshot,
      deviceType: log.deviceType,
      osName: log.osName,
      browserName: log.browserName,
      countryCode: log.countryCode,
      countryName: log.countryName ?? 'Unknown',
      city: log.city ?? 'Unknown',
      refererDomain: log.refererDomain,
      isBot: log.isBot,
    })),
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / options.limit)),
    },
  };
}
