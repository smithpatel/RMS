import { SESClient, SendRawEmailCommand } from '@aws-sdk/client-ses';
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

    const boundary = `----rms-${input.notificationId}`;
    const htmlBoundary = `----rms-html-${input.notificationId}`;
    const replyTo = input.replyTo ?? email.replyTo;
    const mimeHeaders = [
      `From: ${email.fromName} <${email.fromAddress}>`,
      `To: ${input.toName ? `${input.toName} <${input.to}>` : input.to}`,
      ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
      `Subject: =?UTF-8?B?${Buffer.from(input.subject).toString('base64')}?=`,
      'MIME-Version: 1.0',
      `X-RMS-Notification-Id: ${input.notificationId}`,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
    ];
    const parts: string[] = [
      `--${boundary}`,
      `Content-Type: multipart/alternative; boundary="${htmlBoundary}"`,
      '',
      `--${htmlBoundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      input.textBody,
      ...(input.htmlBody
        ? [
            `--${htmlBoundary}`,
            'Content-Type: text/html; charset=UTF-8',
            'Content-Transfer-Encoding: 8bit',
            '',
            input.htmlBody,
          ]
        : []),
      `--${htmlBoundary}--`,
    ];
    for (const attachment of input.attachments ?? []) {
      parts.push(
        `--${boundary}`,
        `Content-Type: ${attachment.contentType}; name="${attachment.filename}"`,
        'Content-Transfer-Encoding: base64',
        `Content-Disposition: attachment; filename="${attachment.filename}"`,
        '',
        attachment.content.toString('base64')
      );
    }
    parts.push(`--${boundary}--`);
    const rawMessage = Buffer.from(`${mimeHeaders.join('\r\n')}\r\n\r\n${parts.join('\r\n')}`);
    const response = await this.client.send(
      new SendRawEmailCommand({
        Source: `${email.fromName} <${email.fromAddress}>`,
        Destinations: [input.to],
        RawMessage: { Data: rawMessage },
        ...(email.configurationSet ? { ConfigurationSetName: email.configurationSet } : {}),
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
      attachments: input.attachments?.map((attachment) => ({
        filename: attachment.filename,
        content: attachment.content,
        contentType: attachment.contentType,
      })),
    });

    return { providerMessageId: info.messageId, acceptedAt: new Date() };
  }
}
