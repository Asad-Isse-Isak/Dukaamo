import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { BusinessDocumentDto, SellerApplicationDto } from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PoliciesGuard, type RequestWithRbac } from '../rbac/policies.guard';
import {
  AttachBusinessDocumentDto,
  CreateSellerApplicationDto,
  UpdateSellerApplicationDto,
} from './dto/seller-verification.dto';
import { SellerVerificationService } from './seller-verification.service';

@ApiTags('sellers')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('sellers/applications')
export class SellerOnboardingController {
  constructor(private readonly service: SellerVerificationService) {}

  @Get()
  @ApiOperation({ summary: 'List seller onboarding applications owned by the authenticated user' })
  listMine(@Req() req: RequestWithRbac): Promise<SellerApplicationDto[]> {
    return this.service.listMyApplications(req.authUser!.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a draft seller verification application' })
  createDraft(
    @Body() dto: CreateSellerApplicationDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerApplicationDto> {
    return this.service.createDraftApplication(req.authUser!.id, dto);
  }

  @Patch(':applicationId')
  @ApiOperation({ summary: 'Update a DRAFT or MORE_INFO_REQUIRED seller application' })
  updateDraft(
    @Param('applicationId', new ParseUUIDPipe()) applicationId: string,
    @Body() dto: UpdateSellerApplicationDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerApplicationDto> {
    return this.service.updateMyApplication(req.authUser!.id, applicationId, dto);
  }

  @Post(':applicationId/documents')
  @ApiOperation({ summary: 'Attach private KYC document metadata to an application' })
  attachDocument(
    @Param('applicationId', new ParseUUIDPipe()) applicationId: string,
    @Body() dto: AttachBusinessDocumentDto,
    @Req() req: RequestWithRbac,
  ): Promise<BusinessDocumentDto> {
    return this.service.attachDocument(req.authUser!.id, applicationId, dto);
  }

  @Delete(':applicationId/documents/:documentId')
  @ApiOperation({ summary: 'Remove a draft KYC document from an application' })
  deleteDocument(
    @Param('applicationId', new ParseUUIDPipe()) applicationId: string,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @Req() req: RequestWithRbac,
  ): Promise<{ deleted: true }> {
    return this.service.deleteDocument(req.authUser!.id, applicationId, documentId);
  }

  @Post(':applicationId/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit seller application and KYC documents for admin review' })
  submit(
    @Param('applicationId', new ParseUUIDPipe()) applicationId: string,
    @Req() req: RequestWithRbac,
  ): Promise<SellerApplicationDto> {
    return this.service.submitApplication(req.authUser!.id, applicationId);
  }
}
