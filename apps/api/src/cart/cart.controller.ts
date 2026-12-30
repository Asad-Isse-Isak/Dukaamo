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
import type { CartDto } from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PublicResponseCache } from '../common/response-cache.service';
import { RequirePermissions, PoliciesGuard, type RequestWithRbac } from '../rbac/policies.guard';
import { CartService } from './cart.service';
import { AddCartItemDto, UpdateCartItemDto } from './dto/cart.dto';

@ApiTags('cart')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('cart')
export class CartController {
  constructor(
    private readonly service: CartService,
    private readonly cache: PublicResponseCache,
  ) {}

  private cacheKey(userId: string): string {
    return `cart:${userId}`;
  }

  @Get()
  @RequirePermissions('cart.manage')
  @ApiOperation({ summary: 'Fetch the authenticated user cart with server-recalculated totals' })
  get(@Req() req: RequestWithRbac): Promise<CartDto> {
    const userId = req.authUser!.id;
    return this.cache.getOrSet(this.cacheKey(userId), 30, () => this.service.getCart(userId));
  }

  @Post('items')
  @RequirePermissions('cart.manage')
  @ApiOperation({ summary: 'Add a product to the cart (server validates price, MOQ and stock)' })
  async add(@Body() dto: AddCartItemDto, @Req() req: RequestWithRbac): Promise<CartDto> {
    const userId = req.authUser!.id;
    const cart = await this.service.addItem(userId, dto);
    this.cache.set(this.cacheKey(userId), cart, 30);
    return cart;
  }

  @Patch('items/:itemId')
  @RequirePermissions('cart.manage')
  @ApiOperation({ summary: 'Update the quantity of an owned cart item (re-validated server-side)' })
  async update(
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
    @Body() dto: UpdateCartItemDto,
    @Req() req: RequestWithRbac,
  ): Promise<CartDto> {
    const userId = req.authUser!.id;
    const cart = await this.service.updateItem(userId, itemId, dto);
    this.cache.set(this.cacheKey(userId), cart, 30);
    return cart;
  }

  @Delete('items/:itemId')
  @RequirePermissions('cart.manage')
  @ApiOperation({ summary: 'Remove an owned cart item' })
  async remove(
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
    @Req() req: RequestWithRbac,
  ): Promise<CartDto> {
    const userId = req.authUser!.id;
    const cart = await this.service.removeItem(userId, itemId);
    this.cache.set(this.cacheKey(userId), cart, 30);
    return cart;
  }

  @Delete()
  @RequirePermissions('cart.manage')
  @ApiOperation({ summary: 'Clear all items from the cart' })
  async clear(@Req() req: RequestWithRbac): Promise<CartDto> {
    const userId = req.authUser!.id;
    const cart = await this.service.clearCart(userId);
    this.cache.set(this.cacheKey(userId), cart, 30);
    return cart;
  }
}
