import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const PASSWORD_COMPLEXITY = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/;
const PHONE_PATTERN = /^\+?[0-9\s()-]{7,20}$/;

export class RegisterDto {
  @ApiProperty({ example: 'Hodan Warsame', minLength: 2, maxLength: 120 })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiPropertyOptional({ example: 'hodan@example.so' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ example: '+252615001122' })
  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'Phone number must be valid' })
  phone?: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @Matches(PASSWORD_COMPLEXITY, {
    message: 'Password must be 8-128 chars and include uppercase, lowercase, and a number',
  })
  password!: string;

  @ApiPropertyOptional({ enum: ['CUSTOMER', 'SELLER'], default: 'CUSTOMER' })
  @IsOptional()
  @IsIn(['CUSTOMER', 'SELLER'])
  accountType?: 'CUSTOMER' | 'SELLER';

  @ApiPropertyOptional({ enum: ['en', 'so'], default: 'en' })
  @IsOptional()
  @IsIn(['en', 'so'])
  locale?: 'en' | 'so';

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;

  @ApiPropertyOptional({ enum: ['marketplace-web', 'marketplace-mobile'] })
  @IsOptional()
  @IsIn(['marketplace-web', 'marketplace-mobile'])
  clientApp?: 'marketplace-web' | 'marketplace-mobile';
}

export class LoginDto {
  @ApiProperty({ example: 'hodan@example.so' })
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  identifier!: string;

  @ApiProperty({ minLength: 1, maxLength: 128 })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  totpCode?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;

  @ApiPropertyOptional({ enum: ['marketplace-web', 'marketplace-mobile', 'admin-web'] })
  @IsOptional()
  @IsIn(['marketplace-web', 'marketplace-mobile', 'admin-web'])
  clientApp?: 'marketplace-web' | 'marketplace-mobile' | 'admin-web';
}

export class VerifyAdminMfaDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  @MaxLength(2048)
  challengeToken!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @MinLength(6)
  @MaxLength(16)
  code!: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;
}

export class RefreshTokenDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(512)
  refreshToken?: string;
}

export class RequestVerificationDto {
  @ApiProperty({ enum: ['EMAIL', 'PHONE'] })
  @IsIn(['EMAIL', 'PHONE'])
  channel!: 'EMAIL' | 'PHONE';

  @ApiProperty({ example: 'hodan@example.so' })
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  target!: string;

  @ApiPropertyOptional({ enum: ['EMAIL_VERIFY', 'PHONE_VERIFY'] })
  @IsOptional()
  @IsIn(['EMAIL_VERIFY', 'PHONE_VERIFY'])
  purpose?: 'EMAIL_VERIFY' | 'PHONE_VERIFY';
}

export class VerifyCodeDto {
  @ApiProperty({ enum: ['EMAIL', 'PHONE'] })
  @IsIn(['EMAIL', 'PHONE'])
  channel!: 'EMAIL' | 'PHONE';

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  target!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Verification code must be 6 digits' })
  code!: string;

  @ApiPropertyOptional({ enum: ['EMAIL_VERIFY', 'PHONE_VERIFY'] })
  @IsOptional()
  @IsIn(['EMAIL_VERIFY', 'PHONE_VERIFY'])
  purpose?: 'EMAIL_VERIFY' | 'PHONE_VERIFY';
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'hodan@example.so' })
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  identifier!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  identifier!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Reset code must be 6 digits' })
  code!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @Matches(PASSWORD_COMPLEXITY, {
    message: 'Password must be 8-128 chars and include uppercase, lowercase, and a number',
  })
  newPassword!: string;
}

export class MfaCodeDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @MinLength(6)
  @MaxLength(16)
  code!: string;
}
