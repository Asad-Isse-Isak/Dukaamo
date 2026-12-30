import { brand } from '@dukaamo/design-tokens';
import type {
  AccessControlSummary,
  AppAudience,
  ClientApplication,
  SomaliaRegionOption,
} from '@dukaamo/types';

export const SOMALIA_REGIONS: readonly SomaliaRegionOption[] = [
  {
    code: 'BN',
    nameEn: 'Banadir',
    nameSo: 'Banaadir',
    cities: ['Mogadishu'],
  },
  {
    code: 'WO',
    nameEn: 'Woqooyi Galbeed',
    nameSo: 'Waqooyi Galbeed',
    cities: ['Hargeisa', 'Berbera', 'Gabiley'],
  },
  {
    code: 'BR',
    nameEn: 'Bari',
    nameSo: 'Bari',
    cities: ['Bosaso', 'Qardho'],
  },
  {
    code: 'NG',
    nameEn: 'Nugaal',
    nameSo: 'Nugaal',
    cities: ['Garowe', 'Burtinle'],
  },
  {
    code: 'JH',
    nameEn: 'Lower Juba',
    nameSo: 'Jubbada Hoose',
    cities: ['Kismayo', 'Afmadow'],
  },
  {
    code: 'BY',
    nameEn: 'Bay',
    nameSo: 'Baay',
    cities: ['Baidoa', 'Burhakaba'],
  },
  {
    code: 'SH',
    nameEn: 'Lower Shabelle',
    nameSo: 'Shabeellaha Hoose',
    cities: ['Merca', 'Afgooye', 'Barawe'],
  },
  {
    code: 'MU',
    nameEn: 'Mudug',
    nameSo: 'Mudug',
    cities: ['Galkayo', 'Hobyo'],
  },
] as const;

export const API_VERSION = 'v1';
export const API_PREFIX = `/api/${API_VERSION}`;

export function getAppDisplayName(audience: AppAudience): string {
  switch (audience) {
    case 'customer':
      return `${brand.name} Marketplace`;
    case 'seller':
      return `${brand.name} Seller Center`;
    case 'admin':
      return `${brand.name} Super Admin`;
    default:
      return brand.name;
  }
}

export function getClientApplicationName(client: ClientApplication): string {
  switch (client) {
    case 'marketplace-web':
      return `${brand.name} Web`;
    case 'marketplace-mobile':
      return `${brand.name} Mobile`;
    case 'admin-web':
      return `${brand.name} Super Admin`;
    default:
      return assertNever(client);
  }
}

export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${String(value)}`);
}

export function hasPermission(
  access: Pick<AccessControlSummary, 'permissions'> | null | undefined,
  permissionCode: string,
): boolean {
  if (!access) return false;
  return access.permissions.includes('*') || access.permissions.includes(permissionCode);
}

export function hasAnyPermission(
  access: Pick<AccessControlSummary, 'permissions'> | null | undefined,
  permissionCodes: readonly string[],
): boolean {
  return permissionCodes.some((code) => hasPermission(access, code));
}

export * from './i18n';
export * from '@dukaamo/design-tokens';
export type * from '@dukaamo/types';
