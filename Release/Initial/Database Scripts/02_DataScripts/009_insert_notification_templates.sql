-- =============================================================================
-- 009_insert_notification_templates.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Seed the platform-default e-mail templates (tenant_id IS NULL).
-- Run as       : rms_platform
-- Idempotent   : yes - ON CONFLICT targets uq_notification_templates_platform
--
-- Why this script exists outside the eight scripts originally listed:
--   Notification templates are environment-independent MASTER data, so they
--   cannot live in 008_seed_development_data.sql (which refuses to run outside
--   development), and they are not reference lookups either. Giving them their
--   own script keeps one purpose per script.
--
-- Content rules, enforced by review and by the notification module tests:
--   * No salary figures, CTC values or offer amounts in any body.
--   * No evaluation scores, ratings or reviewer comments.
--   * No passwords, OTPs or Cognito verification codes - Cognito owns those.
--   * The interview link is the only place a token ever appears. It is
--     short-lived, single-use, revocable, and never written to a log.
--
-- A tenant may override any template by inserting a row with the same
-- (template_code, channel, locale) and its own tenant_id.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

INSERT INTO rms.notification_templates
    (tenant_id, template_code, channel, locale, subject_template, body_text_template, description)
VALUES

-- ---------------------------------------------------------------------------
-- Staff invitations and account notices
-- ---------------------------------------------------------------------------
(NULL, 'COMPANY_ADMIN_INVITATION', 'EMAIL', 'en-IN',
 'You have been invited to administer {{companyName}} on {{platformName}}',
 E'Hello {{firstName}},\n\n'
 || E'{{invitedByName}} has created an administrator account for you on {{platformName}} for {{companyName}}.\n\n'
 || E'Sign in here: {{loginUrl}}\n\n'
 || E'Use the "Forgot password" link on the sign-in page to set your password. For your security this platform never sends passwords by e-mail.\n\n'
 || E'If you were not expecting this invitation, please contact {{supportEmail}}.\n\n'
 || E'{{platformName}}',
 'Sent when a Super Admin creates the first Company Admin for a new company.'),

(NULL, 'USER_INVITATION', 'EMAIL', 'en-IN',
 'Your {{companyName}} recruitment account is ready',
 E'Hello {{firstName}},\n\n'
 || E'{{invitedByName}} has created a {{roleNames}} account for you on the {{companyName}} recruitment platform.\n\n'
 || E'Sign in here: {{loginUrl}}\n\n'
 || E'Use the "Forgot password" link to set your password. We never send passwords by e-mail.\n\n'
 || E'If you were not expecting this, contact your administrator at {{companyContactEmail}}.\n\n'
 || E'{{companyName}}',
 'Sent when a Company Admin creates a Recruiter, Interview Panel or HR user.'),

(NULL, 'ACCOUNT_DISABLED', 'EMAIL', 'en-IN',
 'Your {{companyName}} recruitment account has been disabled',
 E'Hello {{firstName}},\n\n'
 || E'Your access to the {{companyName}} recruitment platform has been disabled by an administrator.\n\n'
 || E'If you believe this is a mistake, please contact {{companyContactEmail}}.\n\n'
 || E'{{companyName}}',
 'Sent when a user is disabled or when tenant-wide login is turned off.'),

(NULL, 'PASSWORD_RESET_INITIATED', 'EMAIL', 'en-IN',
 'A password reset was requested for your {{platformName}} account',
 E'Hello {{firstName}},\n\n'
 || E'An administrator started a password reset for your account at {{requestedAt}}.\n\n'
 || E'You will receive a separate message containing a verification code. That message comes from our identity provider and is the only place the code appears.\n\n'
 || E'If you did not expect this, contact {{supportEmail}} immediately.\n\n'
 || E'{{platformName}}',
 'Courtesy notice only. The reset code is sent and owned by Amazon Cognito and never passes through this application.'),

-- ---------------------------------------------------------------------------
-- Candidate assessment
-- ---------------------------------------------------------------------------
(NULL, 'CANDIDATE_INTERVIEW_INVITATION', 'EMAIL', 'en-IN',
 'Your online assessment for {{jobTitle}} at {{companyName}}',
 E'Hello {{candidateFirstName}},\n\n'
 || E'Thank you for your interest in the {{jobTitle}} role at {{companyName}}.\n\n'
 || E'Please complete your online assessment using the personal link below.\n\n'
 || E'{{interviewUrl}}\n\n'
 || E'Details\n'
 || E'  Questions   : {{questionCount}}\n'
 || E'  Time limit  : {{timeLimitMinutes}} minutes\n'
 || E'  Valid until : {{expiresAt}}\n\n'
 || E'Before you start\n'
 || E'  - Use a device with a stable internet connection.\n'
 || E'  - {{#if requiresCamera}}Allow camera and microphone access for the video questions.{{/if}}\n'
 || E'  - Your progress is saved automatically as you answer.\n\n'
 || E'This link is personal to you, can be used once and expires at the time shown above. Please do not forward it.\n\n'
 || E'If you have any difficulty, contact {{recruiterEmail}}.\n\n'
 || E'{{companyName}}',
 'The interview URL embeds the one-time access token. Only its SHA-256 hash is stored and the URL is never logged.'),

(NULL, 'INTERVIEW_REMINDER', 'EMAIL', 'en-IN',
 'Reminder: your assessment for {{jobTitle}} expires {{expiresAt}}',
 E'Hello {{candidateFirstName}},\n\n'
 || E'This is a reminder that your online assessment for the {{jobTitle}} role at {{companyName}} has not been completed yet.\n\n'
 || E'{{interviewUrl}}\n\n'
 || E'The link expires at {{expiresAt}}. After that you will need a new invitation from the recruitment team.\n\n'
 || E'{{companyName}}',
 'Sent once by the reminder worker before an interview link expires.'),

