import type { ArgumentsHost } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { NextFunction, Response } from 'express';
import { CorrelationIdMiddleware, type RequestWithCorrelation } from './correlation-id.middleware';
import { AllExceptionsFilter } from './http-exception.filter';
import { buildPaginationMeta, PaginationQueryDto } from './pagination.dto';
import { validateEnv } from '../config/env.validation';

describe('Phase 3 API standards & config security', () => {
  it('validates environment variables and rejects non-PostgreSQL or non-Redis URIs', () => {
    const valid = validateEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/dukaamo',
      DIRECT_URL: 'postgresql://user:pass@localhost:5432/dukaamo',
      REDIS_URL: 'redis://localhost:6379',
    });
    expect(valid.API_PORT).toBe(4000);
    expect(valid.RATE_LIMIT_MAX).toBe(120);

    expect(() =>
      validateEnv({
        DATABASE_URL: 'mysql://user:pass@localhost:3306/db',
        REDIS_URL: 'redis://localhost:6379',
      }),
    ).toThrow(/DATABASE_URL/);

    expect(() =>
      validateEnv({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        REDIS_URL: 'http://localhost:6379',
      }),
    ).toThrow(/REDIS_URL/);
  });

  it('sanitizes incoming correlation IDs against log injection', () => {
    const middleware = new CorrelationIdMiddleware();
    const setHeader = jest.fn();
    const next: NextFunction = jest.fn();

    const validReq = {
      header: () => 'req-valid-1234',
    } as unknown as RequestWithCorrelation;
    middleware.use(validReq, { setHeader } as unknown as Response, next);
    expect(validReq.correlationId).toBe('req-valid-1234');
    expect(setHeader).toHaveBeenCalledWith('X-Correlation-Id', 'req-valid-1234');

    const maliciousReq = {
      header: () => 'bad\r\ninjected_log_line',
    } as unknown as RequestWithCorrelation;
    middleware.use(maliciousReq, { setHeader } as unknown as Response, next);
    expect(maliciousReq.correlationId).not.toContain('\n');
    expect(maliciousReq.correlationId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('maps Prisma errors safely and never leaks unexpected exception stacks', () => {
    const filter = new AllExceptionsFilter();
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ correlationId: 'corr-abc-123' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new Error('SELECT secret FROM users WHERE id = 1'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const body = json.mock.calls[0][0] as { code: string; message: string; correlationId: string };
    expect(body.code).toBe('INTERNAL_SERVER_ERROR');
    expect(body.message).toBe('An unexpected error occurred');
    expect(body.message).not.toContain('SELECT');
    expect(body.correlationId).toBe('corr-abc-123');

    const conflictErr = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
      code: 'P2002',
      clientVersion: '6.16.0',
    });
    filter.catch(conflictErr, host);
    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
  });

  it('computes pagination metadata safely', () => {
    const dto = new PaginationQueryDto();
    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(20);
    expect(buildPaginationMeta(2, 20, 45)).toEqual({
      page: 2,
      limit: 20,
      total: 45,
      totalPages: 3,
    });
  });
});
