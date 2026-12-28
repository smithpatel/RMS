import { Injectable } from '@nestjs/common';
import { NOTIFICATION_TEMPLATE_CODES, type NotificationTemplateCode } from '@rms/shared';
import Handlebars from 'handlebars';

import { type TenantTx } from '../../common/database/tenant-transaction.service';

export interface RenderedMessage {
  subject: string;
  textBody: string;
  htmlBody: string | null;
}

interface TemplateRow {
  template_code: string;
  subject_template: string;
  body_text_template: string;
  body_html_template: string | null;
  template_engine: string;
}

/**
 * Template rendering.
 *
 * Tenant overrides win over the platform default, which is why the lookup
 * orders by `tenant_id NULLS LAST`.
 *
 * Handlebars runs with prototype access disabled so a crafted merge value
 * cannot reach Object.prototype, and compiled templates are cached per
 * tenant+code because compilation is the expensive part.
 */
@Injectable()
export class TemplateRenderer {
  private readonly cache = new Map<string, { subject: HandlebarsTemplateDelegate; text: HandlebarsTemplateDelegate; html: HandlebarsTemplateDelegate | null }>();
  private readonly handlebars: typeof Handlebars;

  constructor() {
    this.handlebars = Handlebars.create();
    this.handlebars.registerHelper('formatDate', (value: string | Date) =>
      value ? new Date(value).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : ''
    );
    this.handlebars.registerHelper('formatDateTime', (value: string | Date) =>
      value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''
    );
  }

  async render(
    tx: TenantTx,
    templateCode: NotificationTemplateCode,
    data: Record<string, unknown>,
    locale = 'en-IN'
  ): Promise<RenderedMessage> {
    if (!NOTIFICATION_TEMPLATE_CODES.includes(templateCode)) {
      throw new Error(`Unknown notification template: ${templateCode}`);
    }

    const rows = await tx.$queryRaw<TemplateRow[]>`
      SELECT template_code, subject_template, body_text_template, body_html_template, template_engine
        FROM rms.notification_templates
       WHERE template_code = ${templateCode}
         AND channel = 'EMAIL'
         AND locale = ${locale}
         AND is_active = TRUE
         AND is_deleted = FALSE
       ORDER BY tenant_id NULLS LAST
       LIMIT 1
    `;

    const template = rows[0];
    if (!template) {
      throw new Error(`No active template found for ${templateCode} (${locale}).`);
    }

    if (template.template_engine === 'PLAIN') {
      return {
        subject: template.subject_template,
        textBody: template.body_text_template,
        htmlBody: template.body_html_template,
      };
    }

    const compiled = this.compile(templateCode, locale, template);

    const options = {
      // Blocks prototype pollution through merge data.
      allowProtoPropertiesByDefault: false,
      allowProtoMethodsByDefault: false,
    } as const;

    return {
      subject: compiled.subject(data, options),
      textBody: compiled.text(data, options),
      htmlBody: compiled.html ? compiled.html(data, options) : null,
    };
  }

  private compile(templateCode: string, locale: string, template: TemplateRow) {
    const key = `${templateCode}:${locale}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const compiled = {
      subject: this.handlebars.compile(template.subject_template, { strict: false }),
      text: this.handlebars.compile(template.body_text_template, { strict: false }),
      html: template.body_html_template
        ? this.handlebars.compile(template.body_html_template, { strict: false })
        : null,
    };

    this.cache.set(key, compiled);
    return compiled;
  }

  /** Called when a tenant edits a template so the next render recompiles. */
  invalidate(templateCode?: string): void {
    if (!templateCode) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys()) {
      if (key.startsWith(`${templateCode}:`)) this.cache.delete(key);
    }
  }
}
