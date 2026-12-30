import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateRoleDto {
  @ApiProperty({ example: 'CATALOG_MODERATOR' })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{2,63}$/, {
    message: 'Role code must be uppercase alphanumeric/underscores (3-64 chars)',
  })
  code!: string;

  @ApiProperty({ example: 'Catalog Moderator' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ enum: ['PLATFORM', 'BUSINESS', 'MARKETPLACE'] })
  @IsIn(['PLATFORM', 'BUSINESS', 'MARKETPLACE'])
  scope!: 'PLATFORM' | 'BUSINESS' | 'MARKETPLACE';

  @ApiProperty({ example: ['admin_portal.access', 'products.read', 'products.moderate'] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  permissionCodes!: string[];
}

export class UpdateRolePermissionsDto {
  @ApiProperty({ example: ['admin_portal.access', 'ledger.read'] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  permissionCodes!: string[];
}

export class AssignUserRoleDto {
  @ApiProperty({ example: 'FINANCE_ADMIN' })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  roleCode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  businessId?: string;
}
