# DUKAAMO — Security Implementation Notes

**Last updated:** 2026-12-17 (Phases 3–5)

---

## Implemented Controls

1. **Transport & HTTP Hardening (`apps/api/src/main.ts`, `app.module.ts`):**
   - `helmet` HTTP security headers, environment-scoped `CORS_ORIGINS` allowlist (`credentials: true`), strict `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), global `@nestjs/throttler`, and `AllExceptionsFilter` stack/SQL redaction.
2. **Password & Secret Cryptography (`apps/api/src/auth/crypto.util.ts`):**
   - Passwords hashed with **Argon2id** (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
   - Refresh tokens, OTP codes, and MFA backup codes stored exclusively as **HMAC-SHA256** digests.
   - TOTP secrets encrypted at rest with **AES-256-GCM** using `MFA_ENCRYPTION_KEY`.
3. **Session Security & Reuse Detection (`apps/api/src/auth/auth.service.ts`):**
   - Refresh rotation tracks `familyId` + `previousTokenHash`; presenting a previously rotated token immediately revokes all sessions in that `familyId` and logs `REFRESH_TOKEN_REUSE_DETECTED`.
   - 5 consecutive wrong password attempts lock login for 15 minutes (`429 ACCOUNT_LOCKED`).
4. **Portal Isolation & Mandatory Admin MFA (`apps/api/src/auth/auth.guard.ts`, `auth.controller.ts`):**
   - Public `POST /api/v1/auth/register` rejects `ADMIN`.
   - `POST /api/v1/auth/login` rejects `ADMIN`; `POST /api/v1/auth/admin/login` rejects `CUSTOMER`/`SELLER` and mandates TOTP verification (`/api/v1/auth/admin/mfa/verify`).
   - Web clients use `HttpOnly`, `SameSite=Lax` auth cookies + double-submit `X-CSRF-Token` validation (`CSRF_VALIDATION_FAILED` on missing/mismatched header); Mobile uses `expo-secure-store`.
5. **RBAC + CASL (`apps/api/src/rbac/`):**
   - Database-backed `Role`, `Permission`, `RolePermission`, and `UserRole` (with optional `businessId` scope) combined with `CaslAbilityFactory` ownership conditions and `PoliciesGuard`.
