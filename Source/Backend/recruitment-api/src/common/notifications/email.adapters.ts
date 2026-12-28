import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';

import { AppConfigService } from '../../config';
import { EmailPort, type SendEmailInput, type SendEmailResult } from './email.port';

@Injectable()
export class SesEmailAdapter extends EmailPort {
  private readonly client: SESClient;

  constructor(private readonly config: AppConfigService) {
    super();
    this.client = new SESClient({
      region: config.awsRegion,
      ...(config.awsEndpointUrl ? { endpoint: config.awsEndpointUrl } : {}),
    });
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const { email } = this.config;
    this.assertDeliverable(input.to, email.sandboxAllowlist, !this.config.isProduction);

    const response = await this.client.send(
      new SendEmailCommand({
        Source: `${email.fromName} <${email.fromAddress}>`,
        Destination: { ToAddresses: [input.to] },
        ReplyToAddresses: input.replyTo ? [input.replyTo] : email.replyTo ? [email.replyTo] : undefined,
        Message: {
          Subject: { Data: input.subject, Charset: 'UTF-8' },
          Body: {
            Text: { Data: input.textBody, Charset: 'UTF-8' },
            ...(input.htmlBody ? { Html: { Data: input.htmlBody, Charset: 'UTF-8' } } : {}),
          },
        },
        ...(email.configurationSet ? { ConfigurationSetName: email.configurationSet } : {}),
        Tags: [
          { Name: 'notificationId', Value: input.notificationId },
          ...Object.entries(input.tags ?? {}).map(([Name, Value]) => ({ Name, Value })),
        ],
      })
    );

    if (!response.MessageId) {
      throw new Error('SES accepted the message but returned no MessageId.');
    }

    return { providerMessageId: response.MessageId, acceptedAt: new Date() };
  }
}

/**
 * Local development adapter. Delivers to mailpit over SMTP so the full template
 * can be inspected at http://localhost:8025 without touching AWS.
 */
@Injectable()
export class SmtpEmailAdapter extends EmailPort {
  private readonly logger = new Logger(SmtpEmailAdapter.name);
  private readonly transporter: Transporter;

  constructor(private readonly config: AppConfigService) {
    super();
    this.transporter = createTransport({
      host: config.email.smtpHost ?? 'localhost',
      port: config.email.smtpPort ?? 1025,
      secure: false,
      ignoreTLS: true,
    });
    this.logger.warn('SMTP email adapter active - messages are delivered to the local mail sink.');
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const { email } = this.config;
    this.assertDeliverable(input.to, email.sandboxAllowlist, true);

    const info = await this.transporter.sendMail({
      from: `${email.fromName} <${email.fromAddress}>`,
      to: input.toName ? `${input.toName} <${input.to}>` : input.to,
      replyTo: input.replyTo ?? email.replyTo,
      subject: input.subject,
      text: input.textBody,
      html: input.htmlBody,
      headers: { 'X-RMS-Notification-Id': input.notificationId },
    });

    return { providerMessageId: info.messageId, acceptedAt: new Date() };
  }
}
