import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  it('returns ok health payload when Postgres and Redis are up', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        { provide: PrismaService, useValue: { ping: jest.fn().mockResolvedValue('up') } },
        { provide: RedisService, useValue: { ping: jest.fn().mockResolvedValue('up') } },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);
    const result = await controller.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('dukaamo-api');
    expect(result.version).toBe('0.1.0');
    expect(result.checks).toEqual({ postgres: 'up', redis: 'up' });
  });

  it('returns degraded status and fails readiness when Postgres is down', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        { provide: PrismaService, useValue: { ping: jest.fn().mockResolvedValue('down') } },
        { provide: RedisService, useValue: { ping: jest.fn().mockResolvedValue('up') } },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);
    const health = await controller.getHealth();
    expect(health.status).toBe('degraded');
    expect(health.checks).toEqual({ postgres: 'down', redis: 'up' });

    await expect(controller.getReadiness()).rejects.toThrow(ServiceUnavailableException);
  });
});
