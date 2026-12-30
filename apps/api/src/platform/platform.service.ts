import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PaginatedResponse, PlatformInfoResponse, PublicFeatureFlag } from '@dukaamo/types';
import { Prisma } from '@prisma/client';
import { buildPaginationMeta, type PaginationQueryDto } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async getPublicInfo(): Promise<PlatformInfoResponse> {
    let featureFlags: PublicFeatureFlag[] = [];
    try {
      featureFlags = await this.prisma.featureFlag.findMany({
        select: { key: true, enabled: true, description: true },
        orderBy: { key: 'asc' },
      });
    } catch {
      featureFlags = [];
    }

    return {
      service: 'dukaamo-api',
      apiVersion: 'v1',
      environment: this.configService.get<string>('NODE_ENV', 'development'),
      locales: ['en', 'so'],
      defaultCurrency: 'USD',
      featureFlags,
      timestamp: new Date().toISOString(),
    };
  }

  async listFeatureFlags(query: PaginationQueryDto): Promise<PaginatedResponse<PublicFeatureFlag>> {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.featureFlag.findMany({
        select: { key: true, enabled: true, description: true },
        orderBy: { key: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.featureFlag.count(),
    ]);

    return {
      items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async recordAuditLog(input: {
    actorId?: string;
    actorRole?: string;
    action: string;
    resource: string;
    resourceId?: string;
    beforeState?: unknown;
    afterState?: unknown;
    ipAddress?: string;
    userAgent?: string;
    correlationId?: string;
  }): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: input.action,
        resource: input.resource,
        resourceId: input.resourceId,
        beforeState: input.beforeState as Prisma.InputJsonValue | undefined,
        afterState: input.afterState as Prisma.InputJsonValue | undefined,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        correlationId: input.correlationId,
      },
    });
  }
}
