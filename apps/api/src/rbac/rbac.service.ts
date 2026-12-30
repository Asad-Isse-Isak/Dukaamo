import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RoleScope, UserAccountType } from '@prisma/client';
import type {
  AccessControlSummary,
  AuthPortal,
  PermissionSummary,
  RoleSummary,
  UserRoleAssignment,
} from '@dukaamo/types';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import { CaslAbilityFactory, type AppAbility } from './casl-ability.factory';
import {
  DEFAULT_ROLE_BY_ACCOUNT_TYPE,
  SYSTEM_PERMISSIONS,
  SYSTEM_ROLES,
} from './rbac.constants';

export type RbacAuditMeta = {
  actorId: string;
  actorRole: string;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

const ACCESS_CACHE_TTL_MS = 30_000;
const accessCache = new Map<
  string,
  { expiresAt: number; value: { summary: AccessControlSummary; ability: AppAbility } }
>();

export function invalidateUserAccessCache(userId?: string): void {
  if (!userId) {
    accessCache.clear();
    return;
  }
  for (const key of accessCache.keys()) {
    if (key.startsWith(`${userId}:`)) {
      accessCache.delete(key);
    }
  }
}

@Injectable()
export class RbacService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly caslFactory: CaslAbilityFactory,
    private readonly platformService: PlatformService,
  ) {}

  async ensureBaselineRbacCatalog(): Promise<void> {
    for (const perm of SYSTEM_PERMISSIONS) {
      await this.prisma.permission.upsert({
        where: { code: perm.code },
        update: {
          resource: perm.resource,
          action: perm.action,
          description: perm.description,
        },
        create: {
          code: perm.code,
          resource: perm.resource,
          action: perm.action,
          description: perm.description,
        },
      });
    }

    const permissionRows = await this.prisma.permission.findMany();
    const permissionByCode = new Map(permissionRows.map((p) => [p.code, p.id]));

    for (const roleDef of SYSTEM_ROLES) {
      const role = await this.prisma.role.upsert({
        where: { code: roleDef.code },
        update: {
          name: roleDef.name,
          description: roleDef.description,
          scope: roleDef.scope as RoleScope,
          isSystem: true,
        },
        create: {
          code: roleDef.code,
          name: roleDef.name,
          description: roleDef.description,
          scope: roleDef.scope as RoleScope,
          isSystem: true,
        },
      });

      const targetPermIds = roleDef.permissions
        .map((code) => permissionByCode.get(code))
        .filter((id): id is string => Boolean(id));

      for (const permissionId of targetPermIds) {
        await this.prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId,
            },
          },
          update: {},
          create: {
            roleId: role.id,
            permissionId,
          },
        });
      }
    }
  }

  async assignBaselineRoleForUser(userId: string, accountType: UserAccountType): Promise<void> {
    const roleCode = DEFAULT_ROLE_BY_ACCOUNT_TYPE[accountType];
    const role = await this.prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) {
      return;
    }

    const existing = await this.prisma.userRole.findFirst({
      where: { userId, roleId: role.id, businessId: null },
    });
    if (!existing) {
      await this.prisma.userRole.create({
        data: {
          userId,
          roleId: role.id,
          businessId: null,
          assignedBy: userId,
        },
      });
    }
  }

  async resolveAccessControl(params: {
    userId: string;
    accountType: UserAccountType;
    portal: AuthPortal;
  }): Promise<{ summary: AccessControlSummary; ability: AppAbility }> {
    const cacheKey = `${params.userId}:${params.accountType}:${params.portal}`;
    const cached = accessCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const assignments = await this.prisma.userRole.findMany({
      where: { userId: params.userId },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: {
                permission: true,
              },
            },
          },
        },
      },
    });

    const roleCodes = new Set<string>();
    const permissionCodes = new Set<string>();
    const businessScopes: Record<string, Set<string>> = {};

    for (const assignment of assignments) {
      const role = assignment.role;
      // Enforce strict trust boundary: never apply PLATFORM roles to non-ADMIN or non-admin portal sessions
      if (role.scope === RoleScope.PLATFORM) {
        if (params.accountType !== UserAccountType.ADMIN || params.portal !== 'admin') {
          continue;
        }
      }

      roleCodes.add(role.code);
      for (const rp of role.rolePermissions) {
        permissionCodes.add(rp.permission.code);
        if (assignment.businessId) {
          if (!businessScopes[assignment.businessId]) {
            businessScopes[assignment.businessId] = new Set<string>();
          }
          businessScopes[assignment.businessId].add(rp.permission.code);
        }
      }
    }

    // Fallback to baseline role definition when user has no explicit DB UserRole rows yet
    if (assignments.length === 0) {
      const defaultCode = DEFAULT_ROLE_BY_ACCOUNT_TYPE[params.accountType];
      const defaultDef = SYSTEM_ROLES.find((item) => item.code === defaultCode);
      if (
        defaultDef &&
        (defaultDef.scope !== 'PLATFORM' ||
          (params.accountType === UserAccountType.ADMIN && params.portal === 'admin'))
      ) {
        roleCodes.add(defaultDef.code);
        for (const perm of defaultDef.permissions) {
          permissionCodes.add(perm);
        }
      }
    }

    const serializedBusinessScopes: Record<string, string[]> = {};
    for (const [businessId, perms] of Object.entries(businessScopes)) {
      serializedBusinessScopes[businessId] = Array.from(perms).sort();
    }

    const permissions = Array.from(permissionCodes).sort();
    const summary: AccessControlSummary = {
      userId: params.userId,
      accountType: params.accountType,
      portal: params.portal,
      roles: Array.from(roleCodes).sort(),
      permissions,
      businessScopes: serializedBusinessScopes,
      canAccessSellerCenter:
        params.portal === 'marketplace' && permissions.includes('seller_center.access'),
      canAccessAdminPortal:
        params.portal === 'admin' &&
        params.accountType === UserAccountType.ADMIN &&
        permissions.includes('admin_portal.access'),
    };

    const ability = this.caslFactory.createForAccess(summary);
    const result = { summary, ability };
    accessCache.set(cacheKey, {
      expiresAt: Date.now() + ACCESS_CACHE_TTL_MS,
      value: result,
    });
    return result;
  }

  async listRoles(): Promise<RoleSummary[]> {
    const roles = await this.prisma.role.findMany({
      include: {
        rolePermissions: {
          include: { permission: true },
        },
      },
      orderBy: { code: 'asc' },
    });

    return roles.map((role) => ({
      id: role.id,
      code: role.code,
      name: role.name,
      description: role.description,
      scope: role.scope,
      isSystem: role.isSystem,
      permissions: role.rolePermissions.map((rp) => rp.permission.code).sort(),
    }));
  }

  async listPermissions(): Promise<PermissionSummary[]> {
    const permissions = await this.prisma.permission.findMany({
      orderBy: { code: 'asc' },
    });
    return permissions.map((perm) => ({
      id: perm.id,
      code: perm.code,
      resource: perm.resource,
      action: perm.action,
      description: perm.description,
    }));
  }

  async createCustomRole(
    input: {
      code: string;
      name: string;
      description?: string;
      scope: RoleScope;
      permissionCodes: string[];
    },
    audit: RbacAuditMeta,
  ): Promise<RoleSummary> {
    const existing = await this.prisma.role.findUnique({ where: { code: input.code } });
    if (existing) {
      throw new ConflictException({
        code: 'ROLE_ALREADY_EXISTS',
        message: 'A role with this code already exists',
      });
    }

    const uniqueCodes = Array.from(new Set(input.permissionCodes));
    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: uniqueCodes } },
    });
    if (permissions.length !== uniqueCodes.length) {
      throw new BadRequestException({
        code: 'INVALID_PERMISSION_CODES',
        message: 'One or more permission codes do not exist',
      });
    }

    const created = await this.prisma.role.create({
      data: {
        code: input.code,
        name: input.name.trim(),
        description: input.description?.trim() ?? null,
        scope: input.scope,
        isSystem: false,
        rolePermissions: {
          create: permissions.map((p) => ({ permissionId: p.id })),
        },
      },
      include: {
        rolePermissions: { include: { permission: true } },
      },
    });

    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'RBAC_ROLE_CREATED',
        resource: 'roles',
        resourceId: created.id,
        afterState: { code: created.code, scope: created.scope, permissions: uniqueCodes },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return {
      id: created.id,
      code: created.code,
      name: created.name,
      description: created.description,
      scope: created.scope,
      isSystem: created.isSystem,
      permissions: created.rolePermissions.map((rp) => rp.permission.code).sort(),
    };
  }

  async updateRolePermissions(
    roleId: string,
    permissionCodes: string[],
    audit: RbacAuditMeta,
  ): Promise<RoleSummary> {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: { rolePermissions: { include: { permission: true } } },
    });

    if (!role) {
      throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role was not found' });
    }
    if (role.code === 'SUPER_ADMIN') {
      throw new ForbiddenException({
        code: 'SYSTEM_ROLE_LOCKED',
        message: 'SUPER_ADMIN permissions cannot be altered',
      });
    }

    const uniqueCodes = Array.from(new Set(permissionCodes));
    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: uniqueCodes } },
    });
    if (permissions.length !== uniqueCodes.length) {
      throw new BadRequestException({
        code: 'INVALID_PERMISSION_CODES',
        message: 'One or more permission codes do not exist',
      });
    }

    const beforeCodes = role.rolePermissions.map((rp) => rp.permission.code).sort();

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      this.prisma.rolePermission.createMany({
        data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
      }),
    ]);
    invalidateUserAccessCache();

    const updated = await this.prisma.role.findUniqueOrThrow({
      where: { id: role.id },
      include: { rolePermissions: { include: { permission: true } } },
    });

    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'RBAC_ROLE_PERMISSIONS_UPDATED',
        resource: 'roles',
        resourceId: role.id,
        beforeState: { permissions: beforeCodes },
        afterState: { permissions: uniqueCodes },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      description: updated.description,
      scope: updated.scope,
      isSystem: updated.isSystem,
      permissions: updated.rolePermissions.map((rp) => rp.permission.code).sort(),
    };
  }

  async assignUserRole(
    targetUserId: string,
    input: { roleCode: string; businessId?: string },
    audit: RbacAuditMeta,
  ): Promise<UserRoleAssignment> {
    const [targetUser, role] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: targetUserId } }),
      this.prisma.role.findUnique({ where: { code: input.roleCode } }),
    ]);

    if (!targetUser) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'Target user was not found' });
    }
    if (!role) {
      throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role was not found' });
    }

    if (role.scope === RoleScope.PLATFORM && targetUser.accountType !== UserAccountType.ADMIN) {
      throw new ForbiddenException({
        code: 'ROLE_SCOPE_MISMATCH',
        message: 'Platform roles can only be assigned to ADMIN accounts',
      });
    }

    const businessId = input.businessId ?? null;
    if (role.scope !== RoleScope.BUSINESS && businessId !== null) {
      throw new BadRequestException({
        code: 'BUSINESS_SCOPE_INVALID',
        message: 'businessId is only valid for BUSINESS-scoped roles',
      });
    }

    const duplicate = await this.prisma.userRole.findFirst({
      where: { userId: targetUserId, roleId: role.id, businessId },
    });
    if (duplicate) {
      throw new ConflictException({
        code: 'USER_ROLE_ALREADY_ASSIGNED',
        message: 'User already holds this role in the specified scope',
      });
    }

    const assignment = await this.prisma.userRole.create({
      data: {
        userId: targetUserId,
        roleId: role.id,
        businessId,
        assignedBy: audit.actorId,
      },
      include: { role: true },
    });
    invalidateUserAccessCache(targetUserId);

    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'RBAC_USER_ROLE_ASSIGNED',
        resource: 'user_roles',
        resourceId: assignment.id,
        afterState: { targetUserId, roleCode: role.code, businessId },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return {
      id: assignment.id,
      roleId: assignment.roleId,
      roleCode: assignment.role.code,
      roleName: assignment.role.name,
      scope: assignment.role.scope,
      businessId: assignment.businessId,
      createdAt: assignment.createdAt.toISOString(),
    };
  }

  async revokeUserRole(
    targetUserId: string,
    roleId: string,
    businessId: string | undefined,
    audit: RbacAuditMeta,
  ): Promise<{ revoked: true }> {
    const targetRole = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (
      targetUserId === audit.actorId &&
      targetRole?.code === 'SUPER_ADMIN'
    ) {
      throw new ForbiddenException({
        code: 'CANNOT_REVOKE_OWN_SUPER_ADMIN',
        message: 'Administrators cannot revoke their own SUPER_ADMIN role',
      });
    }

    const result = await this.prisma.userRole.deleteMany({
      where: {
        userId: targetUserId,
        roleId,
        businessId: businessId ?? null,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException({
        code: 'USER_ROLE_NOT_FOUND',
        message: 'Role assignment was not found',
      });
    }
    invalidateUserAccessCache(targetUserId);

    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'RBAC_USER_ROLE_REVOKED',
        resource: 'user_roles',
        afterState: { targetUserId, roleId, businessId: businessId ?? null },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return { revoked: true };
  }

  async getUserAccessSummary(targetUserId: string): Promise<AccessControlSummary> {
    const targetUser = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!targetUser) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'Target user was not found' });
    }
    const portal: AuthPortal =
      targetUser.accountType === UserAccountType.ADMIN ? 'admin' : 'marketplace';
    const resolved = await this.resolveAccessControl({
      userId: targetUser.id,
      accountType: targetUser.accountType,
      portal,
    });
    return resolved.summary;
  }

  static recordDeniedEvent(
    prisma: PrismaService,
    params: {
      userId?: string;
      portal?: 'MARKETPLACE' | 'ADMIN';
      requiredPermissions: string[];
      correlationId?: string;
    },
  ): void {
    void prisma.securityEvent
      .create({
        data: {
          userId: params.userId ?? null,
          eventType: 'PERMISSION_DENIED',
          severity: 'warn',
          portal: params.portal ?? null,
          correlationId: params.correlationId ?? null,
          metadata: { requiredPermissions: params.requiredPermissions } as Prisma.InputJsonValue,
        },
      })
      .catch(() => undefined);
  }
}
