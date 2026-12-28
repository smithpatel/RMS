import { Global, Module } from '@nestjs/common';

import { AppConfigService } from '../../config';
import { EmailPort } from '../../common/notifications/email.port';
import { SesEmailAdapter, SmtpEmailAdapter } from '../../common/notifications/email.adapters';
import { NotificationQueueService } from './notification-queue.service';
import { TemplateRenderer } from './template-renderer.service';

@Global()
@Module({
  providers: [
    TemplateRenderer,
    NotificationQueueService,
    SesEmailAdapter,
    SmtpEmailAdapter,
    {
      provide: EmailPort,
      inject: [AppConfigService, SmtpEmailAdapter, SesEmailAdapter],
      useFactory: (config: AppConfigService, smtp: SmtpEmailAdapter, ses: SesEmailAdapter) =>
        config.useLocalAdapters ? smtp : ses,
    },
  ],
  exports: [TemplateRenderer, NotificationQueueService, EmailPort],
})
export class NotificationsModule {}
