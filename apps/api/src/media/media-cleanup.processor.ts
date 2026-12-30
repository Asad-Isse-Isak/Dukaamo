import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';
import { BackgroundJobStatus, MediaAssetStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { signCloudinaryParams } from './cloudinary-signing.util';

export const MEDIA_CLEANUP_QUEUE = 'media-cleanup';

export type MediaCleanupJobPayload =
  | {
      taskType: 'destroy-cloudinary-asset';
      assetId: string;
      publicId: string;
      resourceType: 'image' | 'raw';
      deliveryType: 'upload' | 'authenticated';
      correlationId?: string;
    }
  | {
      taskType: 'purge-orphan-media';
      olderThanHours: number;
      correlationId?: string;
    };

@Processor(MEDIA_CLEANUP_QUEUE)
export class MediaCleanupProcessor extends WorkerHost {
  private readonly logger = new Logger(MediaCleanupProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  async process(job: Job<MediaCleanupJobPayload>): Promise<Record<string, unknown>> {
    const jobId = String(job.id ?? 'unknown');
    await this.prisma.backgroundJobRecord
      .updateMany({
        where: { queueName: MEDIA_CLEANUP_QUEUE, jobId },
        data: {
          status: BackgroundJobStatus.ACTIVE,
          attempts: job.attemptsMade + 1,
          startedAt: new Date(),
        },
      })
      .catch(() => undefined);

    try {
      const result =
        job.data.taskType === 'destroy-cloudinary-asset'
          ? await this.destroyRemoteAsset(job.data)
          : await this.purgeOrphanPendingAssets(job.data.olderThanHours);

      await this.prisma.backgroundJobRecord
        .updateMany({
          where: { queueName: MEDIA_CLEANUP_QUEUE, jobId },
          data: {
            status: BackgroundJobStatus.COMPLETED,
            result: result as Prisma.InputJsonValue,
            completedAt: new Date(),
          },
        })
        .catch(() => undefined);

      return result;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown media cleanup error';
      await this.prisma.backgroundJobRecord
        .updateMany({
          where: { queueName: MEDIA_CLEANUP_QUEUE, jobId },
          data: {
            status: BackgroundJobStatus.FAILED,
            errorMessage: reason,
          },
        })
        .catch(() => undefined);
      throw error;
    }
  }

  private async destroyRemoteAsset(
    data: Extract<MediaCleanupJobPayload, { taskType: 'destroy-cloudinary-asset' }>,
  ): Promise<Record<string, unknown>> {
    const cloudName = this.configService.get<string>('CLOUDINARY_CLOUD_NAME', '').trim();
    const apiKey = this.configService.get<string>('CLOUDINARY_API_KEY', '').trim();
    const apiSecret = this.configService.get<string>('CLOUDINARY_API_SECRET', '').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return { skipped: true, reason: 'CLOUDINARY_NOT_CONFIGURED', assetId: data.assetId };
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams(
      {
        invalidate: true,
        public_id: data.publicId,
        timestamp,
        type: data.deliveryType,
      },
      apiSecret,
    );

    const form = new URLSearchParams({
      public_id: data.publicId,
      type: data.deliveryType,
      invalidate: 'true',
      timestamp: String(timestamp),
      api_key: apiKey,
      signature,
    });

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${data.resourceType}/destroy`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      },
    );

    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    this.logger.log(
      JSON.stringify({
        event: 'cloudinary_asset_destroyed',
        assetId: data.assetId,
        status: response.status,
      }),
    );
    return { status: response.status, result: body.result ?? null };
  }

  private async purgeOrphanPendingAssets(olderThanHours: number): Promise<Record<string, unknown>> {
    const cutoff = new Date(Date.now() - Math.max(1, olderThanHours) * 3600 * 1000);
    // Security invariant: never purge KYC_DOCUMENT / private assets linked to verification docs
    const updated = await this.prisma.mediaAsset.updateMany({
      where: {
        status: MediaAssetStatus.PENDING,
        createdAt: { lt: cutoff },
        documents: { none: {} },
      },
      data: {
        status: MediaAssetStatus.DELETED,
        deletedAt: new Date(),
      },
    });
    return { purgedCount: updated.count };
  }
}
