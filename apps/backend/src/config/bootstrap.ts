import bcrypt from 'bcryptjs';
import { prisma } from './prisma';
import { env } from './env';

const BCRYPT_ROUNDS = 12;

export const DEFAULT_SEEDED_PLANS = [
  {
    slug: 'free',
    name: 'Free',
    description: 'Unlimited Static QRs and up to 10 Free Dynamic QRs.',
    priceInrPaise: 0,
    durationDays: 36500,
    maxDynamicQrs: 10,
    analyticsEnabled: false,
    badgeText: null,
    sortOrder: 0,
    featuresJson: {
      customSlugEnabled: false,
      bulkEnabled: false,
      advancedQrFeatures: true,
      brandPresetsEnabled: true,
    },
  },
  {
    slug: 'monthly',
    name: 'Pro Monthly',
    description: 'Unlimited Dynamic QRs, full analytics, custom slugs, and bulk tools.',
    priceInrPaise: 9900,
    durationDays: 30,
    maxDynamicQrs: null,
    analyticsEnabled: true,
    badgeText: 'Flexible',
    sortOrder: 1,
    featuresJson: {
      customSlugEnabled: true,
      bulkEnabled: true,
      advancedQrFeatures: true,
      brandPresetsEnabled: true,
    },
  },
  {
    slug: 'half-yearly',
    name: 'Pro 6 Months',
    description: '6 months of unlimited Dynamic QRs, analytics, and all pro features.',
    priceInrPaise: 34900,
    durationDays: 180,
    maxDynamicQrs: null,
    analyticsEnabled: true,
    badgeText: 'Save 41%',
    sortOrder: 2,
    featuresJson: {
      customSlugEnabled: true,
      bulkEnabled: true,
      advancedQrFeatures: true,
      brandPresetsEnabled: true,
    },
  },
  {
    slug: 'yearly',
    name: 'Pro Yearly',
    description: 'Full year of unlimited Dynamic QRs, analytics, and priority features.',
    priceInrPaise: 59900,
    durationDays: 365,
    maxDynamicQrs: null,
    analyticsEnabled: true,
    badgeText: 'Best Value',
    sortOrder: 3,
    featuresJson: {
      customSlugEnabled: true,
      bulkEnabled: true,
      advancedQrFeatures: true,
      brandPresetsEnabled: true,
    },
  },
];

export async function ensurePlatformDefaults(): Promise<void> {
  await prisma.billingSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      freeDynamicQrLimit: 10,
      perQrUnlockPricePaise: 900,
      currency: 'INR',
    },
  });

  // Only create default plans if they do not exist yet, preserving Admin dynamic edits
  for (const plan of DEFAULT_SEEDED_PLANS) {
    const existing = await prisma.subscriptionPlan.findUnique({
      where: { slug: plan.slug },
      select: { id: true },
    });
    if (!existing) {
      await prisma.subscriptionPlan.create({
        data: {
          slug: plan.slug,
          name: plan.name,
          description: plan.description,
          priceInrPaise: plan.priceInrPaise,
          durationDays: plan.durationDays,
          maxDynamicQrs: plan.maxDynamicQrs,
          analyticsEnabled: plan.analyticsEnabled,
          badgeText: plan.badgeText,
          sortOrder: plan.sortOrder,
          featuresJson: plan.featuresJson,
          isActive: true,
          isArchived: false,
        },
      });
    }
  }
}

export async function bootstrapAdminFromEnv(
  overrideEmail?: string,
  overridePassword?: string
): Promise<void> {
  const email = (overrideEmail ?? env.ADMIN_EMAIL).trim().toLowerCase();
  const password = overridePassword ?? env.ADMIN_PASSWORD;

  if (!email || !password) {
    return;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        role: 'ADMIN',
        passwordHash,
        isActive: true,
        emailVerified: true,
        authProvider: existing.googleId ? 'HYBRID' : existing.authProvider === 'GOOGLE' ? 'HYBRID' : 'LOCAL',
      },
    });
  } else {
    await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: 'Platform Admin',
        role: 'ADMIN',
        isActive: true,
        emailVerified: true,
        authProvider: 'LOCAL',
      },
    });
  }

  console.log(`Admin account synchronized from environment for ${email}`);
}

export async function runStartupBootstrap(): Promise<void> {
  await ensurePlatformDefaults();
  await bootstrapAdminFromEnv();
}
