/**
 * Outbound email port.
 *
 * Email is never sent inline with a business transaction. Services write an
 * rms.notifications row plus an rms.outbox_events row inside the same
 * transaction; the outbox worker is the only caller of this port. A failed send
 * therefore retries without rolling back the business change, and a rolled back
 * business change can never produce a sent email.
 */

export interface SendEmailInput {
  to: string;
  toName?: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  replyTo?: string;
  /** Correlates the provider message id back to rms.notifications. */
  notificationId: string;
  tags?: Record<string, string>;
  attachments?: Array<{
    filename: string;
    contentType: string;
    content: Buffer;
  }>;
}

export interface SendEmailResult {
  providerMessageId: string;
  acceptedAt: Date;
}

export abstract class EmailPort {
  abstract send(input: SendEmailInput): Promise<SendEmailResult>;

  /**
   * Guard for non-production environments: refuses to deliver to any address
   * outside EMAIL_SANDBOX_ALLOWLIST so a copy of production data in a test
   * environment cannot mail real candidates.
   */
  protected assertDeliverable(to: string, allowlist: string[], enforce: boolean): void {
    if (!enforce || allowlist.length === 0) return;

    const permitted = allowlist.some((suffix) => to.toLowerCase().endsWith(suffix.toLowerCase()));
    if (!permitted) {
      throw new Error(
        `Refusing to send mail to ${to.replace(/^[^@]+/, '***')} - it is outside EMAIL_SANDBOX_ALLOWLIST.`
      );
    }
  }
}
