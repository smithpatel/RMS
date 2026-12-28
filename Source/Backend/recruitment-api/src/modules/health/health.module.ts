import { Module } from '@nestjs/common';

import { HealthController, InternalController } from './health.controller';

@Module({
  controllers: [HealthController, InternalController],
})
export class HealthModule {}
