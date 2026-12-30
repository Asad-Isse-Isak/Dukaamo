import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type {
  AdminLoginResponse,
  AuthResponse,
  AuthSessionSummary,
  AuthUser,
  MfaSetupResponse,
  VerificationRequestResponse,
} from '@dukaamo/types';
import type { Request, Response } from 'express';
import type { RequestWithCorrelation } from '../common/correlation-id.middleware';
import { clearAuthCookies, REFRESH_COOKIE_NAME, setAuthCookies } from './auth-cookies.util';
import { AuthGuard, type AuthenticatedRequest } from './auth.guard';
import { AuthService, type RequestMeta } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  MfaCodeDto,
  RefreshTokenDto,
  RegisterDto,
  RequestVerificationDto,
  ResetPasswordDto,
  VerifyAdminMfaDto,
  VerifyCodeDto,
} from './dto/auth.dto';

function extractMeta(req: RequestWithCorrelation): RequestMeta {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  private get isProduction(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }

  private get accessTtlSeconds(): number {
    return Number(this.configService.get<number | string>('JWT_ACCESS_TTL_SECONDS', 900)) || 900;
  }

  private get refreshTtlSeconds(): number {
    return (
      Number(this.configService.get<number | string>('JWT_REFRESH_TTL_SECONDS', 2_592_000)) ||
      2_592_000
    );
  }

  private attachBrowserCookiesIfApplicable(
    res: Response,
    auth: AuthResponse,
    clientApp?: string,
  ): void {
    if (clientApp === 'marketplace-mobile') {
      return;
    }
    setAuthCookies(res, {
      accessToken: auth.accessToken,
      refreshToken: auth.refreshToken,
      accessTtlSeconds: this.accessTtlSeconds,
      refreshTtlSeconds: this.refreshTtlSeconds,
      isProduction: this.isProduction,
    });
  }

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a customer or seller identity' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: RequestWithCorrelation,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.register(dto, extractMeta(req));
    this.attachBrowserCookiesIfApplicable(res, result, dto.clientApp);
    return result;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Customer & seller sign-in for marketplace web and mobile' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: RequestWithCorrelation,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.loginMarketplace(dto, extractMeta(req));
    this.attachBrowserCookiesIfApplicable(res, result, dto.clientApp);
    return result;
  }

  @Post('admin/login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Isolated Super Admin portal login (MFA enforced in production)' })
  async adminLogin(
    @Body() dto: LoginDto,
    @Req() req: RequestWithCorrelation,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AdminLoginResponse> {
    const result = await this.authService.loginAdmin(dto, extractMeta(req));
    if (!result.mfaRequired) {
      this.attachBrowserCookiesIfApplicable(res, result, 'admin-web');
    }
    return result;
  }

  @Post('admin/mfa/verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Complete Super Admin MFA verification and issue admin session' })
  async verifyAdminMfa(
    @Body() dto: VerifyAdminMfaDto,
    @Req() req: RequestWithCorrelation,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.verifyAdminMfa(dto, extractMeta(req));
    this.attachBrowserCookiesIfApplicable(res, result, 'admin-web');
    return result;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate refresh token with reuse detection' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: RequestWithCorrelation & Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const rawToken = dto.refreshToken ?? cookies[REFRESH_COOKIE_NAME];
    const result = await this.authService.refreshSession(rawToken, extractMeta(req));
    if (cookies[REFRESH_COOKIE_NAME]) {
      this.attachBrowserCookiesIfApplicable(res, result);
    }
    return result;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke current session and clear web auth cookies' })
  async logout(
    @Body() dto: RefreshTokenDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: true }> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const rawToken = dto.refreshToken ?? cookies[REFRESH_COOKIE_NAME];
    const result = await this.authService.logout({
      refreshToken: rawToken,
      sessionId: req.authSessionId,
      userId: req.authUser?.id,
      meta: extractMeta(req),
    });
    clearAuthCookies(res, this.isProduction);
    return result;
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile and active session ID' })
  @ApiOkResponse({ description: 'Authenticated identity' })
  me(@Req() req: AuthenticatedRequest): { user: AuthUser; sessionId: string } {
    return {
      user: req.authUser!,
      sessionId: req.authSessionId!,
    };
  }

  @Get('sessions')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions for current authenticated account' })
  listSessions(@Req() req: AuthenticatedRequest): Promise<AuthSessionSummary[]> {
    return this.authService.listSessions(req.authUser!.id, req.authSessionId);
  }

  @Delete('sessions/:sessionId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific session owned by the authenticated user' })
  revokeSession(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ revoked: true }> {
    return this.authService.revokeSession(req.authUser!.id, sessionId, extractMeta(req));
  }

  @Delete('sessions')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all other sessions for the authenticated user' })
  revokeOtherSessions(
    @Req() req: AuthenticatedRequest,
  ): Promise<{ revokedCount: number }> {
    return this.authService.revokeOtherSessions(
      req.authUser!.id,
      req.authSessionId!,
      extractMeta(req),
    );
  }

  @Post('verification/request')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Request email or phone OTP verification challenge' })
  requestVerification(
    @Body() dto: RequestVerificationDto,
  ): Promise<VerificationRequestResponse> {
    return this.authService.requestVerification(dto);
  }

  @Post('verification/verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Verify email or phone OTP code' })
  verifyCode(
    @Body() dto: VerifyCodeDto,
    @Req() req: RequestWithCorrelation,
  ): Promise<{ verified: true; user?: AuthUser }> {
    return this.authService.verifyCode(dto, extractMeta(req));
  }

  @Post('password/forgot')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Initiate password recovery flow (anti-enumeration safe)' })
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: RequestWithCorrelation,
  ): Promise<{ accepted: true; expiresAt?: string; devOtpPreview?: string }> {
    return this.authService.forgotPassword(dto, extractMeta(req));
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Reset password with OTP and revoke existing sessions' })
  resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: RequestWithCorrelation,
  ): Promise<{ reset: true }> {
    return this.authService.resetPassword(dto, extractMeta(req));
  }

  @Post('mfa/setup')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate TOTP MFA secret and backup codes' })
  setupMfa(@Req() req: AuthenticatedRequest): Promise<MfaSetupResponse> {
    return this.authService.setupMfa(req.authUser!.id);
  }

  @Post('mfa/enable')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify initial TOTP code and enable 2FA' })
  enableMfa(
    @Body() dto: MfaCodeDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ mfaEnabled: true }> {
    return this.authService.enableMfa(req.authUser!.id, dto.code, extractMeta(req));
  }

  @Post('mfa/disable')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Disable 2FA for non-admin accounts' })
  disableMfa(
    @Body() dto: MfaCodeDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ mfaEnabled: false }> {
    return this.authService.disableMfa(req.authUser!.id, dto.code, extractMeta(req));
  }
}
