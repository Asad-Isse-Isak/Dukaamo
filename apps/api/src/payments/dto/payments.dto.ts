import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';

export const PAYMENT_PROVIDERS = [
  'WAAFIPAY',
  'EVC_PLUS',
  'ZAAD',
  'SAHAL',
  'BANK_TRANSFER',
] as const;
export type PaymentProviderValue = (typeof PAYMENT_PROVIDERS)[number];

export const PAYMENT_STATUSES = [
  'INITIATED',
  'PENDING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'REFUNDED',
] as const;
export type PaymentStatusValue = (typeof PAYMENT_STATUSES)[number];

/** Providers wired to a real adapter in this phase. */
export const SUPPORTED_PROVIDERS: readonly PaymentProviderValue[] = ['WAAFIPAY'];

export class InitiatePaymentDto {
  @ApiPropertyOptional({ enum: PAYMENT_PROVIDERS, default: 'WAAFIPAY' })
  @IsOptional()
  @IsIn(PAYMENT_PROVIDERS)
  provider?: PaymentProviderValue;

  @ApiPropertyOptional({ description: 'Mobile money wallet number the buyer pays from' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  payerNumber?: string;
}

export class SandboxConfirmPaymentDto {
  @ApiProperty({ enum: ['SUCCEEDED', 'FAILED', 'CANCELLED'] })
  @IsIn(['SUCCEEDED', 'FAILED', 'CANCELLED'])
  outcome!: 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
}

export class UpdateWaafipaySettingsDto {
  @ApiProperty({ enum: ['sandbox', 'live'] })
  @IsIn(['sandbox', 'live'])
  mode!: 'sandbox' | 'live';

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  baseUrl?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  merchantUid?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  apiUserId?: string;

  @ApiPropertyOptional({ maxLength: 256, description: 'Leave empty to preserve existing saved key' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  apiKey?: string;

  @ApiPropertyOptional({ maxLength: 256, description: 'Leave empty to preserve existing webhook secret' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  webhookSecret?: string;

  @ApiPropertyOptional({
    description: 'Allow buyers to simulate Approve/Decline when mode=sandbox (never allowed in live)',
  })
  @IsOptional()
  @IsBoolean()
  sandboxSimulationEnabled?: boolean;
}

export class PaymentListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  status?: PaymentStatusValue;

  @ApiPropertyOptional({ enum: PAYMENT_PROVIDERS })
  @IsOptional()
  @IsIn(PAYMENT_PROVIDERS)
  provider?: PaymentProviderValue;

  @ApiPropertyOptional({ description: 'Filter to a single order' })
  @IsOptional()
  @IsUUID()
  orderId?: string;
}

export class ReconcilePaymentDto {
  @ApiProperty({ enum: PAYMENT_STATUSES, description: 'Corrected provider settlement status' })
  @IsIn(PAYMENT_STATUSES)
  status!: PaymentStatusValue;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class RefundPaymentDto {
  @ApiPropertyOptional({ description: 'Refund amount; defaults to the full captured amount' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ReleaseEscrowDto {
  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
