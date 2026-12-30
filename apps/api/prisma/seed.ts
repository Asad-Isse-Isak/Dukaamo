import { join } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { PrismaClient, RoleScope, UserAccountType, UserStatus } from '@prisma/client';
import { hashPassword } from '../src/auth/crypto.util';
import { SYSTEM_PERMISSIONS, SYSTEM_ROLES } from '../src/rbac/rbac.constants';
import { seedCommerce, seedPlatformAdmin } from './seed-commerce';
import { mark, startRun } from './seed-progress';

loadDotenv({ path: [join(__dirname, '../.env'), join(__dirname, '../../../.env')] });

startRun();

// The transaction pooler (6543, `?pgbouncer=true`) recycles connections after every transaction
// and is far less prone to the long-lived idle-session stalls we saw on the session pooler.
const baseSeedUrl = process.env.DATABASE_URL?.trim() || process.env.DIRECT_URL;
// A dropped/stalled socket (network blip, host sleep, pooler recycle) would otherwise hang a
// query indefinitely. A bounded socket timeout makes it fail fast so the idempotent seed can
// simply be re-run.
const seedDatabaseUrl = baseSeedUrl
  ? `${baseSeedUrl}${baseSeedUrl.includes('?') ? '&' : '?'}connect_timeout=20&socket_timeout=45&pool_timeout=30`
  : undefined;

const prisma = new PrismaClient({
  ...(seedDatabaseUrl ? { datasources: { db: { url: seedDatabaseUrl } } } : {}),
});

const PLATFORM_ADMIN = {
  email: 'asadisse12@gmail.com',
  password: 'Hooyo@mcn123',
  fullName: 'DUKAAMO Super Admin',
};

const SEED_COMMERCE =
  (process.env.SEED_COMMERCE ?? 'true').toLowerCase() !== 'false';

