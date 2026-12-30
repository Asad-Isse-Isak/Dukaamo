import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../common/pagination.dto';

export class AdminUsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsIn(['CUSTOMER', 'SELLER', 'ADMIN'])
  accountType?: 'CUSTOMER' | 'SELLER' | 'ADMIN';

  @IsOptional()
  @IsIn(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'])
  status?: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
}

export class AdminUpdateUserStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED', 'DEACTIVATED'])
  status!: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class AdminAuditLogsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  resource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  actorId?: string;
}

export class CommissionRuleInputDto {
  @IsString()
  @MaxLength(80)
  id!: string;

  @IsString()
  @MaxLength(120)
  label!: string;

  @IsIn(['GLOBAL', 'CATEGORY', 'CHANNEL'])
  scope!: 'GLOBAL' | 'CATEGORY' | 'CHANNEL';

  @IsString()
  @MaxLength(120)
  targetValue!: string;

  @IsNumber()
  @Min(0)
  @Max(50)
  ratePercent!: number;

  @IsBoolean()
  active!: boolean;
}

export class UpdateCommissionSettingsDto {
  @IsNumber()
  @Min(0)
  @Max(50)
  defaultRatePercent!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minPayoutAmount?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommissionRuleInputDto)
  rules?: CommissionRuleInputDto[];
}

export class CreatePromotionDto {
  @IsString()
  @MaxLength(40)
  code!: string;

  @IsString()
  @MaxLength(140)
  title!: string;

  @IsIn(['PERCENT', 'FIXED'])
  discountType!: 'PERCENT' | 'FIXED';

  @IsNumber()
  @Min(0.01)
  discountValue!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxUses?: number | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  expiresAt?: string | null;
}

export class UpdatePromotionDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  title?: string;

  @IsOptional()
  @IsIn(['PERCENT', 'FIXED'])
  discountType?: 'PERCENT' | 'FIXED';

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  discountValue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  maxUses?: number | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  expiresAt?: string | null;
}

export class CreateAdCampaignDto {
  @IsString()
  @MaxLength(140)
  title!: string;

  @IsIn(['HOME_HERO', 'HOME_BANNER', 'SEARCH_TOP', 'CATEGORY_SPOTLIGHT'])
  placement!: 'HOME_HERO' | 'HOME_BANNER' | 'SEARCH_TOP' | 'CATEGORY_SPOTLIGHT';

  @IsString()
  @MaxLength(300)
  targetUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  businessId?: string | null;

  @IsOptional()
  @IsIn(['DRAFT', 'ACTIVE', 'PAUSED', 'ENDED'])
  status?: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED';

  @IsOptional()
  @IsNumber()
  @Min(0)
  budgetUsd?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  startsAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  endsAt?: string | null;
}

export class UpdateAdCampaignDto {
  @IsOptional()
  @IsString()
  @MaxLength(140)
  title?: string;

  @IsOptional()
  @IsIn(['HOME_HERO', 'HOME_BANNER', 'SEARCH_TOP', 'CATEGORY_SPOTLIGHT'])
  placement?: 'HOME_HERO' | 'HOME_BANNER' | 'SEARCH_TOP' | 'CATEGORY_SPOTLIGHT';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  targetUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  businessId?: string | null;

  @IsOptional()
  @IsIn(['DRAFT', 'ACTIVE', 'PAUSED', 'ENDED'])
  status?: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED';

  @IsOptional()
  @IsNumber()
  @Min(0)
  budgetUsd?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  startsAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  endsAt?: string | null;
}

export class ResolveDisputeDto {
  @IsIn(['RELEASE_HOLD', 'REFUND_BUYER', 'DISMISS'])
  resolution!: 'RELEASE_HOLD' | 'REFUND_BUYER' | 'DISMISS';

  @IsString()
  @MaxLength(500)
  note!: string;
}

export class WithdrawalDecisionDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class RequestWithdrawalDto {
  @IsString()
  @MaxLength(64)
  businessId!: string;

  @IsNumber()
  @Min(1)
  amount!: number;

  @IsIn(['WAAFIPAY', 'EVC_PLUS', 'ZAAD', 'SAHAL', 'BANK'])
  payoutChannel!: 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'SAHAL' | 'BANK';

  @IsString()
  @MaxLength(120)
  payoutAccount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ValidatePromotionDto {
  @IsString()
  @MaxLength(40)
  code!: string;

  @IsNumber()
  @Min(0)
  orderAmount!: number;
}
