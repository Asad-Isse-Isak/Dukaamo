import type { MediaAssetDto, MediaPurpose } from '@dukaamo/types';
import { marketplaceApi } from './auth-client';

export async function uploadFileToCloudinary(params: {
  file: File;
  purpose: MediaPurpose;
  businessId?: string;
  applicationId?: string;
}): Promise<MediaAssetDto> {
  const sig = await marketplaceApi.createMediaUploadSignature({
    purpose: params.purpose,
    businessId: params.businessId,
    applicationId: params.applicationId,
    fileName: params.file.name,
    mimeType: params.file.type || 'application/octet-stream',
    byteSize: params.file.size,
  });

  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('api_key', sig.apiKey);
  formData.append('timestamp', String(sig.timestamp));
  formData.append('signature', sig.signature);
  formData.append('folder', sig.folder);
  formData.append('public_id', sig.publicId);
  formData.append('type', sig.deliveryType);
  if (sig.resourceType === 'image' && sig.allowedFormats.length > 0) {
    formData.append('allowed_formats', sig.allowedFormats.join(','));
  }

  const uploadRes = await fetch(sig.uploadUrl, {
    method: 'POST',
    body: formData,
  });
  const uploadJson = (await uploadRes.json()) as {
    version?: string | number;
    signature?: string;
    format?: string;
    bytes?: number;
    width?: number;
    height?: number;
    error?: { message?: string };
  };

  if (!uploadRes.ok || !uploadJson.signature || !uploadJson.version) {
    throw new Error(uploadJson.error?.message ?? 'Cloudinary direct upload failed');
  }

  return marketplaceApi.confirmMediaUpload(sig.assetId, {
    cloudinaryVersion: String(uploadJson.version),
    cloudinarySignature: uploadJson.signature,
    format: uploadJson.format ?? params.file.name.split('.').pop()?.toLowerCase() ?? 'bin',
    byteSize: uploadJson.bytes ?? params.file.size,
    ...(uploadJson.width ? { width: uploadJson.width } : {}),
    ...(uploadJson.height ? { height: uploadJson.height } : {}),
  });
}
