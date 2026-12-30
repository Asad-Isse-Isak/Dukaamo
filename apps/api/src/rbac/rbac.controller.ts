import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AccessControlSummary,
  PermissionSummary,
  RoleSummary,
  UserRoleAssignment,
} from '@dukaamo/types';
import { RoleScope } from '@prisma/client';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { AssignUserRoleDto, CreateRoleDto, UpdateRolePermissionsDto } from './dto/rbac.dto';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from './policies.guard';
import { type RbacAuditMeta, RbacService } from './rbac.service';

function extractRbacAudit(req: RequestWithRbac): RbacAuditMeta {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    actorId: req.authUser!.id,
    actorRole: req.authUser!.accountType,
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('rbac')
@ApiBearerAuth()
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('rbac')
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Get('me')
  @ApiOperation({ summary: 'Resolve current authenticated user roles, permissions, and portal access' })
  getMyAccess(@Req() req: RequestWithRbac): AccessControlSummary {
    return req.accessControl!;
  }

  @Get('roles')
  @PortalScope('admin')
  @RequirePermissions('admin_portal.access')
  @ApiOperation({ summary: 'List RBAC roles and assigned permission codes (Admin Portal)' })
  listRoles(): Promise<RoleSummary[]> {
    return this.rbacService.listRoles();
  }

  @Get('permissions')
  @PortalScope('admin')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'List all platform permission definitions (Super Admin / RBAC manager)' })
  listPermissions(): Promise<PermissionSummary[]> {
    return this.rbacService.listPermissions();
  }

  @Post('roles')
  @PortalScope('admin')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Create a custom RBAC role' })
  createCustomRole(
    @Body() dto: CreateRoleDto,
    @Req() req: RequestWithRbac,
  ): Promise<RoleSummary> {
    return this.rbacService.createCustomRole(
      {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        scope: dto.scope as RoleScope,
        permissionCodes: dto.permissionCodes,
      },
      extractRbacAudit(req),
    );
  }

  @Put('roles/:roleId/permissions')
  @PortalScope('admin')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Replace permissions assigned to a non-locked role' })
  updateRolePermissions(
    @Param('roleId', new ParseUUIDPipe()) roleId: string,
    @Body() dto: UpdateRolePermissionsDto,
    @Req() req: RequestWithRbac,
  ): Promise<RoleSummary> {
    return this.rbacService.updateRolePermissions(
      roleId,
      dto.permissionCodes,
      extractRbacAudit(req),
    );
  }

  @Post('users/:userId/roles')
  @PortalScope('admin')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Assign a role (platform, marketplace, or business-scoped) to a user' })
  assignUserRole(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body() dto: AssignUserRoleDto,
    @Req() req: RequestWithRbac,
  ): Promise<UserRoleAssignment> {
    return this.rbacService.assignUserRole(userId, dto, extractRbacAudit(req));
  }

  @Delete('users/:userId/roles/:roleId')
  @PortalScope('admin')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Revoke a role assignment from a user' })
  revokeUserRole(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Param('roleId', new ParseUUIDPipe()) roleId: string,
    @Query('businessId') businessId: string | undefined,
    @Req() req: RequestWithRbac,
  ): Promise<{ revoked: true }> {
    return this.rbacService.revokeUserRole(
      userId,
      roleId,
      businessId,
      extractRbacAudit(req),
    );
  }

  @Get('users/:userId/access')
  @PortalScope('admin')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Inspect resolved RBAC access summary for a user' })
  getUserAccess(
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ): Promise<AccessControlSummary> {
    return this.rbacService.getUserAccessSummary(userId);
  }
}
