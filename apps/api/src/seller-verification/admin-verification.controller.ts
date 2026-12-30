import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PaginatedResponse, SellerApplicationDto } from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import {
  AdminListApplicationsQueryDto,
  ReviewSellerApplicationDto,
} from './dto/seller-verification.dto';
import {
  SellerVerificationService,
  type VerificationAuditMeta,
} from './seller-verification.service';

function extractAudit(req: RequestWithRbac): VerificationAuditMeta {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    actorId: req.authUser!.id,
    actorRole: req.authUser!.accountType,
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('admin-sellers')
@ApiBearerAuth()
@PortalScope('admin')
@UseGuards(AuthGuard, PoliciesGuard)
@RequirePermissions('sellers.verify')
@Controller('admin/seller-applications')
export class AdminSellerVerificationController {
  constructor(private readonly service: SellerVerificationService) {}

  @Get()
  @ApiOperation({ summary: 'List seller onboarding & verification queue (Admin Portal)' })
  listQueue(
    @Query() query: AdminListApplicationsQueryDto,
  ): Promise<PaginatedResponse<SellerApplicationDto>> {
    return this.service.adminListApplications(query);
  }

  @Get(':applicationId')
  @ApiOperation({ summary: 'Inspect seller application details, KYC metadata & history' })
  getOne(
    @Param('applicationId', new ParseUUIDPipe()) applicationId: string,
  ): Promise<SellerApplicationDto> {
    return this.service.adminGetApplication(applicationId);
  }

  @Post(':applicationId/review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Execute seller verification decision (START_REVIEW, REQUEST_MORE_INFO, APPROVE, REJECT, SUSPEND, REINSTATE)',
  })
  review(
    @Param('applicationId', new ParseUUIDPipe()) applicationId: string,
    @Body() dto: ReviewSellerApplicationDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerApplicationDto> {
    return this.service.adminReviewApplication(applicationId, dto, extractAudit(req));
  }
}
