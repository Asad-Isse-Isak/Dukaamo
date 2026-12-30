import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Injectable, type NestMiddleware } from '@nestjs/common';

const SAFE_CORRELATION_ID = /^[a-zA-Z0-9._-]{8,64}$/;

export type RequestWithCorrelation = Request & {
  correlationId?: string;
};

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: RequestWithCorrelation, res: Response, next: NextFunction): void {
    const incoming = req.header('x-correlation-id');
    const correlationId =
      incoming && SAFE_CORRELATION_ID.test(incoming) ? incoming : randomUUID();

    req.correlationId = correlationId;
    res.setHeader('X-Correlation-Id', correlationId);
    next();
  }
}
