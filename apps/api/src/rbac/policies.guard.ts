import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AccessControlSummary } from '@dukaamo/types';
import type { AuthenticatedRequest } from '../auth/auth.guard';
import type { RequestWithCorrelation } from '../common/correlation-id.middleware';
import { PrismaService } from '../prisma/prisma.service';
import type { AppAbility, AppAction, AppSubject } from './casl-ability.factory';
import { RbacService } from './rbac.service';

export const REQUIRED_PERMISSIONS_KEY = 'required_permissions';
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export type PolicyHandler = (ability: AppAbility, access: AccessControlSummary) => boolean;
export const CHECK_ABILITY_KEY = 'check_ability';
export const CheckAbility = (
  action: AppAction,
  subject: AppSubject,
): MethodDecorator & ClassDecorator =>
  SetMetadata(CHECK_ABILITY_KEY, (ability: AppAbility) => ability.can(action, subject));

export type RequestWithRbac = AuthenticatedRequest &
  RequestWithCorrelation & {
    accessControl?: AccessControlSummary;
    ability?: AppAbility;
  };

@Injectable()
export class PoliciesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbacService: RbacService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithRbac>();
    if (!req.authUser || !req.authPortal) {
      throw new UnauthorizedException({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Valid authentication credentials are required',
      });
    }

    const { summary, ability } = await this.rbacService.resolveAccessControl({
      userId: req.authUser.id,
      accountType: req.authUser.accountType,
      portal: req.authPortal,
    });

    req.accessControl = summary;
    req.ability = ability;

    const requiredPermissions =
      this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    const abilityHandler = this.reflector.getAllAndOverride<PolicyHandler | undefined>(
      CHECK_ABILITY_KEY,
      [context.getHandler(), context.getClass()],
    );

    const hasPermissions = requiredPermissions.every((code) =>
      summary.permissions.includes(code),
    );
    const passesAbility = abilityHandler ? abilityHandler(ability, summary) : true;

    if (!hasPermissions || !passesAbility) {
      RbacService.recordDeniedEvent(this.prisma, {
        userId: req.authUser.id,
        portal: req.authPortal === 'admin' ? 'ADMIN' : 'MARKETPLACE',
        requiredPermissions,
        correlationId: req.correlationId,
      });

      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to perform this action',
      });
    }

    return true;
  }
}
