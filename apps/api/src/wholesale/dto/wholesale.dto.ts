import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';

export const RFQ_STATUSES = [
  'OPEN',
  'QUOTED',
  'ACCEPTED',
  'DECLINED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type RfqStatusValue = (typeof RFQ_STATUSES)[number];

export const QUOTATION_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'DECLINED',
  'WITHDRAWN',
  'EXPIRED',
] as const;
export type QuotationStatusValue = (typeof QUOTATION_STATUSES)[number];

export class ProductQuoteInputDto {
  @ApiProperty({ enum: ['retail', 'wholesale'], example: 'wholesale' })
  @IsIn(['retail', 'wholesale'])
  channel!: 'retail' | 'wholesale';

  @ApiProperty({ example: 25, minimum: 1, maximum: 1000000 })
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity!: number;

  @ApiPropertyOptional({ description: 'Optional variant id when the product has variants' })
  @IsOptional()
  @IsUUID()
  variantId?: string;
}

export class SuppliersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['retail', 'wholesale'] })
  @IsOptional()
  @IsIn(['retail', 'wholesale'])
  channel?: 'retail' | 'wholesale';

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  region?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;
}

export class SupplierProductsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['retail', 'wholesale'] })
  @IsOptional()
  @IsIn(['retail', 'wholesale'])
  channel?: 'retail' | 'wholesale';
}

export class CreateRfqDto {
  @ApiProperty({ description: 'Published product the buyer is requesting a quote for' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiProperty({ example: 100, minimum: 1, maximum: 1000000 })
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity!: number;

  @ApiPropertyOptional({ example: 12.5, minimum: 0, maximum: 1000000 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  targetUnitPrice?: number;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;

  @ApiPropertyOptional({ default: 14, minimum: 1, maximum: 90 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  expiresInDays?: number;
}

export class CreateQuotationDto {
  @ApiProperty({ example: 11.5, minimum: 0, maximum: 1000000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  unitPrice!: number;

  @ApiProperty({ example: 100, minimum: 1, maximum: 1000000 })
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity!: number;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;

  @ApiPropertyOptional({ default: 7, minimum: 1, maximum: 90 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  validForDays?: number;
}

export class BuyerRfqQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: RFQ_STATUSES })
  @IsOptional()
  @IsIn(RFQ_STATUSES)
  status?: RfqStatusValue;
}

export class SupplierRfqQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: RFQ_STATUSES })
  @IsOptional()
  @IsIn(RFQ_STATUSES)
  status?: RfqStatusValue;
}

export class UpdateRfqStatusDto {
  @ApiProperty({ enum: ['CANCELLED', 'DECLINED'] })
  @IsIn(['CANCELLED', 'DECLINED'])
  status!: 'CANCELLED' | 'DECLINED';
}

export class UpdateQuotationStatusDto {
  @ApiProperty({ enum: ['ACCEPTED', 'DECLINED', 'WITHDRAWN'] })
  @IsIn(['ACCEPTED', 'DECLINED', 'WITHDRAWN'])
  status!: 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';
}