(NULL, 'INTERVIEW_SUBMITTED', 'EMAIL', 'en-IN',
 'We have received your assessment for {{jobTitle}}',
 E'Hello {{candidateFirstName}},\n\n'
 || E'Thank you. Your assessment for the {{jobTitle}} role at {{companyName}} was submitted successfully on {{submittedAt}}.\n\n'
 || E'Reference: {{interviewReference}}\n\n'
 || E'Our team will review your responses and get back to you. No further action is needed right now.\n\n'
 || E'{{companyName}}',
 'Confirmation only. Deliberately carries no score, rating or result.'),

(NULL, 'CANDIDATE_SELECTION_STATUS', 'EMAIL', 'en-IN',
 'Update on your application for {{jobTitle}} at {{companyName}}',
 E'Hello {{candidateFirstName}},\n\n'
 || E'There is an update on your application for the {{jobTitle}} role at {{companyName}}.\n\n'
 || E'Current status: {{statusLabel}}\n\n'
 || E'{{statusMessage}}\n\n'
 || E'You can check your application status at any time at {{statusPortalUrl}}.\n\n'
 || E'{{companyName}}',
 'Status transitions only. Never carries reviewer comments, ratings or salary information.'),

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------
(NULL, 'OFFER_LETTER_NOTIFICATION', 'EMAIL', 'en-IN',
 'Your offer from {{companyName}}',
 E'Hello {{candidateFirstName}},\n\n'
 || E'We are delighted to make you an offer for the {{designation}} role at {{companyName}}.\n\n'
 || E'Your offer letter is available through the secure link below. You will be asked to verify your identity before it opens.\n\n'
 || E'{{offerPortalUrl}}\n\n'
 || E'Please respond by {{offerValidUntil}}.\n\n'
 || E'If you have any questions, contact {{hrContactEmail}}.\n\n'
 || E'{{companyName}}',
 'The offer PDF is delivered through a short-lived presigned link behind identity verification. Compensation figures never appear in the e-mail body.'),

(NULL, 'OFFER_STATUS_CHANGED', 'EMAIL', 'en-IN',
 'Offer {{offerReference}} is now {{statusLabel}}',
 E'Hello {{hrFirstName}},\n\n'
 || E'Offer {{offerReference}} for {{candidateName}} ({{designation}}) is now {{statusLabel}}.\n\n'
 || E'Open it here: {{offerUrl}}\n\n'
 || E'{{companyName}} recruitment platform',
 'Internal notification to the owning HR user. Carries no compensation detail.'),

-- ---------------------------------------------------------------------------
-- Subscription and entitlements
-- ---------------------------------------------------------------------------
(NULL, 'SUBSCRIPTION_LIMIT_WARNING', 'EMAIL', 'en-IN',
 '{{companyName}} is approaching its {{featureName}} limit',
 E'Hello {{firstName}},\n\n'
 || E'{{companyName}} has used {{usedQuantity}} of {{limitQuantity}} {{featureUnit}} on the {{planName}} plan for the period ending {{periodEnd}}.\n\n'
 || E'To avoid interruption, review your plan at {{billingUrl}}.\n\n'
 || E'{{platformName}}',
 'Sent at the configured usage threshold for a metered entitlement.'),

(NULL, 'SUBSCRIPTION_STATUS_CHANGED', 'EMAIL', 'en-IN',
 '{{companyName}} subscription is now {{statusLabel}}',
 E'Hello {{firstName}},\n\n'
 || E'The {{planName}} subscription for {{companyName}} is now {{statusLabel}}.\n\n'
 || E'{{statusMessage}}\n\n'
 || E'Manage your subscription at {{billingUrl}}.\n\n'
 || E'{{platformName}}',
 'Sent when a subscription moves between TRIALING, ACTIVE, PAST_DUE, GRACE, SUSPENDED, CANCELLED or EXPIRED.')

ON CONFLICT (template_code, channel, locale) WHERE tenant_id IS NULL AND is_deleted = FALSE
DO UPDATE
   SET subject_template   = EXCLUDED.subject_template,
       body_text_template = EXCLUDED.body_text_template,
       description        = EXCLUDED.description,
       is_active          = TRUE;

-- -----------------------------------------------------------------------------
-- Verification
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_missing text;
    v_count   integer;
BEGIN
    SELECT string_agg(code, ', ')
      INTO v_missing
      FROM unnest(ARRAY[
            'COMPANY_ADMIN_INVITATION', 'USER_INVITATION', 'ACCOUNT_DISABLED',
            'PASSWORD_RESET_INITIATED', 'CANDIDATE_INTERVIEW_INVITATION',
            'INTERVIEW_REMINDER', 'INTERVIEW_SUBMITTED', 'CANDIDATE_SELECTION_STATUS',
            'OFFER_LETTER_NOTIFICATION', 'OFFER_STATUS_CHANGED',
            'SUBSCRIPTION_LIMIT_WARNING', 'SUBSCRIPTION_STATUS_CHANGED']) AS code
     WHERE NOT EXISTS (
            SELECT 1 FROM rms.notification_templates t
             WHERE t.template_code = code AND t.tenant_id IS NULL AND t.is_deleted = FALSE);

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'Missing platform notification templates: %', v_missing;
    END IF;

    SELECT count(*) INTO v_count
      FROM rms.notification_templates
     WHERE tenant_id IS NULL AND is_deleted = FALSE;

    RAISE NOTICE 'Platform notification templates seeded (%).', v_count;
END
$$;
