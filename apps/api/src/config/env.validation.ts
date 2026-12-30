import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_HOST: z.string().min(1).default('0.0.0.0'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000,http://localhost:3002,http://localhost:8081'),
  RATE_LIMIT_TTL_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
  DATABASE_URL: z
    .string()
    .min(1)
    .refine((val) => val.startsWith('postgres://') || val.startsWith('postgresql://'), {
      message: 'DATABASE_URL must be a PostgreSQL connection URI',
    }),
  DIRECT_URL: z
    .string()
    .optional()
    .refine((val) => !val || val.startsWith('postgres://') || val.startsWith('postgresql://'), {
      message: 'DIRECT_URL must be a PostgreSQL connection URI when set',
    }),
  REDIS_URL: z
    .string()
    .min(1)
    .refine((val) => val.startsWith('redis://') || val.startsWith('rediss://'), {
      message: 'REDIS_URL must start with redis:// or rediss://',
    }),
  SKIP_STARTUP_PING: z.enum(['true', 'false']).optional().default('false'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters')
    .default('dev_only_fallback_access_secret_min_32_chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, 'JWT_REFRESH_SECRET must be at least 32 characters')
    .default('dev_only_fallback_refresh_secret_min_32_chars'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().min(300).max(31536000).default(2_592_000),
  MFA_ENCRYPTION_KEY: z
    .string()
    .min(32, 'MFA_ENCRYPTION_KEY must be at least 32 characters')
    .default('dev_only_fallback_mfa_encrypt_key_32_chars'),
  AUTH_DEBUG_OTP: z.enum(['true', 'false']).optional().default('false'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_PRIVATE_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(900).default(120),
  // Phase 15 — WaafiPay payment provider (server-side only; never exposed to clients)
  PAYMENT_ESCROW_ENABLED: z.enum(['true', 'false']).optional().default('true'),
  WAAFIPAY_ENV: z.enum(['sandbox', 'production', 'live']).optional().default('sandbox'),
  WAAFIPAY_BASE_URL: z.string().optional(),
  WAAFIPAY_MERCHANT_UID: z.string().optional().default(''),
  WAAFIPAY_API_USER_ID: z.string().optional().default(''),
  WAAFIPAY_API_KEY: z.string().optional().default(''),
  WAAFIPAY_WEBHOOK_SECRET: z.string().optional().default(''),
});

export type ValidatedEnv = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): ValidatedEnv {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const data = result.data;
  if (data.NODE_ENV === 'production') {
    if (
      data.JWT_ACCESS_SECRET.startsWith('change_me') ||
      data.JWT_ACCESS_SECRET.startsWith('dev_only') ||
      data.JWT_REFRESH_SECRET.startsWith('change_me') ||
      data.JWT_REFRESH_SECRET.startsWith('dev_only') ||
      data.MFA_ENCRYPTION_KEY.startsWith('change_me') ||
      data.MFA_ENCRYPTION_KEY.startsWith('dev_only')
    ) {
      throw new Error(
        'Invalid environment configuration: production requires non-default JWT and MFA secrets',
      );
    }
    if (data.AUTH_DEBUG_OTP === 'true') {
      throw new Error(
        'Invalid environment configuration: AUTH_DEBUG_OTP cannot be true in production',
      );
    }
  }

  return data;
}
