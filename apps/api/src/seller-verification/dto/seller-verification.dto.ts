import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsEmail,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../common/pagination.dto';

const PHONE_PATTERN = /^\+?[0-9\s()-]{7,20}$/;
const PRIVATE_ASSET_KEY_PATTERN = /^[a-zA-Z0-9/_.-]{6,255}$/;

export class CreateSellerApplicationDto {
  @ApiProperty({ example: 'Banadir Wholesale Mart', minLength: 2, maxLength: 120 })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  businessName!: string;

  @ApiProperty({ example: 'Banadir Wholesale Mart LLC', minLength: 2, maxLength: 160 })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  legalName!: string;

  @ApiProperty({ enum: ['RETAIL_SHOP', 'WHOLESALER', 'RESTAURANT', 'MULTI_CHANNEL'] })
  @IsIn(['RETAIL_SHOP', 'WHOLESALER', 'RESTAURANT', 'MULTI_CHANNEL'])
  businessType!: 'RETAIL_SHOP' | 'WHOLESALER' | 'RESTAURANT' | 'MULTI_CHANNEL';

  @ApiProperty({ example: '+252615001122' })
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'Contact phone must be valid' })
  contactPhone!: string;

  @ApiPropertyOptional({ example: 'trade@banadirmart.so' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  contactEmail?: string;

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

  @ApiPropertyOptional({ example: 'LIC-SO-2026-991', maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  taxIdOrLicenseNo?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ enum: ['WAAFIPAY', 'EVC_PLUS', 'ZAAD', 'BANK'], default: 'WAAFIPAY' })
  @IsOptional()
  @IsIn(['WAAFIPAY', 'EVC_PLUS', 'ZAAD', 'BANK'])
  payoutChannel?: 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'BANK';

  @ApiPropertyOptional({ example: '+25261***22', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  payoutAccountMasked?: string;
}

export class UpdateSellerApplicationDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  businessName?: string;

  @ApiPropertyOptional({ maxLength: 160 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  legalName?: string;

  @ApiPropertyOptional({ enum: ['RETAIL_SHOP', 'WHOLESALER', 'RESTAURANT', 'MULTI_CHANNEL'] })
  @IsOptional()
  @IsIn(['RETAIL_SHOP', 'WHOLESALER', 'RESTAURANT', 'MULTI_CHANNEL'])
  businessType?: 'RETAIL_SHOP' | 'WHOLESALER' | 'RESTAURANT' | 'MULTI_CHANNEL';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'Contact phone must be valid' })
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  contactEmail?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  region?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  district?: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  addressLine?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  taxIdOrLicenseNo?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ enum: ['WAAFIPAY', 'EVC_PLUS', 'ZAAD', 'BANK'] })
  @IsOptional()
  @IsIn(['WAAFIPAY', 'EVC_PLUS', 'ZAAD', 'BANK'])
  payoutChannel?: 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'BANK';

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  payoutAccountMasked?: string;
}

export class AttachBusinessDocumentDto {
  @ApiProperty({
    enum: [
      'NATIONAL_ID',
      'BUSINESS_LICENSE',
      'TAX_CERTIFICATE',
      'BANK_OR_MOBILE_MONEY_PROOF',
      'FOOD_SAFETY_PERMIT',
    ],
  })
  @IsIn([
    'NATIONAL_ID',
    'BUSINESS_LICENSE',
    'TAX_CERTIFICATE',
    'BANK_OR_MOBILE_MONEY_PROOF',
    'FOOD_SAFETY_PERMIT',
  ])
  documentType!:
    | 'NATIONAL_ID'
    | 'BUSINESS_LICENSE'
    | 'TAX_CERTIFICATE'
    | 'BANK_OR_MOBILE_MONEY_PROOF'
    | 'FOOD_SAFETY_PERMIT';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  mediaAssetId?: string;

  @ApiProperty({ example: 'kyc/private/seller-license-2026-001.pdf' })
  @IsString()
  @Matches(PRIVATE_ASSET_KEY_PATTERN, {
    message: 'privateAssetKey must be a safe private storage key (no public URLs)',
  })
  privateAssetKey!: string;

  @ApiProperty({ example: 'business-license.pdf', maxLength: 180 })
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  fileName!: string;

  @ApiProperty({ example: 'application/pdf' })
  @IsIn(['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
  mimeType!: string;

  @ApiProperty({ example: 245760, minimum: 1, maximum: 10485760 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_485_760)
  byteSize!: number;
}

export class AdminListApplicationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: [
      'DRAFT',
      'SUBMITTED',
      'UNDER_REVIEW',
      'MORE_INFO_REQUIRED',
      'APPROVED',
      'REJECTED',
      'SUSPENDED',
    ],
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
  status?:
    | 'DRAFT'
    | 'SUBMITTED'
    | 'UNDER_REVIEW'
    | 'MORE_INFO_REQUIRED'
    | 'APPROVED'
    | 'REJECTED'
    | 'SUSPENDED';
}

export class ReviewSellerApplicationDto {
  @ApiProperty({
    enum: ['START_REVIEW', 'REQUEST_MORE_INFO', 'APPROVE', 'REJECT', 'SUSPEND', 'REINSTATE'],
  })
  @IsIn(['START_REVIEW', 'REQUEST_MORE_INFO', 'APPROVE', 'REJECT', 'SUSPEND', 'REINSTATE'])
  decision!: 'START_REVIEW' | 'REQUEST_MORE_INFO' | 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REINSTATE';

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  rejectionReason?: string;
}
