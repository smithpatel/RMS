-- =============================================================================
-- 004_create_tables.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Create every application table.
-- Run as       : rms_migrator (inherits rms_owner)
-- Connect to   : the `rms` database
-- Idempotent   : yes (CREATE TABLE IF NOT EXISTS)
--
-- Conventions
--   * snake_case identifiers
--   * UUID primary keys defaulting to gen_random_uuid()
--   * timestamptz for every point in time
--   * numeric(19,2) for money, numeric(5,2) for years of experience
--   * jsonb only for flexible metadata that is not queried relationally
--
-- Tenant-owned tables carry the standard audit block:
--   id, tenant_id, created_at, created_by, updated_at, updated_by,
--   deleted_at, deleted_by, is_deleted, version
--
-- Platform-global tables omit tenant_id. Each one carries a COMMENT stating
-- why, as required by the database standards.
--
-- Foreign keys, check constraints and unique constraints live in
-- 005_create_constraints.sql. Indexes live in 006_create_indexes.sql.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

-- #############################################################################
-- SECTION A - PLATFORM AND TENANCY
-- #############################################################################

-- -----------------------------------------------------------------------------
-- tenants
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.tenants (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_code             TEXT        NOT NULL,
    display_name            TEXT        NOT NULL,
    tenant_type             TEXT        NOT NULL DEFAULT 'CUSTOMER',
    status                  TEXT        NOT NULL DEFAULT 'ACTIVE',
    login_enabled           BOOLEAN     NOT NULL DEFAULT TRUE,
    login_disabled_reason   TEXT        NULL,
    data_region             TEXT        NOT NULL DEFAULT 'ap-south-1',
    provisioned_at          TIMESTAMPTZ NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_tenants PRIMARY KEY (id)
);

COMMENT ON TABLE rms.tenants IS
    'Platform-global by design: this table DEFINES the tenant boundary, so it cannot itself carry a tenant_id. Its RLS policy restricts ordinary roles to the row whose id equals the current tenant context.';
COMMENT ON COLUMN rms.tenants.tenant_type IS 'PLATFORM (the Super Admin home tenant) or CUSTOMER.';
COMMENT ON COLUMN rms.tenants.login_enabled IS 'When FALSE every API call for this tenant is rejected while all data is retained.';