const BASELINE_CATEGORIES: Array<{
  slug: string;
  nameEn: string;
  nameSo: string;
  sortOrder: number;
  children?: Array<{ slug: string; nameEn: string; nameSo: string; sortOrder: number }>;
}> = [
  {
    slug: 'groceries-and-staples',
    nameEn: 'Groceries & Staples',
    nameSo: 'Cuntooyinka & Alaabta Guriga',
    sortOrder: 1,
    children: [
      { slug: 'rice-and-grains', nameEn: 'Rice & Grains', nameSo: 'Bariis & Hadhuudh', sortOrder: 1 },
      { slug: 'cooking-oil-and-ghee', nameEn: 'Cooking Oil & Ghee', nameSo: 'Saliid & Subag', sortOrder: 2 },
      { slug: 'flour-and-baking', nameEn: 'Flour & Baking', nameSo: 'Buri & Waxyaabaha Dubista', sortOrder: 3 },
      { slug: 'sugar-and-spices', nameEn: 'Sugar & Spices', nameSo: 'Sonkor & Xawaash', sortOrder: 4 },
    ],
  },
  {
    slug: 'beverages',
    nameEn: 'Beverages',
    nameSo: 'Cabbitaannada',
    sortOrder: 2,
    children: [
      { slug: 'soft-drinks-and-water', nameEn: 'Soft Drinks & Water', nameSo: 'Cabitaan Fudud & Biyo', sortOrder: 1 },
      { slug: 'tea-and-coffee', nameEn: 'Tea & Coffee', nameSo: 'Shaah & Qaxwo', sortOrder: 2 },
      { slug: 'juices', nameEn: 'Juices', nameSo: 'Casiir', sortOrder: 3 },
    ],
  },
  {
    slug: 'household-and-cleaning',
    nameEn: 'Household & Cleaning',
    nameSo: 'Guriga & Nadiifinta',
    sortOrder: 3,
    children: [
      { slug: 'detergents', nameEn: 'Detergents', nameSo: 'Wax lagu dhaqo', sortOrder: 1 },
      { slug: 'kitchenware', nameEn: 'Kitchenware', nameSo: 'Alaabta Jikada', sortOrder: 2 },
    ],
  },
  {
    slug: 'personal-care',
    nameEn: 'Personal Care',
    nameSo: 'Daryeelka Qofka',
    sortOrder: 4,
    children: [
      { slug: 'soap-and-hygiene', nameEn: 'Soap & Hygiene', nameSo: 'Saabuun & Nadaafad', sortOrder: 1 },
      { slug: 'skin-and-hair-care', nameEn: 'Skin & Hair Care', nameSo: 'Daryeelka Maqaarka & Timaha', sortOrder: 2 },
    ],
  },
  {
    slug: 'electronics-and-mobile',
    nameEn: 'Electronics & Mobile',
    nameSo: 'Elektroonik & Mobilka',
    sortOrder: 5,
    children: [
      { slug: 'mobile-phones', nameEn: 'Mobile Phones', nameSo: 'Telefoonnada', sortOrder: 1 },
      { slug: 'phone-accessories', nameEn: 'Phone Accessories', nameSo: 'Qalabka Telefoonka', sortOrder: 2 },
      { slug: 'solar-and-power', nameEn: 'Solar & Power', nameSo: 'Qorrax & Koronto', sortOrder: 3 },
    ],
  },
  {
    slug: 'building-and-hardware',
    nameEn: 'Building & Hardware',
    nameSo: 'Dhismaha & Qalabka',
    sortOrder: 6,
    children: [
      { slug: 'cement-and-construction', nameEn: 'Cement & Construction', nameSo: 'Sibidh & Dhismo', sortOrder: 1 },
      { slug: 'tools', nameEn: 'Tools', nameSo: 'Qalabka Shaqada', sortOrder: 2 },
    ],
  },
  {
    slug: 'clothing-and-textiles',
    nameEn: 'Clothing & Textiles',
    nameSo: 'Dharka & Maraakiibta',
    sortOrder: 7,
    children: [
      { slug: 'mens-clothing', nameEn: "Men's Clothing", nameSo: 'Dharka Ragga', sortOrder: 1 },
      { slug: 'womens-clothing', nameEn: "Women's Clothing", nameSo: 'Dharka Dumarka', sortOrder: 2 },
      { slug: 'fabrics', nameEn: 'Fabrics', nameSo: 'Dhar Dhaxal ah', sortOrder: 3 },
    ],
  },
];

const BASELINE_BRANDS: Array<{ slug: string; name: string }> = [
  { slug: 'banadir-foods', name: 'Banadir Foods' },
  { slug: 'juba-trading', name: 'Juba Trading' },
  { slug: 'shabelle-imports', name: 'Shabelle Imports' },
  { slug: 'hargeisa-mills', name: 'Hargeisa Mills' },
  { slug: 'mogadishu-solar', name: 'Mogadishu Solar' },
];

async function seedCatalogTaxonomy(): Promise<void> {
  for (const parent of BASELINE_CATEGORIES) {
    const parentRecord = await prisma.category.upsert({
      where: { slug: parent.slug },
      update: { nameEn: parent.nameEn, nameSo: parent.nameSo, sortOrder: parent.sortOrder },
      create: {
        slug: parent.slug,
        nameEn: parent.nameEn,
        nameSo: parent.nameSo,
        sortOrder: parent.sortOrder,
        isActive: true,
        description: `Baseline marketplace category: ${parent.nameEn}`,
      },
    });

    for (const child of parent.children ?? []) {
      await prisma.category.upsert({
        where: { slug: child.slug },
        update: {
          nameEn: child.nameEn,
          nameSo: child.nameSo,
          sortOrder: child.sortOrder,
          parentId: parentRecord.id,
        },
        create: {
          slug: child.slug,
          nameEn: child.nameEn,
          nameSo: child.nameSo,
          sortOrder: child.sortOrder,
          isActive: true,
          parentId: parentRecord.id,
        },
      });
    }
  }

  for (const brand of BASELINE_BRANDS) {
    await prisma.brand.upsert({
      where: { slug: brand.slug },
      update: { name: brand.name },
      create: { slug: brand.slug, name: brand.name, isActive: true },
    });
  }
}

