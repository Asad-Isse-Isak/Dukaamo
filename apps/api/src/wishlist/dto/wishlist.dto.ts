import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class AddWishlistItemDto {
  @ApiProperty({ description: 'Published product to save to the wishlist' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ description: 'Optional variant id when the product has variants' })
  @IsOptional()
  @IsUUID()
  variantId?: string;
}
