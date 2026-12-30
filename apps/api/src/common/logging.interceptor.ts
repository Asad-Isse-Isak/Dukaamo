import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { tap, type Observable } from 'rxjs';
import type { RequestWithCorrelation } from './correlation-id.middleware';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithCorrelation>();
    const res = http.getResponse<Response>();
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.log(
            JSON.stringify({
              timestamp: new Date().toISOString(),
              correlationId: req.correlationId ?? null,
              method: req.method,
              path: req.originalUrl ?? req.url,
              statusCode: res.statusCode,
              durationMs: Date.now() - startedAt,
            }),
          );
        },
        error: () => {
          this.logger.warn(
            JSON.stringify({
              timestamp: new Date().toISOString(),
              correlationId: req.correlationId ?? null,
              method: req.method,
              path: req.originalUrl ?? req.url,
              statusCode: res.statusCode >= 400 ? res.statusCode : 500,
              durationMs: Date.now() - startedAt,
            }),
          );
        },
      }),
    );
  }
}
