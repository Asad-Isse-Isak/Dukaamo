import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { WishlistDto } from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PublicResponseCache } from '../common/response-cache.service';
import { RequirePermissions, PoliciesGuard, type RequestWithRbac } from '../rbac/policies.guard';
import { AddWishlistItemDto } from './dto/wishlist.dto';
import { WishlistService } from './wishlist.service';

@ApiTags('wishlist')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('wishlist')
export class WishlistController {
  constructor(
    private readonly service: WishlistService,
    private readonly cache: PublicResponseCache,
  ) {}

  private cacheKey(userId: string): string {
    return `wishlist:${userId}`;
  }

  @Get()
  @RequirePermissions('wishlist.manage')
  @ApiOperation({ summary: 'Fetch the authenticated user wishlist' })
  get(@Req() req: RequestWithRbac): Promise<WishlistDto> {
    const userId = req.authUser!.id;
    return this.cache.getOrSet(this.cacheKey(userId), 30, () => this.service.getWishlist(userId));
  }

  @Post('items')
  @RequirePermissions('wishlist.manage')
  @ApiOperation({ summary: 'Save a published product to the wishlist (idempotent)' })
  async add(@Body() dto: AddWishlistItemDto, @Req() req: RequestWithRbac): Promise<WishlistDto> {
    const userId = req.authUser!.id;
    const wishlist = await this.service.addItem(userId, dto);
    this.cache.set(this.cacheKey(userId), wishlist, 30);
    return wishlist;
  }

  @Delete('items/:itemId')
  @RequirePermissions('wishlist.manage')
  @ApiOperation({ summary: 'Remove an owned wishlist item' })
  async remove(
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
    @Req() req: RequestWithRbac,
  ): Promise<WishlistDto> {
    const userId = req.authUser!.id;
    const wishlist = await this.service.removeItem(userId, itemId);
    this.cache.set(this.cacheKey(userId), wishlist, 30);
    return wishlist;
  }
}
