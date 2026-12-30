import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export const CART_CHANNELS = ['retail', 'wholesale'] as const;
export type CartChannelValue = (typeof CART_CHANNELS)[number];

export class AddCartItemDto {
  @ApiProperty({ description: 'Published product to add to the cart' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ description: 'Optional variant id when the product has variants' })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({
    enum: CART_CHANNELS,
    description: 'Purchase channel. Defaults to retail, or wholesale for wholesale-only products.',
  })
  @IsOptional()
  @IsIn(CART_CHANNELS)
  channel?: CartChannelValue;

  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: 1000000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity?: number;
}

export class UpdateCartItemDto {
  @ApiProperty({ example: 2, minimum: 1, maximum: 1000000 })
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity!: number;
}
