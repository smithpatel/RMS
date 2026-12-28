import { Global, Module } from '@nestjs/common';

import { AppConfigService } from './app-config.service';
import { validateEnv } from './env.validation';

/**
 * Validates the environment once at bootstrap and exposes it as a typed
 * service. Failing fast here means a misconfigured container never becomes
 * healthy and therefore never receives traffic from the load balancer.
 */
@Global()
@Module({
  providers: [
    {
      provide: AppConfigService,
      useFactory: (): AppConfigService => new AppConfigService(validateEnv(process.env)),
    },
  ],
  exports: [AppConfigService],
})
export class AppConfigModule {}