-- -----------------------------------------------------------------------------
-- tenant_status_history
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.tenant_status_history (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    previous_status     TEXT        NULL,
    new_status          TEXT        NOT NULL,
    previous_login_enabled BOOLEAN  NULL,
    new_login_enabled   BOOLEAN     NOT NULL,
    reason              TEXT        NULL,
    changed_by          UUID        NULL,
    changed_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE rms.tenant_status_history IS 'Append-only history of tenant status / login-enabled transitions. No soft delete: immutable audit record.';

-- -----------------------------------------------------------------------------
-- companies
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.companies (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    company_code            TEXT        NOT NULL,
    legal_name              TEXT        NOT NULL,
    display_name            TEXT        NOT NULL,
    registration_number     TEXT        NULL,
    tax_identifier          TEXT        NULL,
    industry                TEXT        NULL,
    website_url             TEXT        NULL,
    logo_file_asset_id      UUID        NULL,
    address_line1           TEXT        NULL,
    address_line2           TEXT        NULL,
    city                    TEXT        NULL,
    state_province          TEXT        NULL,
    postal_code             TEXT        NULL,
    country_code            CHAR(2)     NULL,
    primary_contact_name    TEXT        NULL,
    primary_contact_email   TEXT        NULL,
    primary_contact_phone   TEXT        NULL,
    billing_contact_email   TEXT        NULL,
    default_currency_code   CHAR(3)     NOT NULL DEFAULT 'INR',
    default_timezone        TEXT        NOT NULL DEFAULT 'Asia/Kolkata',
    status                  TEXT        NOT NULL DEFAULT 'ACTIVE',
    onboarded_at            TIMESTAMPTZ NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_companies PRIMARY KEY (id)
);

COMMENT ON TABLE rms.companies IS 'Customer company profile. Exactly one company row per tenant in the initial release.';

-- -----------------------------------------------------------------------------
-- company_settings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.company_settings (
    id                                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                           UUID        NOT NULL,
    company_id                          UUID        NOT NULL,
    interview_link_ttl_hours            INTEGER     NOT NULL DEFAULT 72,
    allow_interview_resume              BOOLEAN     NOT NULL DEFAULT TRUE,
    interview_navigation_mode           TEXT        NOT NULL DEFAULT 'ONE_AT_A_TIME',
    require_candidate_consent           BOOLEAN     NOT NULL DEFAULT TRUE,
    auto_save_interval_seconds          INTEGER     NOT NULL DEFAULT 15,
    default_rating_type                 TEXT        NOT NULL DEFAULT 'ONE_TO_FIVE',
    recruiter_can_view_salary_default   BOOLEAN     NOT NULL DEFAULT FALSE,
    panel_can_view_salary_default       BOOLEAN     NOT NULL DEFAULT FALSE,
    hr_can_view_salary_default          BOOLEAN     NOT NULL DEFAULT TRUE,
    candidate_data_retention_days       INTEGER     NOT NULL DEFAULT 1095,
    video_retention_days                INTEGER     NOT NULL DEFAULT 365,
    notification_sender_name            TEXT        NULL,
    metadata                            JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at                          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                          UUID        NULL,
    updated_at                          TIMESTAMPTZ NULL,
    updated_by                          UUID        NULL,
    deleted_at                          TIMESTAMPTZ NULL,
    deleted_by                          UUID        NULL,
    is_deleted                          BOOLEAN     NOT NULL DEFAULT FALSE,
    version                             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_company_settings PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- company_domains
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.company_domains (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    company_id          UUID        NOT NULL,
    domain_name         TEXT        NOT NULL,
    domain_normalized   TEXT        GENERATED ALWAYS AS (lower(btrim(domain_name))) STORED,
    is_primary          BOOLEAN     NOT NULL DEFAULT FALSE,
    is_verified         BOOLEAN     NOT NULL DEFAULT FALSE,
    verified_at         TIMESTAMPTZ NULL,
    verification_token_hash TEXT    NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_company_domains PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.company_domains.verification_token_hash IS 'SHA-256 of the DNS/email verification token. The raw token is never stored.';

-- -----------------------------------------------------------------------------
-- company_branding
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.company_branding (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    company_id              UUID        NOT NULL,
    primary_color           TEXT        NULL,
    secondary_color         TEXT        NULL,
    accent_color            TEXT        NULL,
    logo_file_asset_id      UUID        NULL,
    logo_dark_file_asset_id UUID        NULL,
    favicon_file_asset_id   UUID        NULL,
    email_header_html       TEXT        NULL,
    email_footer_html       TEXT        NULL,
    candidate_portal_title  TEXT        NULL,
    candidate_welcome_text  TEXT        NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_company_branding PRIMARY KEY (id)
);

-- #############################################################################
-- SECTION B - IDENTITY AND AUTHORIZATION
-- #############################################################################

-- -----------------------------------------------------------------------------
-- users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.users (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    email                   TEXT        NOT NULL,
    email_normalized        TEXT        GENERATED ALWAYS AS (lower(btrim(email))) STORED,
    email_verified          BOOLEAN     NOT NULL DEFAULT FALSE,
    first_name              TEXT        NOT NULL,
    middle_name             TEXT        NULL,
    last_name               TEXT        NOT NULL,
    employee_id             TEXT        NULL,
    display_name            TEXT        NULL,
    mobile_number           TEXT        NULL,
    mobile_normalized       TEXT        GENERATED ALWAYS AS (regexp_replace(COALESCE(mobile_number, ''), '[^0-9]', '', 'g')) STORED,
    job_title               TEXT        NULL,
    department              TEXT        NULL,
    avatar_file_asset_id    UUID        NULL,
    user_type               TEXT        NOT NULL DEFAULT 'EMPLOYEE',
    status                  TEXT        NOT NULL DEFAULT 'INVITED',
    is_enabled              BOOLEAN     NOT NULL DEFAULT TRUE,
    locale                  TEXT        NOT NULL DEFAULT 'en-IN',
    timezone                TEXT        NULL,
    last_login_at           TIMESTAMPTZ NULL,
    invited_at              TIMESTAMPTZ NULL,
    activated_at            TIMESTAMPTZ NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_users PRIMARY KEY (id)
);

COMMENT ON TABLE rms.users IS
    'Application user record. Deliberately tenant-owned so RLS protects it directly: a Company Admin can never enumerate another company''s users even if an application-layer filter is missed. Credentials live only in Amazon Cognito.';
COMMENT ON COLUMN rms.users.user_type IS 'EMPLOYEE (staff user signing in through Cognito) or CANDIDATE (accesses the platform through an interview access token only).';

-- -----------------------------------------------------------------------------
-- user_tenant_memberships
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.user_tenant_memberships (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    user_id             UUID        NOT NULL,
    membership_status   TEXT        NOT NULL DEFAULT 'ACTIVE',
    is_enabled          BOOLEAN     NOT NULL DEFAULT TRUE,
    is_primary          BOOLEAN     NOT NULL DEFAULT TRUE,
    joined_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    disabled_at         TIMESTAMPTZ NULL,
    disabled_reason     TEXT        NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_user_tenant_memberships PRIMARY KEY (id)
);

COMMENT ON TABLE rms.user_tenant_memberships IS 'Grants a user access to a tenant. Membership must be ACTIVE and enabled for any tenant-scoped API call to succeed.';

-- -----------------------------------------------------------------------------
-- cognito_identity_links
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.cognito_identity_links (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    cognito_sub             TEXT        NOT NULL,
    cognito_username        TEXT        NULL,
    user_pool_id            TEXT        NOT NULL,
    user_id                 UUID        NOT NULL,
    tenant_id               UUID        NOT NULL,
    email_at_link_time      TEXT        NOT NULL,
    is_active               BOOLEAN     NOT NULL DEFAULT TRUE,
    linked_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    unlinked_at             TIMESTAMPTZ NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    CONSTRAINT pk_cognito_identity_links PRIMARY KEY (id)
);

COMMENT ON TABLE rms.cognito_identity_links IS
    'Platform-global by design: identity resolution happens BEFORE a tenant context exists, so this table cannot be read under a tenant RLS policy. It is readable only by rms_platform and contains no business data beyond the sub -> user mapping. tenant_id is denormalised here purely to seed the tenant context after authentication.';

-- -----------------------------------------------------------------------------
-- roles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.roles (
    id              UUID        NOT NULL DEFAULT gen_random_uuid(),
    role_code       TEXT        NOT NULL,
    display_name    TEXT        NOT NULL,
    description     TEXT        NULL,
    scope           TEXT        NOT NULL DEFAULT 'TENANT',
    is_system       BOOLEAN     NOT NULL DEFAULT TRUE,
    is_assignable   BOOLEAN     NOT NULL DEFAULT TRUE,
    sort_order      INTEGER     NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NULL,
    CONSTRAINT pk_roles PRIMARY KEY (id)
);

COMMENT ON TABLE rms.roles IS 'Platform-global by design: the role catalogue is identical for every tenant and is managed only by platform releases. Tenant-specific role assignment lives in rms.user_roles.';
COMMENT ON COLUMN rms.roles.scope IS 'PLATFORM (SUPER_ADMIN) or TENANT (all other roles).';

-- -----------------------------------------------------------------------------
-- permissions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.permissions (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    permission_code     TEXT        NOT NULL,
    resource            TEXT        NOT NULL,
    action              TEXT        NOT NULL,
    display_name        TEXT        NOT NULL,
    description         TEXT        NULL,
    is_sensitive        BOOLEAN     NOT NULL DEFAULT FALSE,
    requires_assignment BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NULL,
    CONSTRAINT pk_permissions PRIMARY KEY (id)
);

COMMENT ON TABLE rms.permissions IS 'Platform-global by design: the permission vocabulary is defined by the application code and must be identical across tenants.';
COMMENT ON COLUMN rms.permissions.requires_assignment IS 'TRUE when holding the permission is not sufficient: the user must also be assigned to the specific job / candidate resource.';
COMMENT ON COLUMN rms.permissions.is_sensitive IS 'TRUE for permissions whose use is always written to rms.audit_logs (for example salary.view).';

-- -----------------------------------------------------------------------------
-- role_permissions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.role_permissions (
    id              UUID        NOT NULL DEFAULT gen_random_uuid(),
    role_id         UUID        NOT NULL,
    permission_id   UUID        NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT pk_role_permissions PRIMARY KEY (id)
);

COMMENT ON TABLE rms.role_permissions IS 'Platform-global by design: the default role -> permission matrix ships with the product. Tenant deviations are expressed through job-level assignment and entitlements, not by editing this table.';

-- -----------------------------------------------------------------------------
-- user_roles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.user_roles (
    id              UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id       UUID        NOT NULL,
    user_id         UUID        NOT NULL,
    role_id         UUID        NOT NULL,
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    assigned_by     UUID        NULL,
    expires_at      TIMESTAMPTZ NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by      UUID        NULL,
    updated_at      TIMESTAMPTZ NULL,
    updated_by      UUID        NULL,
    deleted_at      TIMESTAMPTZ NULL,
    deleted_by      UUID        NULL,
    is_deleted      BOOLEAN     NOT NULL DEFAULT FALSE,
    version         INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_user_roles PRIMARY KEY (id)
);

COMMENT ON TABLE rms.user_roles IS 'A user may hold several roles inside the same tenant.';

-- -----------------------------------------------------------------------------
-- user_status_history
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.user_status_history (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    user_id             UUID        NOT NULL,
    previous_status     TEXT        NULL,
    new_status          TEXT        NOT NULL,
    previous_is_enabled BOOLEAN     NULL,
    new_is_enabled      BOOLEAN     NOT NULL,
    reason              TEXT        NULL,
    changed_by          UUID        NULL,
    changed_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE rms.user_status_history IS 'Append-only. No soft delete: immutable audit record.';

-- -----------------------------------------------------------------------------
-- password_reset_audit
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.password_reset_audit (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    user_id             UUID        NOT NULL,
    initiated_by        UUID        NULL,
    initiation_channel  TEXT        NOT NULL,
    cognito_outcome     TEXT        NOT NULL,
    failure_code        TEXT        NULL,
    source_ip_hash      TEXT        NULL,
    user_agent_hash     TEXT        NULL,
    correlation_id      TEXT        NULL,
    occurred_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE rms.password_reset_audit IS
    'Metadata only. Reset codes, tokens, links and passwords are NEVER stored here - Cognito owns the reset secret end to end. IP and user agent are stored as salted hashes.';

-- #############################################################################
-- SECTION C - SUBSCRIPTIONS AND ENTITLEMENTS
-- #############################################################################

-- -----------------------------------------------------------------------------
-- subscription_plans
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.subscription_plans (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    plan_code               TEXT        NOT NULL,
    display_name            TEXT        NOT NULL,
    description             TEXT        NULL,
    billing_interval        TEXT        NOT NULL DEFAULT 'MONTH',
    price_amount            NUMERIC(19,2) NOT NULL DEFAULT 0.00,
    currency_code           CHAR(3)     NOT NULL DEFAULT 'INR',
    trial_period_days       INTEGER     NOT NULL DEFAULT 0,
    is_public               BOOLEAN     NOT NULL DEFAULT TRUE,
    is_active               BOOLEAN     NOT NULL DEFAULT TRUE,
    sort_order              INTEGER     NOT NULL DEFAULT 0,
    stripe_product_id       TEXT        NULL,
    stripe_price_id         TEXT        NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    CONSTRAINT pk_subscription_plans PRIMARY KEY (id)
);

COMMENT ON TABLE rms.subscription_plans IS 'Platform-global by design: the plan catalogue is owned by the platform and is offered to every tenant.';

-- -----------------------------------------------------------------------------
-- feature_definitions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.feature_definitions (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    feature_code        TEXT        NOT NULL,
    display_name        TEXT        NOT NULL,
    description         TEXT        NULL,
    value_type          TEXT        NOT NULL,
    default_value       TEXT        NOT NULL,
    unit                TEXT        NULL,
    is_metered          BOOLEAN     NOT NULL DEFAULT FALSE,
    reset_period        TEXT        NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NULL,
    CONSTRAINT pk_feature_definitions PRIMARY KEY (id)
);

COMMENT ON TABLE rms.feature_definitions IS 'Platform-global by design: the feature vocabulary is defined by the application code.';
COMMENT ON COLUMN rms.feature_definitions.value_type IS 'BOOLEAN, INTEGER or STRING. Values are stored as text and parsed by the entitlement service.';
COMMENT ON COLUMN rms.feature_definitions.reset_period IS 'NULL for non-metered features, otherwise DAY, MONTH or YEAR.';

-- -----------------------------------------------------------------------------
-- subscription_plan_features
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.subscription_plan_features (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    subscription_plan_id    UUID        NOT NULL,
    feature_definition_id   UUID        NOT NULL,
    feature_value           TEXT        NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NULL,
    CONSTRAINT pk_subscription_plan_features PRIMARY KEY (id)
);

COMMENT ON TABLE rms.subscription_plan_features IS 'Platform-global by design: it describes the plan catalogue, not tenant data.';

-- -----------------------------------------------------------------------------
-- subscriptions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.subscriptions (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    subscription_plan_id    UUID        NOT NULL,
    status                  TEXT        NOT NULL DEFAULT 'TRIALING',
    source                  TEXT        NOT NULL DEFAULT 'MANUAL',
    current_period_start    TIMESTAMPTZ NOT NULL DEFAULT now(),
    current_period_end      TIMESTAMPTZ NULL,
    trial_ends_at           TIMESTAMPTZ NULL,
    grace_period_ends_at    TIMESTAMPTZ NULL,
    cancel_at_period_end    BOOLEAN     NOT NULL DEFAULT FALSE,
    cancelled_at            TIMESTAMPTZ NULL,
    cancellation_reason     TEXT        NULL,
    activated_at            TIMESTAMPTZ NULL,
    notes                   TEXT        NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_subscriptions PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.subscriptions.source IS 'MANUAL (assigned by a Super Admin) or STRIPE (driven by webhook events).';

-- -----------------------------------------------------------------------------
-- tenant_feature_overrides
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.tenant_feature_overrides (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    feature_definition_id   UUID        NOT NULL,
    feature_value           TEXT        NOT NULL,
    reason                  TEXT        NULL,
    effective_from          TIMESTAMPTZ NOT NULL DEFAULT now(),
    effective_until         TIMESTAMPTZ NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_tenant_feature_overrides PRIMARY KEY (id)
);

COMMENT ON TABLE rms.tenant_feature_overrides IS 'Super Admin override of a plan feature for one tenant. Takes precedence over the plan value inside the effective window.';

-- -----------------------------------------------------------------------------
-- entitlement_usage
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.entitlement_usage (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    feature_definition_id   UUID        NOT NULL,
    period_start            TIMESTAMPTZ NOT NULL,
    period_end              TIMESTAMPTZ NOT NULL,
    used_quantity           BIGINT      NOT NULL DEFAULT 0,
    limit_quantity          BIGINT      NULL,
    last_incremented_at     TIMESTAMPTZ NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_entitlement_usage PRIMARY KEY (id)
);

COMMENT ON TABLE rms.entitlement_usage IS 'Per-tenant metered usage for the current entitlement period. No soft delete: usage rows are rolled over, never deleted.';

-- -----------------------------------------------------------------------------
-- stripe_customers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.stripe_customers (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    stripe_customer_id      TEXT        NOT NULL,
    billing_email           TEXT        NULL,
    default_payment_method  TEXT        NULL,
    livemode                BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_stripe_customers PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- stripe_subscriptions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.stripe_subscriptions (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    subscription_id             UUID        NULL,
    stripe_subscription_id      TEXT        NOT NULL,
    stripe_customer_id          TEXT        NOT NULL,
    stripe_price_id             TEXT        NULL,
    stripe_status               TEXT        NOT NULL,
    current_period_start        TIMESTAMPTZ NULL,
    current_period_end          TIMESTAMPTZ NULL,
    cancel_at_period_end        BOOLEAN     NOT NULL DEFAULT FALSE,
    latest_invoice_id           TEXT        NULL,
    latest_invoice_status       TEXT        NULL,
    last_synced_at              TIMESTAMPTZ NULL,
    livemode                    BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    deleted_at                  TIMESTAMPTZ NULL,
    deleted_by                  UUID        NULL,
    is_deleted                  BOOLEAN     NOT NULL DEFAULT FALSE,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_stripe_subscriptions PRIMARY KEY (id)
);

COMMENT ON TABLE rms.stripe_subscriptions IS 'Mirror of Stripe state. Never the authoritative source for feature access - rms.subscriptions plus entitlements are.';

-- -----------------------------------------------------------------------------
-- stripe_webhook_events
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.stripe_webhook_events (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    stripe_event_id     TEXT        NOT NULL,
    event_type          TEXT        NOT NULL,
    api_version         TEXT        NULL,
    livemode            BOOLEAN     NOT NULL DEFAULT FALSE,
    tenant_id           UUID        NULL,
    payload             JSONB       NOT NULL,
    signature_verified  BOOLEAN     NOT NULL DEFAULT FALSE,
    processing_status   TEXT        NOT NULL DEFAULT 'RECEIVED',
    processed_at        TIMESTAMPTZ NULL,
    attempt_count       INTEGER     NOT NULL DEFAULT 0,
    last_error          TEXT        NULL,
    received_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT pk_stripe_webhook_events PRIMARY KEY (id)
);

COMMENT ON TABLE rms.stripe_webhook_events IS
    'Platform-global by design: webhooks arrive without a tenant context and must be stored before the tenant can be resolved. The unique index on stripe_event_id provides webhook idempotency. Written only by rms_platform.';

-- #############################################################################
-- SECTION D - REFERENCE DATA
-- #############################################################################

-- -----------------------------------------------------------------------------
-- lookup_lists
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.lookup_lists (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    list_code           TEXT        NOT NULL,
    display_name        TEXT        NOT NULL,
    description         TEXT        NULL,
    is_system           BOOLEAN     NOT NULL DEFAULT TRUE,
    allows_tenant_entries BOOLEAN   NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NULL,
    CONSTRAINT pk_lookup_lists PRIMARY KEY (id)
);

COMMENT ON TABLE rms.lookup_lists IS 'Platform-global by design: list codes are referenced by application code and must be identical across tenants.';
COMMENT ON COLUMN rms.lookup_lists.allows_tenant_entries IS 'TRUE for open vocabularies such as TECHNOLOGY where a tenant may add its own entries.';

-- -----------------------------------------------------------------------------
-- lookup_entries
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.lookup_entries (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    lookup_list_id      UUID        NOT NULL,
    tenant_id           UUID        NULL,
    entry_code          TEXT        NOT NULL,
    display_name        TEXT        NOT NULL,
    description         TEXT        NULL,
    parent_entry_id     UUID        NULL,
    numeric_value       NUMERIC(19,4) NULL,
    sort_order          INTEGER     NOT NULL DEFAULT 0,
    is_system           BOOLEAN     NOT NULL DEFAULT TRUE,
    is_active           BOOLEAN     NOT NULL DEFAULT TRUE,
    metadata            JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_lookup_entries PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.lookup_entries.tenant_id IS
    'NULL for platform-supplied entries that every tenant can read; set for tenant-authored entries. The RLS policy allows tenant_id IS NULL OR tenant_id = current tenant, and only allows writes where tenant_id = current tenant.';

-- #############################################################################
-- SECTION E - RECRUITMENT
-- #############################################################################

-- -----------------------------------------------------------------------------
-- job_requirements
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.job_requirements (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    job_reference_number    TEXT        NOT NULL,
    job_title               TEXT        NOT NULL,
    department              TEXT        NULL,
    technology_entry_id     UUID        NULL,
    employment_type         TEXT        NOT NULL DEFAULT 'FULL_TIME',
    work_mode               TEXT        NOT NULL DEFAULT 'OFFICE',
    job_status              TEXT        NOT NULL DEFAULT 'DRAFT',
    experience_level_entry_id UUID      NULL,
    min_experience_years    NUMERIC(5,2) NOT NULL DEFAULT 0,
    max_experience_years    NUMERIC(5,2) NULL,
    description             TEXT        NOT NULL,
    responsibilities        TEXT        NULL,
    qualifications          TEXT        NULL,
    location_city           TEXT        NULL,
    location_state          TEXT        NULL,
    location_country_code   CHAR(2)     NULL,
    number_of_positions     INTEGER     NOT NULL DEFAULT 1,
    positions_filled        INTEGER     NOT NULL DEFAULT 0,
    min_salary              NUMERIC(19,2) NULL,
    max_salary              NUMERIC(19,2) NULL,
    salary_currency_code    CHAR(3)     NULL,
    salary_period           TEXT        NOT NULL DEFAULT 'ANNUAL',
    opening_date            DATE        NULL,
    closing_date            DATE        NULL,
    published_at            TIMESTAMPTZ NULL,
    closed_at               TIMESTAMPTZ NULL,
    hiring_manager_user_id  UUID        NULL,
    default_question_set_version_id UUID NULL,
    search_vector           TSVECTOR    NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_job_requirements PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- job_required_skills
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.job_required_skills (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    job_requirement_id  UUID        NOT NULL,
    skill_name          TEXT        NOT NULL,
    skill_normalized    TEXT        GENERATED ALWAYS AS (lower(btrim(skill_name))) STORED,
    is_mandatory        BOOLEAN     NOT NULL DEFAULT TRUE,
    min_years           NUMERIC(5,2) NULL,
    weight              INTEGER     NOT NULL DEFAULT 1,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_job_required_skills PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- job_recruiters / job_interview_panels / job_hr_users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.job_recruiters (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    job_requirement_id  UUID        NOT NULL,
    user_id             UUID        NOT NULL,
    is_primary          BOOLEAN     NOT NULL DEFAULT FALSE,
    assigned_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    assigned_by         UUID        NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_job_recruiters PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS rms.job_interview_panels (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    job_requirement_id  UUID        NOT NULL,
    user_id             UUID        NOT NULL,
    panel_round         INTEGER     NOT NULL DEFAULT 1,
    is_lead             BOOLEAN     NOT NULL DEFAULT FALSE,
    assigned_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    assigned_by         UUID        NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_job_interview_panels PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS rms.job_hr_users (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    job_requirement_id  UUID        NOT NULL,
    user_id             UUID        NOT NULL,
    is_primary          BOOLEAN     NOT NULL DEFAULT FALSE,
    assigned_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    assigned_by         UUID        NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_job_hr_users PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- job_salary_permissions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.job_salary_permissions (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    job_requirement_id          UUID        NOT NULL,
    panel_can_view_salary       BOOLEAN     NOT NULL DEFAULT FALSE,
    panel_can_update_salary     BOOLEAN     NOT NULL DEFAULT FALSE,
    hr_can_view_salary          BOOLEAN     NOT NULL DEFAULT TRUE,
    hr_can_update_salary        BOOLEAN     NOT NULL DEFAULT FALSE,
    recruiter_can_view_salary   BOOLEAN     NOT NULL DEFAULT FALSE,
    recruiter_can_update_salary BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    deleted_at                  TIMESTAMPTZ NULL,
    deleted_by                  UUID        NULL,
    is_deleted                  BOOLEAN     NOT NULL DEFAULT FALSE,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_job_salary_permissions PRIMARY KEY (id)
);

COMMENT ON TABLE rms.job_salary_permissions IS 'Per-job salary visibility matrix. Enforced server side; salary fields are omitted from response DTOs when the check fails.';

-- -----------------------------------------------------------------------------
-- candidates
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.candidates (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    candidate_reference_number  TEXT        NOT NULL,
    first_name                  TEXT        NOT NULL,
    middle_name                 TEXT        NULL,
    last_name                   TEXT        NOT NULL,
    full_name                   TEXT        GENERATED ALWAYS AS (
                                    btrim(first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name)
                                ) STORED,
    email                       TEXT        NOT NULL,
    email_normalized            TEXT        GENERATED ALWAYS AS (lower(btrim(email))) STORED,
    mobile_number               TEXT        NOT NULL,
    mobile_country_code         TEXT        NULL,
    mobile_normalized           TEXT        GENERATED ALWAYS AS (regexp_replace(mobile_number, '[^0-9]', '', 'g')) STORED,
    alternate_email             TEXT        NULL,
    date_of_birth               DATE        NULL,
    blood_group                 TEXT        NULL,
    employee_id                 TEXT        NULL,
    laptop_serial_number        TEXT        NULL,
    emergency_contact_name      TEXT        NULL,
    emergency_contact_relationship TEXT     NULL,
    emergency_contact_number    TEXT        NULL,
    bank_account_holder_name   TEXT        NULL,
    bank_name                   TEXT        NULL,
    bank_branch_name            TEXT        NULL,
    bank_account_number         TEXT        NULL,
    bank_ifsc_code              TEXT        NULL,
    employee_signature          TEXT        NULL,
    employee_declaration_date   DATE        NULL,
    employee_information_confirmed BOOLEAN  NOT NULL DEFAULT FALSE,
    current_company             TEXT        NULL,
    current_position            TEXT        NULL,
    current_ctc                 NUMERIC(19,2) NULL,
    expected_ctc                NUMERIC(19,2) NULL,
    ctc_currency_code           CHAR(3)     NULL,
    total_experience_years      NUMERIC(5,2) NOT NULL DEFAULT 0,
    relevant_experience_years   NUMERIC(5,2) NOT NULL DEFAULT 0,
    notice_period_entry_id      UUID        NULL,
    notice_period_days          INTEGER     NULL,
    last_working_date           DATE        NULL,
    ready_to_relocate           BOOLEAN     NOT NULL DEFAULT FALSE,
    preferred_locations         TEXT[]      NULL,
    highest_qualification       TEXT        NULL,
    linkedin_url                TEXT        NULL,
    portfolio_url               TEXT        NULL,
    source                      TEXT        NULL,
    source_details              TEXT        NULL,
    referred_by_user_id         UUID        NULL,
    resume_file_asset_id        UUID        NULL,
    candidate_status            TEXT        NOT NULL DEFAULT 'NEW',
    recruiter_notes             TEXT        NULL,
    owner_user_id               UUID        NULL,
    consent_given               BOOLEAN     NOT NULL DEFAULT FALSE,
    consent_given_at            TIMESTAMPTZ NULL,
    consent_version             TEXT        NULL,
    consent_source              TEXT        NULL,
    portal_user_id              UUID        NULL,
    search_vector               TSVECTOR    NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    deleted_at                  TIMESTAMPTZ NULL,
    deleted_by                  UUID        NULL,
    is_deleted                  BOOLEAN     NOT NULL DEFAULT FALSE,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_candidates PRIMARY KEY (id)
);

COMMENT ON TABLE rms.candidates IS
    'One row per real person per tenant. Duplicate prevention uses the generated email_normalized and mobile_normalized columns (see 006_create_indexes.sql). A person who reapplies gets a NEW rms.candidate_job_applications row, never a second candidate row.';
COMMENT ON COLUMN rms.candidates.portal_user_id IS 'Optional link to a rms.users row of user_type CANDIDATE, created only when the candidate signs in to the status portal.';

-- -----------------------------------------------------------------------------
-- candidate_addresses
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.candidate_addresses (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    candidate_id        UUID        NOT NULL,
    address_type        TEXT        NOT NULL DEFAULT 'CURRENT',
    address_line1       TEXT        NULL,
    address_line2       TEXT        NULL,
    city                TEXT        NULL,
    state_province      TEXT        NULL,
    postal_code         TEXT        NULL,
    country_code        CHAR(2)     NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_candidate_addresses PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- candidate_skills
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.candidate_skills (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    candidate_id            UUID        NOT NULL,
    skill_name              TEXT        NOT NULL,
    skill_normalized        TEXT        GENERATED ALWAYS AS (lower(btrim(skill_name))) STORED,
    technology_entry_id     UUID        NULL,
    experience_years        NUMERIC(5,2) NULL,
    proficiency_level       TEXT        NULL,
    is_primary              BOOLEAN     NOT NULL DEFAULT FALSE,
    last_used_year          INTEGER     NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_candidate_skills PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- candidate_documents
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.candidate_documents (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    candidate_id        UUID        NOT NULL,
    file_asset_id       UUID        NOT NULL,
    document_type       TEXT        NOT NULL DEFAULT 'RESUME',
    title               TEXT        NULL,
    is_current          BOOLEAN     NOT NULL DEFAULT TRUE,
    uploaded_by         UUID        NULL,
    uploaded_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_candidate_documents PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- candidate_job_applications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.candidate_job_applications (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    candidate_id                UUID        NOT NULL,
    job_requirement_id          UUID        NOT NULL,
    application_reference_number TEXT       NOT NULL,
    application_status          TEXT        NOT NULL DEFAULT 'APPLIED',
    current_stage               TEXT        NOT NULL DEFAULT 'SCREENING',
    attempt_number              INTEGER     NOT NULL DEFAULT 1,
    assigned_recruiter_user_id  UUID        NULL,
    assigned_hr_user_id         UUID        NULL,
    applied_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    screened_at                 TIMESTAMPTZ NULL,
    shortlisted_at              TIMESTAMPTZ NULL,
    rejected_at                 TIMESTAMPTZ NULL,
    rejection_reason            TEXT        NULL,
    withdrawn_at                TIMESTAMPTZ NULL,
    closed_at                   TIMESTAMPTZ NULL,
    expected_ctc_override       NUMERIC(19,2) NULL,
    offered_ctc                 NUMERIC(19,2) NULL,
    offered_currency_code       CHAR(3)     NULL,
    recruiter_notes             TEXT        NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    deleted_at                  TIMESTAMPTZ NULL,
    deleted_by                  UUID        NULL,
    is_deleted                  BOOLEAN     NOT NULL DEFAULT FALSE,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_candidate_job_applications PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.candidate_job_applications.attempt_number IS
    'Increments when the same candidate reapplies to the same job. A partial unique index allows only one OPEN application per candidate/job pair at a time.';

-- -----------------------------------------------------------------------------
-- candidate_status_history
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.candidate_status_history (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    candidate_id                UUID        NOT NULL,
    candidate_job_application_id UUID       NULL,
    previous_status             TEXT        NULL,
    new_status                  TEXT        NOT NULL,
    previous_stage              TEXT        NULL,
    new_stage                   TEXT        NULL,
    reason                      TEXT        NULL,
    comments                    TEXT        NULL,
    changed_by                  UUID        NULL,
    changed_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE rms.candidate_status_history IS 'Append-only. No soft delete: immutable audit record.';

-- #############################################################################
-- SECTION F - QUESTIONS AND ASSESSMENTS
-- #############################################################################

-- -----------------------------------------------------------------------------
-- question_bank
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.question_bank (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    question_code           TEXT        NOT NULL,
    question_text           TEXT        NOT NULL,
    question_html           TEXT        NULL,
    question_type           TEXT        NOT NULL,
    technology_entry_id     UUID        NULL,
    category                TEXT        NULL,
    difficulty_level        TEXT        NOT NULL DEFAULT 'MEDIUM',
    rating_type             TEXT        NOT NULL DEFAULT 'CORRECT_INCORRECT',
    max_score               NUMERIC(6,2) NOT NULL DEFAULT 1.00,
    timer_seconds           INTEGER     NULL,
    max_video_seconds       INTEGER     NULL,
    max_answer_characters   INTEGER     NULL,
    auto_scored             BOOLEAN     NOT NULL DEFAULT FALSE,
    reviewer_explanation    TEXT        NULL,
    model_answer            TEXT        NULL,
    tags                    TEXT[]      NULL,
    is_active               BOOLEAN     NOT NULL DEFAULT TRUE,
    question_version        INTEGER     NOT NULL DEFAULT 1,
    search_vector           TSVECTOR    NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_question_bank PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.question_bank.model_answer IS 'Reviewer-only guidance. NEVER serialised into any candidate-facing DTO.';
COMMENT ON COLUMN rms.question_bank.question_version IS 'Business version shown to authors. rms.version is the optimistic-concurrency counter.';

-- -----------------------------------------------------------------------------
-- question_options
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.question_options (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    question_id         UUID        NOT NULL,
    option_label        TEXT        NOT NULL,
    option_text         TEXT        NOT NULL,
    display_order       INTEGER     NOT NULL DEFAULT 0,
    is_active           BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_question_options PRIMARY KEY (id)
);

COMMENT ON TABLE rms.question_options IS 'Selectable options. Deliberately contains NO correctness flag so a candidate-facing SELECT on this table can never leak the answer.';

-- -----------------------------------------------------------------------------
-- question_correct_options
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.question_correct_options (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    question_id         UUID        NOT NULL,
    question_option_id  UUID        NOT NULL,
    score_weight        NUMERIC(6,2) NOT NULL DEFAULT 1.00,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    CONSTRAINT pk_question_correct_options PRIMARY KEY (id)
);

COMMENT ON TABLE rms.question_correct_options IS
    'Correct answer key, held in a separate table so that candidate-facing queries never touch it. Not exposed by any Candidate API. No soft delete: rows are hard-deleted when an author changes the key, and the change is written to rms.audit_logs.';

-- -----------------------------------------------------------------------------
-- question_sets
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.question_sets (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    set_code                    TEXT        NOT NULL,
    name                        TEXT        NOT NULL,
    description                 TEXT        NULL,
    technology_entry_id         UUID        NULL,
    experience_level_entry_id   UUID        NULL,
    status                      TEXT        NOT NULL DEFAULT 'DRAFT',
    current_version_id          UUID        NULL,
    latest_version_number       INTEGER     NOT NULL DEFAULT 0,
    retired_at                  TIMESTAMPTZ NULL,
    cloned_from_set_id          UUID        NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    deleted_at                  TIMESTAMPTZ NULL,
    deleted_by                  UUID        NULL,
    is_deleted                  BOOLEAN     NOT NULL DEFAULT FALSE,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_question_sets PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- question_set_versions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.question_set_versions (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    question_set_id         UUID        NOT NULL,
    version_number          INTEGER     NOT NULL,
    status                  TEXT        NOT NULL DEFAULT 'DRAFT',
    total_score             NUMERIC(8,2) NOT NULL DEFAULT 0,
    total_questions         INTEGER     NOT NULL DEFAULT 0,
    time_limit_minutes      INTEGER     NULL,
    passing_score           NUMERIC(8,2) NULL,
    navigation_mode         TEXT        NOT NULL DEFAULT 'ONE_AT_A_TIME',
    shuffle_questions       BOOLEAN     NOT NULL DEFAULT FALSE,
    shuffle_options         BOOLEAN     NOT NULL DEFAULT TRUE,
    allow_resume            BOOLEAN     NOT NULL DEFAULT TRUE,
    instructions            TEXT        NULL,
    published_at            TIMESTAMPTZ NULL,
    published_by            UUID        NULL,
    retired_at              TIMESTAMPTZ NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_question_set_versions PRIMARY KEY (id)
);

COMMENT ON TABLE rms.question_set_versions IS 'A PUBLISHED version is immutable - enforced by the app.tg_block_published_version_change() trigger.';

-- -----------------------------------------------------------------------------
-- question_set_questions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.question_set_questions (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    question_set_version_id     UUID        NOT NULL,
    question_id                 UUID        NOT NULL,
    display_order               INTEGER     NOT NULL,
    points                      NUMERIC(6,2) NOT NULL DEFAULT 1.00,
    timer_seconds_override      INTEGER     NULL,
    is_mandatory                BOOLEAN     NOT NULL DEFAULT TRUE,
    section_name                TEXT        NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    deleted_at                  TIMESTAMPTZ NULL,
    deleted_by                  UUID        NULL,
    is_deleted                  BOOLEAN     NOT NULL DEFAULT FALSE,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_question_set_questions PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- interviews
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.interviews (
    id                              UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                       UUID        NOT NULL,
    candidate_job_application_id    UUID        NOT NULL,
    candidate_id                    UUID        NOT NULL,
    job_requirement_id              UUID        NOT NULL,
    question_set_version_id         UUID        NOT NULL,
    interview_reference_number      TEXT        NOT NULL,
    interview_round                 INTEGER     NOT NULL DEFAULT 1,
    interview_type                  TEXT        NOT NULL DEFAULT 'ONLINE_ASSESSMENT',
    interview_status                TEXT        NOT NULL DEFAULT 'NOT_STARTED',
    scheduled_start_at              TIMESTAMPTZ NULL,
    scheduled_end_at                TIMESTAMPTZ NULL,
    expires_at                      TIMESTAMPTZ NOT NULL,
    time_limit_minutes              INTEGER     NULL,
    allow_resume                    BOOLEAN     NOT NULL DEFAULT TRUE,
    navigation_mode                 TEXT        NOT NULL DEFAULT 'ONE_AT_A_TIME',
    total_possible_score            NUMERIC(8,2) NOT NULL DEFAULT 0,
    auto_scored_total               NUMERIC(8,2) NULL,
    manual_scored_total             NUMERIC(8,2) NULL,
    final_score                     NUMERIC(8,2) NULL,
    score_percentage                NUMERIC(5,2) NULL,
    started_at                      TIMESTAMPTZ NULL,
    submitted_at                    TIMESTAMPTZ NULL,
    invited_at                      TIMESTAMPTZ NULL,
    invited_by                      UUID        NULL,
    reminder_sent_at                TIMESTAMPTZ NULL,
    revoked_at                      TIMESTAMPTZ NULL,
    revoked_by                      UUID        NULL,
    revocation_reason               TEXT        NULL,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                      UUID        NULL,
    updated_at                      TIMESTAMPTZ NULL,
    updated_by                      UUID        NULL,
    deleted_at                      TIMESTAMPTZ NULL,
    deleted_by                      UUID        NULL,
    is_deleted                      BOOLEAN     NOT NULL DEFAULT FALSE,
    version                         INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_interviews PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- interview_access_tokens
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.interview_access_tokens (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    interview_id            UUID        NOT NULL,
    token_hash              TEXT        NOT NULL,
    token_lookup_prefix     TEXT        NOT NULL,
    token_algorithm         TEXT        NOT NULL DEFAULT 'SHA256',
    issued_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    issued_by               UUID        NULL,
    expires_at              TIMESTAMPTZ NOT NULL,
    first_used_at           TIMESTAMPTZ NULL,
    last_used_at            TIMESTAMPTZ NULL,
    use_count               INTEGER     NOT NULL DEFAULT 0,
    max_uses                INTEGER     NULL,
    failed_attempt_count    INTEGER     NOT NULL DEFAULT 0,
    locked_until            TIMESTAMPTZ NULL,
    is_revoked              BOOLEAN     NOT NULL DEFAULT FALSE,
    revoked_at              TIMESTAMPTZ NULL,
    revoked_by              UUID        NULL,
    revocation_reason       TEXT        NULL,
    superseded_by_token_id  UUID        NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_interview_access_tokens PRIMARY KEY (id)
);

COMMENT ON TABLE rms.interview_access_tokens IS
    'Only the SHA-256 hash of the opaque token is stored. The raw token exists solely inside the generated e-mail link. token_lookup_prefix holds the first 8 characters of the hash to keep validation a single indexed lookup without storing the secret.';

-- -----------------------------------------------------------------------------
-- interview_sessions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.interview_sessions (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    interview_id                UUID        NOT NULL,
    interview_access_token_id   UUID        NULL,
    session_status              TEXT        NOT NULL DEFAULT 'ACTIVE',
    started_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_heartbeat_at           TIMESTAMPTZ NULL,
    ended_at                    TIMESTAMPTZ NULL,
    end_reason                  TEXT        NULL,
    server_deadline_at          TIMESTAMPTZ NULL,
    current_question_index      INTEGER     NOT NULL DEFAULT 0,
    user_agent_hash             TEXT        NULL,
    source_ip_hash              TEXT        NULL,
    device_type                 TEXT        NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_interview_sessions PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.interview_sessions.server_deadline_at IS 'Authoritative server-side deadline. Client timers are advisory only.';

-- -----------------------------------------------------------------------------
-- interview_questions  (immutable snapshot)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.interview_questions (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    interview_id                UUID        NOT NULL,
    source_question_id          UUID        NULL,
    source_question_version     INTEGER     NULL,
    display_order               INTEGER     NOT NULL,
    question_text_snapshot      TEXT        NOT NULL,
    question_html_snapshot      TEXT        NULL,
    question_type               TEXT        NOT NULL,
    rating_type                 TEXT        NOT NULL,
    difficulty_level            TEXT        NULL,
    technology_name_snapshot    TEXT        NULL,
    points                      NUMERIC(6,2) NOT NULL DEFAULT 1.00,
    timer_seconds               INTEGER     NULL,
    max_video_seconds           INTEGER     NULL,
    max_answer_characters       INTEGER     NULL,
    auto_scored                 BOOLEAN     NOT NULL DEFAULT FALSE,
    correct_option_labels       TEXT[]      NULL,
    model_answer_snapshot       TEXT        NULL,
    reviewer_explanation_snapshot TEXT      NULL,
    options_snapshot            JSONB       NOT NULL DEFAULT '[]'::jsonb,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    CONSTRAINT pk_interview_questions PRIMARY KEY (id)
);

COMMENT ON TABLE rms.interview_questions IS
    'Point-in-time snapshot of every question served to a candidate, so later edits to rms.question_bank cannot alter historical interviews. No soft delete: immutable assessment record.';
COMMENT ON COLUMN rms.interview_questions.correct_option_labels IS 'Answer key snapshot. Excluded from every candidate-facing projection; only the scoring service and reviewer APIs read it.';
COMMENT ON COLUMN rms.interview_questions.options_snapshot IS 'Array of {label, text, displayOrder}. Contains no correctness information.';

-- -----------------------------------------------------------------------------
-- interview_answers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.interview_answers (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    interview_id                UUID        NOT NULL,
    interview_question_id       UUID        NOT NULL,
    interview_session_id        UUID        NULL,
    answer_status               TEXT        NOT NULL DEFAULT 'NOT_ANSWERED',
    descriptive_answer          TEXT        NULL,
    answer_character_count      INTEGER     NULL,
    is_auto_saved               BOOLEAN     NOT NULL DEFAULT FALSE,
    auto_saved_at               TIMESTAMPTZ NULL,
    submitted_at                TIMESTAMPTZ NULL,
    first_viewed_at             TIMESTAMPTZ NULL,
    time_spent_seconds          INTEGER     NOT NULL DEFAULT 0,
    timer_expired               BOOLEAN     NOT NULL DEFAULT FALSE,
    auto_score                  NUMERIC(6,2) NULL,
    is_auto_correct             BOOLEAN     NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_interview_answers PRIMARY KEY (id)
);

COMMENT ON TABLE rms.interview_answers IS 'One row per served question. No soft delete: an answer is part of the immutable assessment record.';

-- -----------------------------------------------------------------------------
-- interview_answer_options
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.interview_answer_options (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    interview_answer_id     UUID        NOT NULL,
    selected_option_label   TEXT        NOT NULL,
    selected_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT pk_interview_answer_options PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- interview_video_responses
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.interview_video_responses (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    interview_answer_id     UUID        NOT NULL,
    file_asset_id           UUID        NOT NULL,
    duration_seconds        INTEGER     NULL,
    recorded_at             TIMESTAMPTZ NULL,
    upload_completed_at     TIMESTAMPTZ NULL,
    processing_status       TEXT        NOT NULL DEFAULT 'PENDING',
    transcript_text         TEXT        NULL,
    attempt_number          INTEGER     NOT NULL DEFAULT 1,
    is_current              BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_interview_video_responses PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- interview_events
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.interview_events (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    interview_id            UUID        NOT NULL,
    interview_session_id    UUID        NULL,
    event_type              TEXT        NOT NULL,
    event_severity          TEXT        NOT NULL DEFAULT 'INFO',
    interview_question_id   UUID        NULL,
    detail                  JSONB       NOT NULL DEFAULT '{}'::jsonb,
    source_ip_hash          TEXT        NULL,
    user_agent_hash         TEXT        NULL,
    correlation_id          TEXT        NULL,
    occurred_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE rms.interview_events IS
    'Security-relevant interview telemetry (token validated, token rejected, session resumed, timer expired, tab blurred, submission). Append-only; never contains the raw token or the answer key.';

-- #############################################################################
-- SECTION G - EVALUATION
-- #############################################################################

-- -----------------------------------------------------------------------------
-- candidate_evaluations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.candidate_evaluations (
    id                              UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                       UUID        NOT NULL,
    interview_id                    UUID        NOT NULL,
    candidate_job_application_id    UUID        NOT NULL,
    evaluator_user_id               UUID        NOT NULL,
    evaluation_status               TEXT        NOT NULL DEFAULT 'IN_PROGRESS',
    technical_rating                SMALLINT    NULL,
    communication_rating            SMALLINT    NULL,
    problem_solving_rating          SMALLINT    NULL,
    cultural_fit_rating             SMALLINT    NULL,
    overall_rating                  SMALLINT    NULL,
    manual_score_total              NUMERIC(8,2) NULL,
    recommendation                  TEXT        NULL,
    recommend_further_interview     BOOLEAN     NOT NULL DEFAULT FALSE,
    recommended_next_round          INTEGER     NULL,
    strengths                       TEXT        NULL,
    weaknesses                      TEXT        NULL,
    final_comments                  TEXT        NULL,
    recommended_salary              NUMERIC(19,2) NULL,
    recommended_salary_currency     CHAR(3)     NULL,
    salary_comment                  TEXT        NULL,
    submitted_at                    TIMESTAMPTZ NULL,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                      UUID        NULL,
    updated_at                      TIMESTAMPTZ NULL,
    updated_by                      UUID        NULL,
    version                         INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_candidate_evaluations PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.candidate_evaluations.recommended_salary IS 'Written only when rms.job_salary_permissions grants the evaluator salary update rights. Omitted from DTOs when view rights are absent.';

-- -----------------------------------------------------------------------------
-- question_evaluations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.question_evaluations (
    id                          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                   UUID        NOT NULL,
    candidate_evaluation_id     UUID        NOT NULL,
    interview_answer_id         UUID        NOT NULL,
    interview_question_id       UUID        NOT NULL,
    rating_type                 TEXT        NOT NULL,
    is_correct                  BOOLEAN     NULL,
    rating_value                SMALLINT    NULL,
    awarded_score               NUMERIC(6,2) NULL,
    comments                    TEXT        NULL,
    evaluated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                  UUID        NULL,
    updated_at                  TIMESTAMPTZ NULL,
    updated_by                  UUID        NULL,
    version                     INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_question_evaluations PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- hiring_decisions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.hiring_decisions (
    id                              UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                       UUID        NOT NULL,
    candidate_job_application_id    UUID        NOT NULL,
    interview_id                    UUID        NULL,
    decision                        TEXT        NOT NULL,
    decision_stage                  TEXT        NOT NULL DEFAULT 'TECHNICAL',
    decided_by                      UUID        NOT NULL,
    decided_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
    decision_comment                TEXT        NOT NULL,
    supersedes_decision_id          UUID        NULL,
    is_current                      BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                      UUID        NULL,
    CONSTRAINT pk_hiring_decisions PRIMARY KEY (id)
);

COMMENT ON TABLE rms.hiring_decisions IS
    'Append-only decision trail. A changed decision inserts a new row referencing supersedes_decision_id; rows are never updated or deleted. decision_comment is mandatory.';

-- -----------------------------------------------------------------------------
-- evaluator_comments
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.evaluator_comments (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    subject_type            TEXT        NOT NULL,
    subject_id              UUID        NOT NULL,
    candidate_job_application_id UUID   NULL,
    author_user_id          UUID        NOT NULL,
    author_role_code        TEXT        NULL,
    visibility              TEXT        NOT NULL DEFAULT 'INTERNAL',
    comment_text            TEXT        NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    CONSTRAINT pk_evaluator_comments PRIMARY KEY (id)
);

COMMENT ON TABLE rms.evaluator_comments IS 'Append-only. Never visible to candidates (visibility is INTERNAL or HR_ONLY).';

-- #############################################################################
-- SECTION H - OFFERS
-- #############################################################################

-- -----------------------------------------------------------------------------
-- offer_letter_templates
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.offer_letter_templates (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    template_code           TEXT        NOT NULL,
    name                    TEXT        NOT NULL,
    description             TEXT        NULL,
    subject_template        TEXT        NOT NULL,
    body_template           TEXT        NOT NULL,
    template_engine         TEXT        NOT NULL DEFAULT 'HANDLEBARS',
    available_placeholders  JSONB       NOT NULL DEFAULT '[]'::jsonb,
    is_default              BOOLEAN     NOT NULL DEFAULT FALSE,
    is_active               BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_offer_letter_templates PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- offer_letters
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.offer_letters (
    id                              UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id                       UUID        NOT NULL,
    candidate_job_application_id    UUID        NOT NULL,
    candidate_id                    UUID        NOT NULL,
    job_requirement_id              UUID        NOT NULL,
    offer_letter_template_id        UUID        NULL,
    offer_reference_number          TEXT        NOT NULL,
    offer_status                    TEXT        NOT NULL DEFAULT 'DRAFT',
    designation                     TEXT        NOT NULL,
    department                      TEXT        NULL,
    work_mode                       TEXT        NULL,
    work_location                   TEXT        NULL,
    annual_ctc                      NUMERIC(19,2) NOT NULL,
    fixed_component                 NUMERIC(19,2) NULL,
    variable_component              NUMERIC(19,2) NULL,
    joining_bonus                   NUMERIC(19,2) NULL,
    currency_code                   CHAR(3)     NOT NULL,
    salary_breakdown                JSONB       NOT NULL DEFAULT '{}'::jsonb,
    proposed_joining_date           DATE        NULL,
    confirmed_joining_date          DATE        NULL,
    offer_valid_until               DATE        NULL,
    probation_months                INTEGER     NULL,
    rendered_subject                TEXT        NULL,
    rendered_body                   TEXT        NULL,
    pdf_file_asset_id               UUID        NULL,
    prepared_by                     UUID        NULL,
    approved_by                     UUID        NULL,
    approved_at                     TIMESTAMPTZ NULL,
    sent_by                         UUID        NULL,
    sent_at                         TIMESTAMPTZ NULL,
    responded_at                    TIMESTAMPTZ NULL,
    response_note                   TEXT        NULL,
    withdrawn_at                    TIMESTAMPTZ NULL,
    withdrawal_reason               TEXT        NULL,
    onboarding_status               TEXT        NOT NULL DEFAULT 'NOT_STARTED',
    onboarding_updated_at           TIMESTAMPTZ NULL,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by                      UUID        NULL,
    updated_at                      TIMESTAMPTZ NULL,
    updated_by                      UUID        NULL,
    deleted_at                      TIMESTAMPTZ NULL,
    deleted_by                      UUID        NULL,
    is_deleted                      BOOLEAN     NOT NULL DEFAULT FALSE,
    version                         INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_offer_letters PRIMARY KEY (id)
);

-- -----------------------------------------------------------------------------
-- offer_status_history
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.offer_status_history (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    offer_letter_id     UUID        NOT NULL,
    previous_status     TEXT        NULL,
    new_status          TEXT        NOT NULL,
    reason              TEXT        NULL,
    note                TEXT        NULL,
    changed_by          UUID        NULL,
    changed_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE rms.offer_status_history IS 'Append-only. No soft delete: immutable audit record.';

-- #############################################################################
-- SECTION I - SUPPORTING TABLES
-- #############################################################################

-- -----------------------------------------------------------------------------
-- file_assets
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.file_assets (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    asset_category          TEXT        NOT NULL,
    owner_entity_type       TEXT        NOT NULL,
    owner_entity_id         UUID        NULL,
    storage_provider        TEXT        NOT NULL DEFAULT 'S3',
    bucket_name             TEXT        NOT NULL,
    object_key              TEXT        NOT NULL,
    storage_region          TEXT        NULL,
    original_file_name      TEXT        NOT NULL,
    content_type            TEXT        NOT NULL,
    size_bytes              BIGINT      NULL,
    checksum_sha256         TEXT        NULL,
    upload_status           TEXT        NOT NULL DEFAULT 'PENDING',
    upload_requested_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    upload_completed_at     TIMESTAMPTZ NULL,
    uploaded_by             UUID        NULL,
    scan_status             TEXT        NOT NULL DEFAULT 'NOT_SCANNED',
    scan_result             TEXT        NULL,
    scanned_at              TIMESTAMPTZ NULL,
    is_public               BOOLEAN     NOT NULL DEFAULT FALSE,
    kms_key_id              TEXT        NULL,
    retention_until         TIMESTAMPTZ NULL,
    metadata                JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    deleted_at              TIMESTAMPTZ NULL,
    deleted_by              UUID        NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT FALSE,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_file_assets PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.file_assets.object_key IS 'Always begins with tenants/{tenant_id}/ so an object key can never address another tenant''s data.';
COMMENT ON COLUMN rms.file_assets.is_public IS 'TRUE is permitted only for asset_category COMPANY_LOGO. Resumes, documents, video answers and offer letters are always private.';

-- -----------------------------------------------------------------------------
-- notification_templates
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.notification_templates (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NULL,
    template_code       TEXT        NOT NULL,
    channel             TEXT        NOT NULL DEFAULT 'EMAIL',
    locale              TEXT        NOT NULL DEFAULT 'en-IN',
    subject_template    TEXT        NOT NULL,
    body_text_template  TEXT        NOT NULL,
    body_html_template  TEXT        NULL,
    template_engine     TEXT        NOT NULL DEFAULT 'HANDLEBARS',
    description         TEXT        NULL,
    is_active           BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    updated_at          TIMESTAMPTZ NULL,
    updated_by          UUID        NULL,
    deleted_at          TIMESTAMPTZ NULL,
    deleted_by          UUID        NULL,
    is_deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version             INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_notification_templates PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.notification_templates.tenant_id IS 'NULL for the platform default template; set when a tenant overrides it. Same RLS pattern as rms.lookup_entries.';

-- -----------------------------------------------------------------------------
-- notifications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.notifications (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    template_code           TEXT        NOT NULL,
    channel                 TEXT        NOT NULL DEFAULT 'EMAIL',
    recipient_user_id       UUID        NULL,
    recipient_candidate_id  UUID        NULL,
    recipient_address_hash  TEXT        NOT NULL,
    recipient_display_name  TEXT        NULL,
    subject                 TEXT        NULL,
    template_data           JSONB       NOT NULL DEFAULT '{}'::jsonb,
    related_entity_type     TEXT        NULL,
    related_entity_id       UUID        NULL,
    send_status             TEXT        NOT NULL DEFAULT 'QUEUED',
    queued_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_at                 TIMESTAMPTZ NULL,
    failed_at               TIMESTAMPTZ NULL,
    failure_reason          TEXT        NULL,
    attempt_count           INTEGER     NOT NULL DEFAULT 0,
    provider_message_id     TEXT        NULL,
    read_at                 TIMESTAMPTZ NULL,
    correlation_id          TEXT        NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              UUID        NULL,
    updated_at              TIMESTAMPTZ NULL,
    updated_by              UUID        NULL,
    version                 INTEGER     NOT NULL DEFAULT 1,
    CONSTRAINT pk_notifications PRIMARY KEY (id)
);

COMMENT ON COLUMN rms.notifications.recipient_address_hash IS 'Salted hash of the destination address. The plaintext address is resolved at send time from the user/candidate row and is never persisted here.';
COMMENT ON COLUMN rms.notifications.template_data IS 'Merge values only. Must never contain salary figures, interview tokens or answer keys.';

-- -----------------------------------------------------------------------------
-- email_delivery_events
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.email_delivery_events (
    id                      UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id               UUID        NOT NULL,
    notification_id         UUID        NULL,
    provider                TEXT        NOT NULL DEFAULT 'SES',
    provider_message_id     TEXT        NULL,
    event_type              TEXT        NOT NULL,
    event_subtype           TEXT        NULL,
    diagnostic_code         TEXT        NULL,
    occurred_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    raw_event               JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE rms.email_delivery_events IS 'SES delivery / bounce / complaint notifications. Append-only.';

-- -----------------------------------------------------------------------------
-- audit_logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.audit_logs (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    occurred_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor_user_id       UUID        NULL,
    actor_type          TEXT        NOT NULL DEFAULT 'USER',
    actor_display       TEXT        NULL,
    actor_roles         TEXT[]      NULL,
    action              TEXT        NOT NULL,
    entity_type         TEXT        NOT NULL,
    entity_id           UUID        NULL,
    entity_label        TEXT        NULL,
    outcome             TEXT        NOT NULL DEFAULT 'SUCCESS',
    failure_reason      TEXT        NULL,
    is_sensitive_access BOOLEAN     NOT NULL DEFAULT FALSE,
    changed_fields      TEXT[]      NULL,
    before_state        JSONB       NULL,
    after_state         JSONB       NULL,
    source_ip_hash      TEXT        NULL,
    user_agent_hash     TEXT        NULL,
    correlation_id      TEXT        NULL,
    request_path        TEXT        NULL,
    http_method         TEXT        NULL
);

COMMENT ON TABLE rms.audit_logs IS
    'Immutable audit trail. UPDATE and DELETE are blocked by trigger and by RLS. before_state/after_state are redacted by the application before insert and NEVER contain passwords, tokens, OTPs, raw interview links or full salary payloads unless the action is an authorised salary change.';

-- -----------------------------------------------------------------------------
-- outbox_events
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.outbox_events (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    event_type          TEXT        NOT NULL,
    event_version       INTEGER     NOT NULL DEFAULT 1,
    aggregate_type      TEXT        NOT NULL,
    aggregate_id        UUID        NOT NULL,
    payload             JSONB       NOT NULL,
    headers             JSONB       NOT NULL DEFAULT '{}'::jsonb,
    status              TEXT        NOT NULL DEFAULT 'PENDING',
    available_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    attempt_count       INTEGER     NOT NULL DEFAULT 0,
    max_attempts        INTEGER     NOT NULL DEFAULT 8,
    locked_at           TIMESTAMPTZ NULL,
    locked_by           TEXT        NULL,
    processed_at        TIMESTAMPTZ NULL,
    last_error          TEXT        NULL,
    correlation_id      TEXT        NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          UUID        NULL,
    CONSTRAINT pk_outbox_events PRIMARY KEY (id)
);

COMMENT ON TABLE rms.outbox_events IS
    'Transactional outbox. Rows are inserted inside the same transaction as the business change, then dispatched by a worker that re-establishes an explicit tenant context per event.';

-- -----------------------------------------------------------------------------
-- idempotency_keys
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.idempotency_keys (
    id                  UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id           UUID        NOT NULL,
    idempotency_key     TEXT        NOT NULL,
    request_scope       TEXT        NOT NULL,
    request_hash        TEXT        NOT NULL,
    user_id             UUID        NULL,
    status              TEXT        NOT NULL DEFAULT 'IN_PROGRESS',
    response_status_code INTEGER    NULL,
    response_body       JSONB       NULL,
    resource_id         UUID        NULL,
    expires_at          TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at        TIMESTAMPTZ NULL,
    CONSTRAINT pk_idempotency_keys PRIMARY KEY (id)
);

COMMENT ON TABLE rms.idempotency_keys IS 'Supports Idempotency-Key on sensitive create/send endpoints (interview invitations, offer sending, company creation).';
