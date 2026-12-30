import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { CorrelationIdMiddleware } from './common/correlation-id.middleware';
import { AllExceptionsFilter } from './common/http-exception.filter';
import { LoggingInterceptor } from './common/logging.interceptor';
import { HealthModule } from './health/health.module';
import { configureApp } from './main';
import { PlatformModule } from './platform/platform.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { RedisModule } from './redis/redis.module';
import { RedisService } from './redis/redis.service';

describe('API Foundation Integration & Security (Supertest)', () => {
  let app: INestApplication;
  let prismaPingMock: jest.Mock;
  let redisPingMock: jest.Mock;
  let featureFlagsMock: { findMany: jest.Mock; count: jest.Mock };

  beforeEach(async () => {
    prismaPingMock = jest.fn().mockResolvedValue('up');
    redisPingMock = jest.fn().mockResolvedValue('up');
    featureFlagsMock = {
      findMany: jest.fn().mockResolvedValue([
        { key: 'commerce.retail', enabled: true, description: 'Retail' },
      ]),
      count: jest.fn().mockResolvedValue(1),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 3 }]),
        PrismaModule,
        RedisModule,
        HealthModule,
        PlatformModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue({
        ping: prismaPingMock,
        featureFlag: featureFlagsMock,
      })
      .overrideProvider(RedisService)
      .useValue({
        ping: redisPingMock,
      })
      .compile();

    app = moduleRef.createNestApplication();
    const correlationMiddleware = new CorrelationIdMiddleware();
    app.use(correlationMiddleware.use.bind(correlationMiddleware));
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('sets security headers, correlation ID, and serves health + readiness + OpenAPI docs', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('X-Correlation-Id', 'test-corr-id-001')
      .expect(200);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['x-correlation-id']).toBe('test-corr-id-001');
    expect(res.body.status).toBe('ok');
    expect(res.body.checks).toEqual({ postgres: 'up', redis: 'up' });

    await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);

    prismaPingMock.mockResolvedValueOnce('down');
    const degraded = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    expect(degraded.body.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(degraded.body.correlationId).toBeTruthy();

    const docs = await request(app.getHttpServer()).get('/docs-json').expect(200);
    expect(docs.body.info.title).toBe('DUKAAMO API');
  });

  it('rejects unexpected query fields via strict ValidationPipe and enforces pagination limits', async () => {
    const valid = await request(app.getHttpServer())
      .get('/api/v1/platform/flags?page=1&limit=10')
      .expect(200);
    expect(valid.body.items).toHaveLength(1);
    expect(valid.body.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });

    const forbiddenField = await request(app.getHttpServer())
      .get('/api/v1/platform/flags?isAdmin=true')
      .expect(400);
    expect(forbiddenField.body.code).toBe('BAD_REQUEST');
    expect(forbiddenField.body.correlationId).toBeTruthy();

    await request(app.getHttpServer())
      .get('/api/v1/platform/flags?limit=500')
      .expect(400);
  });

  it('replaces unsafe correlation IDs and sanitizes unexpected 500 database errors', async () => {
    featureFlagsMock.findMany.mockRejectedValueOnce(new Error('SQL syntax near password_hash'));

    const res = await request(app.getHttpServer())
      .get('/api/v1/platform/flags')
      .set('X-Correlation-Id', 'bad value with spaces/invalid$chars')
      .expect(500);

    expect(res.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.code).toBe('INTERNAL_SERVER_ERROR');
    expect(res.body.message).toBe('An unexpected error occurred');
    expect(JSON.stringify(res.body)).not.toContain('password_hash');
  });

  it('enforces rate limiting (429 RATE_LIMIT_EXCEEDED) on throttled endpoints', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/v1/platform/info').expect(200);
    await request(server).get('/api/v1/platform/info').expect(200);
    await request(server).get('/api/v1/platform/info').expect(200);
    const limited = await request(server).get('/api/v1/platform/info').expect(429);
    expect(limited.body.code).toBe('RATE_LIMIT_EXCEEDED');
  });
});
