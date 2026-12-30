import { MediaAccessMode, MediaAssetStatus } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

export async function resolvePublicMediaUrls(
  prisma: PrismaService,
  assetKeys: readonly (string | null | undefined)[],
): Promise<Map<string, string>> {
  const keys = [...new Set(assetKeys.filter((key): key is string => Boolean(key)))];
  if (keys.length === 0) return new Map();

  const assets = await prisma.mediaAsset.findMany({
    where: {
      assetKey: { in: keys },
      accessMode: MediaAccessMode.PUBLIC,
      status: MediaAssetStatus.READY,
      deletedAt: null,
    },
    select: { assetKey: true, secureUrl: true },
  });

  return new Map(
    assets.flatMap((asset) => (asset.secureUrl ? [[asset.assetKey, asset.secureUrl] as const] : [])),
  );
}
