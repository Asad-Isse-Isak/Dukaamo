import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  MediaAccessUrlResponse,
  MediaAssetDto,
  MediaConfigStatusDto,
  PaginatedResponse,
  UploadSignatureResponse,
} from '@dukaamo/types';
import { AuthGuard } from '../auth/auth.guard';
import { PoliciesGuard, type RequestWithRbac } from '../rbac/policies.guard';
import {
  ConfirmMediaUploadDto,
  CreateUploadSignatureDto,
  ListMediaAssetsQueryDto,
} from './dto/media.dto';
import { type MediaActorContext, MediaService } from './media.service';

function extractActor(req: RequestWithRbac): MediaActorContext {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    userId: req.authUser!.id,
    accountType: req.authUser!.accountType,
    portal: req.authPortal ?? 'marketplace',
    ability: req.ability!,
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('media')
@ApiBearerAuth()
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('media')
export class MediaController {
  constructor(private readonly service: MediaService) {}

  @Get('config-status')
  @ApiOperation({ summary: 'Check Cloudinary configuration readiness and file size limits' })
  getConfigStatus(): MediaConfigStatusDto {
    return this.service.getConfigStatus();
  }

  @Post('upload-signature')
  @ApiOperation({
    summary: 'Generate a signed Cloudinary direct-upload payload with access-mode & MIME policy',
  })
  createUploadSignature(
    @Body() dto: CreateUploadSignatureDto,
    @Req() req: RequestWithRbac,
  ): Promise<UploadSignatureResponse> {
    return this.service.createUploadSignature(extractActor(req), dto);
  }

  @Post(':assetId/confirm')
  @ApiOperation({
    summary: 'Verify Cloudinary upload signature and activate uploaded MediaAsset metadata',
  })
  confirmUpload(
    @Param('assetId', new ParseUUIDPipe()) assetId: string,
    @Body() dto: ConfirmMediaUploadDto,
    @Req() req: RequestWithRbac,
  ): Promise<MediaAssetDto> {
    return this.service.confirmUpload(extractActor(req), assetId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List owned media assets for the authenticated account' })
  listMyAssets(
    @Query() query: ListMediaAssetsQueryDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaginatedResponse<MediaAssetDto>> {
    return this.service.listMyAssets(req.authUser!.id, query);
  }

  @Get(':assetId/access-url')
  @ApiOperation({
    summary: 'Retrieve public CDN URL or short-lived signed private URL (KYC / Chat)',
  })
  getAccessUrl(
    @Param('assetId', new ParseUUIDPipe()) assetId: string,
    @Req() req: RequestWithRbac,
  ): Promise<MediaAccessUrlResponse> {
    return this.service.getAccessUrl(extractActor(req), assetId);
  }

  @Delete(':assetId')
  @ApiOperation({ summary: 'Soft-delete unattached media asset and queue Cloudinary cleanup' })
  deleteAsset(
    @Param('assetId', new ParseUUIDPipe()) assetId: string,
    @Req() req: RequestWithRbac,
  ): Promise<{ deleted: true; queuedCleanup: boolean }> {
    return this.service.deleteAsset(extractActor(req), assetId);
  }
}
