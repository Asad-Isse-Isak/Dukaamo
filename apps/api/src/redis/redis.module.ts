import { Global, Module } from '@nestjs/common';
import { PublicResponseCache } from '../common/response-cache.service';
import { RedisService } from './redis.service';

@Global()
@Module({
  providers: [RedisService, PublicResponseCache],
  exports: [RedisService, PublicResponseCache],
})
export class RedisModule {}
