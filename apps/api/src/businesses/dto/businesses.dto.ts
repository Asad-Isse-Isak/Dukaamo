import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,118}[a-z0-9]$/;
const PUBLIC_ASSET_KEY_PATTERN = /^[a-zA-Z0-9/_.-]{3,255}$/;
const TIME_HHMM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class BusinessDayHoursDto {
  @ApiProperty({ example: '08:00' })
  @IsString()
  @Matches(TIME_HHMM_PATTERN, { message: 'open time must use HH:MM 24h format' })
  open!: string;

  @ApiProperty({ example: '21:00' })
  @IsString()
  @Matches(TIME_HHMM_PATTERN, { message: 'close time must use HH:MM 24h format' })
  close!: string;

  @ApiProperty({ example: false })
  @IsBoolean()
  closed!: boolean;
}

export class BusinessOperatingHoursDto {
  @ApiPropertyOptional({ type: BusinessDayHoursDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessDayHoursDto)
  mon?: BusinessDayHoursDto;

  @ApiPropertyOptional({ type: BusinessDayHoursDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessDayHoursDto)
  tue?: BusinessDayHoursDto;

  @ApiPropertyOptional({ type: BusinessDayHoursDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessDayHoursDto)
  wed?: BusinessDayHoursDto;

  @ApiPropertyOptional({ type: BusinessDayHoursDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessDayHoursDto)
  thu?: BusinessDayHoursDto;

  @ApiPropertyOptional({ type: BusinessDayHoursDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessDayHoursDto)
  fri?: BusinessDayHoursDto;

  @ApiPropertyOptional({ type: BusinessDayHoursDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessDayHoursDto)
  sat?: BusinessDayHoursDto;

  @ApiPropertyOptional({ type: BusinessDayHoursDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessDayHoursDto)
  sun?: BusinessDayHoursDto;
}

export class UpsertShopProfileDto {
  @ApiProperty({ example: 'Banadir Wholesale Mart', minLength: 2, maxLength: 120 })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName!: string;

  @ApiPropertyOptional({ example: 'banadir-wholesale-mart', maxLength: 120 })
  @IsOptional()
  @IsString()
  @Matches(SLUG_PATTERN, { message: 'slug must contain lowercase letters, numbers, and hyphens only' })
  slug?: string;

  @ApiPropertyOptional({ example: 'Bulk electronics & household goods in Mogadishu', maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  tagline?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ example: 'shops/logos/banadir-logo.png', maxLength: 255 })
  @IsOptional()
  @IsString()
  @Matches(PUBLIC_ASSET_KEY_PATTERN, { message: 'logoAssetKey must be a safe storage key' })
  logoAssetKey?: string;

  @ApiPropertyOptional({ example: 'shops/banners/banadir-banner.jpg', maxLength: 255 })
  @IsOptional()
  @IsString()
  @Matches(PUBLIC_ASSET_KEY_PATTERN, { message: 'bannerAssetKey must be a safe storage key' })
  bannerAssetKey?: string;

  @ApiProperty({ example: 'Banadir', minLength: 2, maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  region!: string;

  @ApiProperty({ example: 'Mogadishu', minLength: 2, maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city!: string;

  @ApiPropertyOptional({ example: 'Hodan', maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  district?: string;

  @ApiProperty({ example: 'Maka Al Mukarama Rd, Block 4', minLength: 3, maxLength: 255 })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  addressLine!: string;

  @ApiPropertyOptional({ type: BusinessOperatingHoursDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => BusinessOperatingHoursDto)
  operatingHours?: BusinessOperatingHoursDto;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  returnPolicy?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  shippingPolicy?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  supportsRetail?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  supportsWholesale?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class UpsertRestaurantProfileDto {
  @ApiProperty({ example: 'Hargeisa Grill Kitchen', minLength: 2, maxLength: 120 })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName!: string;

  @ApiPropertyOptional({ example: 'hargeisa-grill-kitchen', maxLength: 120 })
  @IsOptional()
  @IsString()
  @Matches(SLUG_PATTERN, { message: 'slug must contain lowercase letters, numbers, and hyphens only' })
  slug?: string;

  @ApiProperty({ example: 'Somali Traditional & Grill', minLength: 2, maxLength: 100 })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  cuisineType!: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ example: 'restaurants/logos/grill.png', maxLength: 255 })
  @IsOptional()
  @IsString()
  @Matches(PUBLIC_ASSET_KEY_PATTERN, { message: 'logoAssetKey must be a safe storage key' })
  logoAssetKey?: string;

  @ApiPropertyOptional({ example: 'restaurants/banners/grill.jpg', maxLength: 255 })
  @IsOptional()
  @IsString()
  @Matches(PUBLIC_ASSET_KEY_PATTERN, { message: 'bannerAssetKey must be a safe storage key' })
  bannerAssetKey?: string;

  @ApiProperty({ example: 'Woqooyi Galbeed', minLength: 2, maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  region!: string;

  @ApiProperty({ example: 'Hargeisa', minLength: 2, maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city!: string;

  @ApiPropertyOptional({ example: '26 June', maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  district?: string;

  @ApiProperty({ example: 'Independence Ave 12', minLength: 3, maxLength: 255 })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  addressLine!: string;

  @ApiPropertyOptional({ type: BusinessOperatingHoursDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => BusinessOperatingHoursDto)
  operatingHours?: BusinessOperatingHoursDto;

  @ApiPropertyOptional({ default: 0, minimum: 0, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  minOrderUsd?: number;

  @ApiPropertyOptional({ default: 30, minimum: 5, maximum: 240 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  prepTimeMinutes?: number;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  deliveryFeeNote?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isAcceptingOrders?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  dineInAvailable?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  takeawayAvailable?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  deliveryAvailable?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class PublicShopsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  wholesaleOnly?: boolean;
}

export class PublicRestaurantsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  cuisine?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;
}

export class AdminListBusinessesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED'],
  })
  @IsOptional()
  @IsIn([
    'DRAFT',
    'SUBMITTED',
    'UNDER_REVIEW',
    'MORE_INFO_REQUIRED',
    'APPROVED',
    'REJECTED',
    'SUSPENDED',
  ])
  verificationStatus?:
    | 'DRAFT'
    | 'SUBMITTED'
    | 'UNDER_REVIEW'
    | 'MORE_INFO_REQUIRED'
    | 'APPROVED'
    | 'REJECTED'
    | 'SUSPENDED';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  isPubliclyActive?: boolean;
}

export class AdminUpdateBusinessVisibilityDto {
  @ApiProperty()
  @IsBoolean()
  isPubliclyActive!: boolean;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
