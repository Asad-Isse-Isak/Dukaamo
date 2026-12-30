import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';

const MEDIA_PURPOSES = [
  'SHOP_LOGO',
  'SHOP_BANNER',
  'RESTAURANT_LOGO',
  'RESTAURANT_BANNER',
  'PRODUCT_IMAGE',
  'KYC_DOCUMENT',
  'CHAT_ATTACHMENT',
  'AD_CREATIVE',
  'AVATAR',
] as const;

const SAFE_FILENAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,179}$/;

export class CreateUploadSignatureDto {
  @ApiProperty({ enum: MEDIA_PURPOSES })
  @IsIn(MEDIA_PURPOSES)
  purpose!: (typeof MEDIA_PURPOSES)[number];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  businessId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  applicationId?: string;

  @ApiProperty({ example: 'business-license.pdf', maxLength: 180 })
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  @Matches(SAFE_FILENAME_PATTERN, {
    message: 'fileName must contain safe alphanumeric, dot, underscore, or hyphen characters only',
  })
  fileName!: string;

  @ApiProperty({ example: 'application/pdf' })
  @IsString()
  @MaxLength(80)
  mimeType!: string;

  @ApiProperty({ example: 245760, minimum: 1, maximum: 10485760 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_485_760)
  byteSize!: number;
}

export class ConfirmMediaUploadDto {
  @ApiProperty({ example: '1700000000', maxLength: 40 })
  @IsString()
  @Matches(/^[0-9]{1,20}$/, { message: 'cloudinaryVersion must be numeric' })
  cloudinaryVersion!: string;

  @ApiProperty({ example: 'a'.repeat(40) })
  @IsString()
  @Matches(/^[a-fA-F0-9]{40}$/, {
    message: 'cloudinarySignature must be a 40-char SHA-1 hex digest',
  })
  cloudinarySignature!: string;

  @ApiProperty({ example: 'png', maxLength: 24 })
  @IsString()
  @Matches(/^[a-zA-Z0-9]{2,12}$/)
  format!: string;

  @ApiProperty({ example: 245760, minimum: 1, maximum: 10485760 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_485_760)
  byteSize!: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 12000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12000)
  width?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 12000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12000)
  height?: number;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  secureUrl?: string;
}

export class ListMediaAssetsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: MEDIA_PURPOSES })
  @IsOptional()
  @IsIn(MEDIA_PURPOSES)
  purpose?: (typeof MEDIA_PURPOSES)[number];

  @ApiPropertyOptional({ enum: ['PENDING', 'READY', 'DELETED'] })
  @IsOptional()
  @IsIn(['PENDING', 'READY', 'DELETED'])
  status?: 'PENDING' | 'READY' | 'DELETED';
}
