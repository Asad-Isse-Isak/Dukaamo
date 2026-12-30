import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PaginatedResponse, PlatformInfoResponse, PublicFeatureFlag } from '@dukaamo/types';
import { PaginationQueryDto } from '../common/pagination.dto';
import { PlatformService } from './platform.service';

@ApiTags('platform')
@Controller('platform')
export class PlatformController {
  constructor(private readonly platformService: PlatformService) {}

  @Get('info')
  @ApiOperation({ summary: 'Get public platform metadata and feature flags' })
  @ApiOkResponse({ description: 'Public platform metadata' })
  getPublicInfo(): Promise<PlatformInfoResponse> {
    return this.platformService.getPublicInfo();
  }

  @Get('flags')
  @ApiOperation({ summary: 'List paginated public feature flags' })
  @ApiOkResponse({ description: 'Paginated feature flags' })
  listFeatureFlags(
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponse<PublicFeatureFlag>> {
    return this.platformService.listFeatureFlags(query);
  }
}