async function main() {
  mark('main:start');
  await prisma.platformSetting.upsert({
    where: { key: 'marketplace.default_currency' },
    update: { value: 'USD', isPublic: true },
    create: {
      key: 'marketplace.default_currency',
      value: 'USD',
      isPublic: true,
      description: 'Default display and settlement currency',
    },
  });

  await prisma.platformSetting.upsert({
    where: { key: 'marketplace.supported_locales' },
    update: { value: ['en', 'so'], isPublic: true },
    create: {
      key: 'marketplace.supported_locales',
      value: ['en', 'so'],
      isPublic: true,
      description: 'Supported customer-facing languages',
    },
  });

  const defaultFlags = [
    { key: 'commerce.retail', enabled: true, description: 'Retail marketplace channel' },
    { key: 'commerce.wholesale', enabled: true, description: 'Wholesale MOQ and RFQ channel' },
    { key: 'commerce.restaurants', enabled: true, description: 'Restaurant & food channel' },
    { key: 'growth.sponsored_placements', enabled: true, description: 'Admin-controlled sponsored placements' },
  ];

  for (const flag of defaultFlags) {
    await prisma.featureFlag.upsert({
      where: { key: flag.key },
      update: { enabled: flag.enabled, description: flag.description },
      create: flag,
    });
  }

  await seedCatalogTaxonomy();
  mark('taxonomy done');

  await prisma.permission.createMany({
    data: SYSTEM_PERMISSIONS.map((perm) => ({
      code: perm.code,
      resource: perm.resource,
      action: perm.action,
      description: perm.description,
    })),
    skipDuplicates: true,
  });

  const allPerms = await prisma.permission.findMany();
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));
  mark(`permissions done (${allPerms.length})`);

  for (const roleDef of SYSTEM_ROLES) {
    const role = await prisma.role.upsert({
      where: { code: roleDef.code },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        scope: roleDef.scope as RoleScope,
        isSystem: true,
      },
      create: {
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        scope: roleDef.scope as RoleScope,
        isSystem: true,
      },
    });

    const grantRows = roleDef.permissions
      .map((permCode) => permByCode.get(permCode))
      .filter((permissionId): permissionId is string => Boolean(permissionId))
      .map((permissionId) => ({ roleId: role.id, permissionId }));
    if (grantRows.length > 0) {
      await prisma.rolePermission.createMany({ data: grantRows, skipDuplicates: true });
    }
    mark(`role done: ${roleDef.code} (${roleDef.permissions.length} perms)`);
  }

  mark('admin:start');
  await seedPlatformAdmin(prisma, PLATFORM_ADMIN);
  mark('admin done');

  const adminEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (adminEmail && adminPassword && adminPassword.length >= 12 && adminEmail !== PLATFORM_ADMIN.email) {
    let admin = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!admin) {
      const passwordHash = await hashPassword(adminPassword);
      admin = await prisma.user.create({
        data: {
          fullName: 'DUKAAMO Super Admin',
          email: adminEmail,
          passwordHash,
          accountType: UserAccountType.ADMIN,
          status: UserStatus.ACTIVE,
          locale: 'en',
          emailVerifiedAt: new Date(),
          mfaEnabled: false,
        },
      });
    }

    const superAdminRole = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
    if (superAdminRole) {
      const existingRole = await prisma.userRole.findFirst({
        where: { userId: admin.id, roleId: superAdminRole.id, businessId: null },
      });
      if (!existingRole) {
        await prisma.userRole.create({
          data: {
            userId: admin.id,
            roleId: superAdminRole.id,
            businessId: null,
            assignedBy: admin.id,
          },
        });
      }
    }
  }

  if (SEED_COMMERCE) {
    mark('commerce:start');
    await seedCommerce(prisma);
    mark('commerce done');
  }
  mark('main:done');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
