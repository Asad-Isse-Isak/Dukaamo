import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  EscrowEligibilityDto,
  EscrowRecordDto,
  LedgerAccountDto,
  LedgerTransactionDto,
  LedgerTransactionSummaryDto,
  PaginatedResponse,
} from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import {
  EscrowListQueryDto,
  FlagEscrowDisputeDto,
  LedgerTransactionListQueryDto,
} from './dto/ledger.dto';
import { LedgerService } from './ledger.service';

@ApiTags('admin-ledger')
@ApiBearerAuth()
@PortalScope('admin')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('admin/ledger')
export class AdminLedgerController {
  constructor(private readonly service: LedgerService) {}

  @Get('accounts')
  @RequirePermissions('ledger.read')
  @ApiOperation({ summary: 'List ledger accounts with their current balances (Admin only)' })
  listAccounts(): Promise<LedgerAccountDto[]> {
    return this.service.listAccounts();
  }

  @Get('transactions')
  @RequirePermissions('ledger.read')
  @ApiOperation({ summary: 'List immutable double-entry journals (Admin only)' })
  listTransactions(
    @Query() query: LedgerTransactionListQueryDto,
  ): Promise<PaginatedResponse<LedgerTransactionSummaryDto>> {
    return this.service.listTransactions(query);
  }

  @Get('transactions/:transactionId')
  @RequirePermissions('ledger.read')
  @ApiOperation({ summary: 'Inspect a single journal with its debit/credit lines' })
  getTransaction(
    @Param('transactionId', new ParseUUIDPipe()) transactionId: string,
  ): Promise<LedgerTransactionDto> {
    return this.service.getTransaction(transactionId);
  }

  @Get('escrow')
  @RequirePermissions('ledger.read')
  @ApiOperation({ summary: 'List escrow records and their settlement state (Admin only)' })
  listEscrow(
    @Query() query: EscrowListQueryDto,
  ): Promise<PaginatedResponse<EscrowRecordDto>> {
    return this.service.listEscrowRecords(query);
  }

  @Get('escrow/:paymentId/eligibility')
  @RequirePermissions('ledger.read')
  @ApiOperation({ summary: 'Check whether a held escrow is eligible for settlement release' })
  eligibility(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
  ): Promise<EscrowEligibilityDto> {
    return this.service.evaluateEligibility(paymentId);
  }

  @Post('escrow/:paymentId/dispute')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payments.manage')
  @ApiOperation({ summary: 'Flag escrow as disputed, blocking any settlement release' })
  flagDispute(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
    @Body() dto: FlagEscrowDisputeDto,
    @Req() req: RequestWithRbac,
  ): Promise<EscrowRecordDto> {
    return this.service.flagDispute(paymentId, dto.reason, {
      id: req.authUser!.id,
      role: req.authUser!.accountType,
    });
  }
}
