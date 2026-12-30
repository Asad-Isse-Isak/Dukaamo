import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import type { HealthStatus } from '@dukaamo/types';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthService } from './health.service';

@ApiTags('health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness and dependency status check' })
  @ApiOkResponse({ description: 'API liveness payload with dependency states' })
  getHealth(): Promise<HealthStatus> {
    return this.healthService.getHealth();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness check requiring PostgreSQL and Redis' })
  @ApiOkResponse({ description: 'All required dependencies are ready' })
  @ApiServiceUnavailableResponse({ description: 'One or more dependencies are unavailable' })
  async getReadiness(): Promise<HealthStatus> {
    const health = await this.healthService.getHealth();
    if (health.status !== 'ok') {
      throw new ServiceUnavailableException({
        code: 'DEPENDENCY_UNAVAILABLE',
        message: 'Required backend dependencies are not ready',
        details: health.checks,
      });
    }
    return health;
  }
}
