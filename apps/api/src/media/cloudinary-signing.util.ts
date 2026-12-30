import { createHash, timingSafeEqual } from 'node:crypto';

export type CloudinarySignableParams = Record<string, string | number | boolean | undefined | null>;

/**
 * Computes Cloudinary's official SHA-1 API signature over sorted parameters.
 */
export function signCloudinaryParams(params: CloudinarySignableParams, apiSecret: string): string {
  const excluded = new Set(['file', 'api_key', 'resource_type', 'signature']);
  const toSign = Object.keys(params)
    .filter((key) => {
      if (excluded.has(key)) return false;
      const val = params[key];
      return val !== undefined && val !== null && val !== '';
    })
    .sort()
    .map((key) => `${key}=${String(params[key])}`)
    .join('&');

  return createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

/**
 * Verifies Cloudinary's upload response signature (`public_id` + `version` + `apiSecret`)
 * using constant-time comparison so client confirm payloads cannot be forged.
 */
export function verifyCloudinaryUploadSignature(
  publicId: string,
  version: string,
  providedSignature: string,
  apiSecret: string,
): boolean {
  if (!/^[a-f0-9]{40}$/i.test(providedSignature)) {
    return false;
  }
  const expected = signCloudinaryParams({ public_id: publicId, version }, apiSecret);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(providedSignature.toLowerCase(), 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Builds an optimized public Cloudinary CDN URL (`f_auto,q_auto`) for verified public assets.
 */
export function buildCloudinaryPublicUrl(
  cloudName: string,
  publicId: string,
  version: string,
  resourceType: 'image' | 'raw' = 'image',
): string {
  const encodedCloud = encodeURIComponent(cloudName);
  const cleanPublicId = publicId.replace(/^\/+/, '');
  const cleanVersion = version.replace(/^v/i, '');
  if (resourceType === 'image') {
    return `https://res.cloudinary.com/${encodedCloud}/image/upload/f_auto,q_auto/v${cleanVersion}/${cleanPublicId}`;
  }
  return `https://res.cloudinary.com/${encodedCloud}/raw/upload/v${cleanVersion}/${cleanPublicId}`;
}

/**
 * Builds a short-lived signed authenticated download URL via Cloudinary's private download API.
 * Used exclusively for authorization-gated private KYC and chat assets.
 */
export function buildCloudinaryPrivateDownloadUrl(params: {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  publicId: string;
  resourceType: 'image' | 'raw';
  format?: string | null;
  expiresAtUnix: number;
  timestampUnix: number;
}): string {
  const signPayload: CloudinarySignableParams = {
    expires_at: params.expiresAtUnix,
    public_id: params.publicId,
    timestamp: params.timestampUnix,
    type: 'authenticated',
    ...(params.format ? { format: params.format } : {}),
  };

  const signature = signCloudinaryParams(signPayload, params.apiSecret);
  const query = new URLSearchParams({
    api_key: params.apiKey,
    expires_at: String(params.expiresAtUnix),
    public_id: params.publicId,
    timestamp: String(params.timestampUnix),
    type: 'authenticated',
    signature,
    ...(params.format ? { format: params.format } : {}),
  });

  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(params.cloudName)}/${params.resourceType}/download?${query.toString()}`;
}
