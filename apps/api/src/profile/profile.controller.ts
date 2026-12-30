import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AddressDto,
  LocalizationCatalogResponse,
  UserProfileResponse,
} from '@dukaamo/types';
import { AuthGuard } from '../auth/auth.guard';
import { PublicResponseCache } from '../common/response-cache.service';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import { CreateAddressDto, UpdateAddressDto, UpdateProfileDto } from './dto/profile.dto';
import { type ProfileAuditMeta, ProfileService } from './profile.service';

function extractMeta(req: RequestWithRbac): ProfileAuditMeta {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('profile')
@Controller('profile')
export class ProfileController {
  constructor(
    private readonly profileService: ProfileService,
    private readonly cache: PublicResponseCache,
  ) {}

  @Get('localization')
  @ApiOperation({ summary: 'Get supported locales, currency, and Somalia regions/cities catalog' })
  getLocalizationCatalog(): LocalizationCatalogResponse {
    return this.profileService.getLocalizationCatalog();
  }

  @Get()
  @UseGuards(AuthGuard, PoliciesGuard)
  @RequirePermissions('profile.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile and localization preferences' })
  getProfile(@Req() req: RequestWithRbac): Promise<UserProfileResponse> {
    const userId = req.authUser!.id;
    return this.cache.getOrSet(`profile:${userId}`, 30, () =>
      this.profileService.getProfile(userId),
    );
  }

  @Patch()
  @UseGuards(AuthGuard, PoliciesGuard)
  @RequirePermissions('profile.update')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update user profile name, locale (EN/SO), city, and alert preferences' })
  async updateProfile(
    @Body() dto: UpdateProfileDto,
    @Req() req: RequestWithRbac,
  ): Promise<UserProfileResponse> {
    const userId = req.authUser!.id;
    const updated = await this.profileService.updateProfile(userId, dto, extractMeta(req));
    this.cache.set(`profile:${userId}`, updated, 30);
    return updated;
  }

  @Get('addresses')
  @UseGuards(AuthGuard, PoliciesGuard)
  @RequirePermissions('profile.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List authenticated user delivery addresses' })
  listAddresses(@Req() req: RequestWithRbac): Promise<AddressDto[]> {
    const userId = req.authUser!.id;
    return this.cache.getOrSet(`addresses:${userId}`, 30, () =>
      this.profileService.listAddresses(userId),
    );
  }

  @Post('addresses')
  @UseGuards(AuthGuard, PoliciesGuard)
  @RequirePermissions('profile.update')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a Somalia delivery address for authenticated user' })
  async createAddress(
    @Body() dto: CreateAddressDto,
    @Req() req: RequestWithRbac,
  ): Promise<AddressDto> {
    const userId = req.authUser!.id;
    const created = await this.profileService.createAddress(userId, dto);
    this.cache.delete(`addresses:${userId}`);
    return created;
  }

  @Patch('addresses/:addressId')
  @UseGuards(AuthGuard, PoliciesGuard)
  @RequirePermissions('profile.update')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update own delivery address' })
  async updateAddress(
    @Param('addressId', new ParseUUIDPipe()) addressId: string,
    @Body() dto: UpdateAddressDto,
    @Req() req: RequestWithRbac,
  ): Promise<AddressDto> {
    const userId = req.authUser!.id;
    const updated = await this.profileService.updateAddress(userId, addressId, dto);
    this.cache.delete(`addresses:${userId}`);
    return updated;
  }

  @Post('addresses/:addressId/default')
  @UseGuards(AuthGuard, PoliciesGuard)
  @RequirePermissions('profile.update')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set an owned delivery address as default' })
  async setDefaultAddress(
    @Param('addressId', new ParseUUIDPipe()) addressId: string,
    @Req() req: RequestWithRbac,
  ): Promise<AddressDto> {
    const userId = req.authUser!.id;
    const updated = await this.profileService.setDefaultAddress(userId, addressId);
    this.cache.delete(`addresses:${userId}`);
    return updated;
  }

  @Delete('addresses/:addressId')
  @UseGuards(AuthGuard, PoliciesGuard)
  @RequirePermissions('profile.update')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete own delivery address (re-promotes fallback default)' })
  async deleteAddress(
    @Param('addressId', new ParseUUIDPipe()) addressId: string,
    @Req() req: RequestWithRbac,
  ): Promise<{ deleted: true }> {
    const userId = req.authUser!.id;
    const res = await this.profileService.deleteAddress(userId, addressId);
    this.cache.delete(`addresses:${userId}`);
    return res;
  }
}
