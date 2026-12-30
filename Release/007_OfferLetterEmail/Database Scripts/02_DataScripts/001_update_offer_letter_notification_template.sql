-- Updates the platform offer-letter notification template to render the
-- tenant-configurable subject and body before the message is queued.
-- Re-running this script is safe.

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

UPDATE rms.notification_templates
   SET subject_template = '{{offerLetterSubject}}',
       body_text_template =
           E'Hello {{candidateFirstName}},\n\n'
           || E'{{offerLetterBody}}\n\n'
           || E'Please respond by {{offerValidUntil}}.\n\n'
           || E'{{companyName}}',
       body_html_template = NULL,
       template_engine = 'HANDLEBARS',
       description =
           'The tenant-configurable offer letter is rendered and sent to the candidate.',
       is_active = TRUE,
       updated_at = now()
 WHERE tenant_id IS NULL
   AND template_code = 'OFFER_LETTER_NOTIFICATION'
   AND channel = 'EMAIL'
   AND locale = 'en-IN'
   AND is_deleted = FALSE;

INSERT INTO rms.notification_templates
    (tenant_id, template_code, channel, locale,
     subject_template, body_text_template, body_html_template,
     template_engine, description, is_active)
SELECT NULL,
       'OFFER_LETTER_NOTIFICATION',
       'EMAIL',
       'en-IN',
       '{{offerLetterSubject}}',
       E'Hello {{candidateFirstName}},\n\n'
       || E'{{offerLetterBody}}\n\n'
       || E'Please respond by {{offerValidUntil}}.\n\n'
       || E'{{companyName}}',
       NULL,
       'HANDLEBARS',
       'The tenant-configurable offer letter is rendered and sent to the candidate.',
       TRUE
WHERE NOT EXISTS (
    SELECT 1
      FROM rms.notification_templates
     WHERE tenant_id IS NULL
       AND template_code = 'OFFER_LETTER_NOTIFICATION'
       AND channel = 'EMAIL'
       AND locale = 'en-IN'
       AND is_deleted = FALSE
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM rms.notification_templates
         WHERE tenant_id IS NULL
           AND template_code = 'OFFER_LETTER_NOTIFICATION'
           AND channel = 'EMAIL'
           AND locale = 'en-IN'
           AND is_active = TRUE
           AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION 'OFFER_LETTER_NOTIFICATION platform template was not updated.';
    END IF;
END
$$;
