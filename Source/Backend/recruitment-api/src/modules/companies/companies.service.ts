import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import { DOMAIN_EVENTS } from '../../common/events/domain-events';
import type { CompanyDetail, CompanySummary, PlanCode, SubscriptionStatus } from '@rms/shared';

import {
  TenantTransactionService,
  type PlatformTx,
} from '../../common/database/tenant-transaction.service';
import { ConcurrencyException, ConflictException, NotFoundException } from '../../common/errors';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { paginate, resolveSort, type PageQueryDto } from '../../common/validation';
import type {
  AssignPlanDto,
  CompanyListQueryDto,
  CreateCompanyDto,
  SoftDeleteCompanyDto,
  ToggleCompanyLoginDto,
  UpdateCompanyDto,
} from './dto/company.dto';

/** Only these columns may be sorted on; the client's string is never used directly. */
const SORTABLE: Readonly<Record<string, string>> = {
  displayName: 'c.display_name',
  companyCode: 'c.company_code',
  status: 'c.status',
  createdAt: 'c.created_at',
  userCount: 'usage.user_count',
  candidateCount: 'usage.candidate_count',
};

interface CompanyRow {
  id: string;
  tenant_id: string;
  tenant_code: string;
  tenant_status: string;
  login_enabled: boolean;
  company_code: string;
  legal_name: string;
  display_name: string;
  status: string;
  city: string | null;
  country_code: string | null;
  logo_object_key: string | null;
  plan_code: string | null;
  subscription_status: string | null;
  user_count: string;
  active_job_count: string;
  candidate_count: string;
}

/**
 * Super Admin company management.
 *
 * Runs on the PLATFORM connection because it is inherently cross-tenant - it
 * creates tenants and lists every company. Every call site in this file is part
 * of the reviewed platform execution path declared in .eslintrc.cjs.
 *
 * Cognito provisioning is deliberately NOT done inside the database
 * transaction. Creating a user in Cognito is an external, non-transactional
 * side effect: if the transaction then rolled back we would be left with an
 * orphaned identity that no row points at. Instead the transaction writes the
 * company, the admin user and an outbox event; the outbox worker provisions
 * Cognito and writes rms.cognito_identity_links. The admin therefore cannot
 * sign in for a few seconds after creation, which is the correct trade-off
 * against a half-created tenant.
 */
@Injectable()
export class CompaniesService {
  private readonly logger = new Logger(CompaniesService.name);

  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly context: RequestContextService
  ) {}

  async list(query: CompanyListQueryDto) {
    const { column } = resolveSort(query.sortBy, SORTABLE, 'c.created_at');
    const direction = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const search = query.search ? `%${query.search}%` : null;

    return this.transactions.runAsPlatform(async (tx) => {
      const rows = await tx.$queryRawUnsafe<CompanyRow[]>(
        `
        SELECT c.id, c.tenant_id, t.tenant_code, t.status AS tenant_status, t.login_enabled,
               c.company_code, c.legal_name, c.display_name, c.status,
               c.city, c.country_code,
               f.object_key AS logo_object_key,
               p.plan_code, s.status AS subscription_status,
               usage.user_count::text, usage.active_job_count::text, usage.candidate_count::text
          FROM rms.companies c
          JOIN rms.tenants t ON t.id = c.tenant_id
          LEFT JOIN rms.file_assets f ON f.id = c.logo_file_asset_id
          LEFT JOIN LATERAL (
                SELECT s.* FROM rms.subscriptions s
                 WHERE s.tenant_id = c.tenant_id AND s.is_deleted = FALSE
                 ORDER BY s.created_at DESC LIMIT 1
          ) s ON TRUE
          LEFT JOIN rms.subscription_plans p ON p.id = s.subscription_plan_id
          CROSS JOIN LATERAL (
                SELECT
                  (SELECT count(*) FROM rms.users u
                    WHERE u.tenant_id = c.tenant_id AND u.is_deleted = FALSE AND u.user_type = 'EMPLOYEE') AS user_count,
                  (SELECT count(*) FROM rms.job_requirements j
                    WHERE j.tenant_id = c.tenant_id AND j.is_deleted = FALSE AND j.job_status IN ('OPEN','ON_HOLD')) AS active_job_count,
                  (SELECT count(*) FROM rms.candidates cd
                    WHERE cd.tenant_id = c.tenant_id AND cd.is_deleted = FALSE) AS candidate_count
          ) usage
         WHERE ($1::boolean IS TRUE OR c.is_deleted = FALSE)
           AND ($2::text IS NULL OR c.status = $2::text)
           AND ($3::text IS NULL OR p.plan_code = $3::text)
           AND ($4::text IS NULL OR c.display_name ILIKE $4 OR c.legal_name ILIKE $4 OR c.company_code ILIKE $4)
         ORDER BY ${column} ${direction}
         LIMIT $5 OFFSET $6
        `,
        query.includeDeleted ?? false,
        query.status ?? null,
        query.planCode ?? null,
        search,
        query.take,
        query.skip
      );

      const totals = await tx.$queryRawUnsafe<Array<{ total: string }>>(
        `
        SELECT count(*)::text AS total
          FROM rms.companies c
          LEFT JOIN LATERAL (
                SELECT s.* FROM rms.subscriptions s
                 WHERE s.tenant_id = c.tenant_id AND s.is_deleted = FALSE
                 ORDER BY s.created_at DESC LIMIT 1
          ) s ON TRUE
          LEFT JOIN rms.subscription_plans p ON p.id = s.subscription_plan_id
         WHERE ($1::boolean IS TRUE OR c.is_deleted = FALSE)
           AND ($2::text IS NULL OR c.status = $2::text)
           AND ($3::text IS NULL OR p.plan_code = $3::text)
           AND ($4::text IS NULL OR c.display_name ILIKE $4 OR c.legal_name ILIKE $4 OR c.company_code ILIKE $4)
        `,
        query.includeDeleted ?? false,
        query.status ?? null,
        query.planCode ?? null,
        search
      );

      return paginate(
        rows.map((row) => this.toSummary(row)),
        Number(totals[0]?.total ?? 0),
        query as PageQueryDto
      );
    });
  }

  async getById(companyId: string): Promise<CompanyDetail> {
    return this.transactions.runAsPlatform(async (tx) => {
      const rows = await tx.$queryRaw<Array<CompanyRow & Record<string, unknown>>>`
        SELECT c.*, t.tenant_code, t.status AS tenant_status, t.login_enabled,
               f.object_key AS logo_object_key,
               p.plan_code, s.status AS subscription_status,
               usage.user_count::text, usage.active_job_count::text, usage.candidate_count::text
          FROM rms.companies c
          JOIN rms.tenants t ON t.id = c.tenant_id
          LEFT JOIN rms.file_assets f ON f.id = c.logo_file_asset_id
          LEFT JOIN LATERAL (
                SELECT s.* FROM rms.subscriptions s
                 WHERE s.tenant_id = c.tenant_id AND s.is_deleted = FALSE
                 ORDER BY s.created_at DESC LIMIT 1
          ) s ON TRUE
          LEFT JOIN rms.subscription_plans p ON p.id = s.subscription_plan_id
          CROSS JOIN LATERAL (
                SELECT
                  (SELECT count(*) FROM rms.users u
                    WHERE u.tenant_id = c.tenant_id AND u.is_deleted = FALSE AND u.user_type = 'EMPLOYEE') AS user_count,
                  (SELECT count(*) FROM rms.job_requirements j
                    WHERE j.tenant_id = c.tenant_id AND j.is_deleted = FALSE AND j.job_status IN ('OPEN','ON_HOLD')) AS active_job_count,
                  (SELECT count(*) FROM rms.candidates cd
                    WHERE cd.tenant_id = c.tenant_id AND cd.is_deleted = FALSE) AS candidate_count
          ) usage
         WHERE c.id = ${companyId}::uuid
      `;

      const row = rows[0];
      if (!row) throw new NotFoundException('Company');

      return this.toDetail(row);
    });
  }

  /**
   * Creates the tenant, company, settings, subscription, the first Company
   * Admin and the outbox event that provisions their Cognito identity - all in
   * one transaction.
   */
  async create(dto: CreateCompanyDto): Promise<CompanyDetail> {
    const actorId = this.context.userId ?? null;

    const companyId = await this.transactions.runAsPlatform(async (tx) => {
      await this.assertCompanyCodeAvailable(tx, dto.companyCode);
      await this.assertAdminEmailAvailable(tx, dto.companyAdmin.email);

      const tenantId = randomUUID();
      const newCompanyId = randomUUID();
      const adminUserId = randomUUID();

      await tx.$executeRaw`
        INSERT INTO rms.tenants (id, tenant_code, display_name, tenant_type, status, login_enabled, provisioned_at, created_by)
        VALUES (${tenantId}::uuid, ${dto.companyCode}, ${dto.displayName}, 'CUSTOMER', 'ACTIVE', TRUE, now(), ${actorId}::uuid)
      `;

      await tx.$executeRaw`
        INSERT INTO rms.companies
               (id, tenant_id, company_code, legal_name, display_name, industry, website_url,
                address_line1, address_line2, city, state_province, postal_code, country_code,
                primary_contact_name, primary_contact_email, primary_contact_phone,
                default_currency_code, default_timezone, status, onboarded_at, created_by)
        VALUES (${newCompanyId}::uuid, ${tenantId}::uuid, ${dto.companyCode}, ${dto.legalName}, ${dto.displayName},
                ${dto.industry ?? null}, ${dto.websiteUrl ?? null},
                ${dto.addressLine1 ?? null}, ${dto.addressLine2 ?? null}, ${dto.city ?? null},
                ${dto.stateProvince ?? null}, ${dto.postalCode ?? null}, ${dto.countryCode ?? null},
                ${dto.primaryContactName ?? null}, ${dto.primaryContactEmail ?? null}, ${dto.primaryContactPhone ?? null},
                ${dto.defaultCurrencyCode ?? 'INR'}, ${dto.defaultTimezone ?? 'Asia/Kolkata'},
                'ACTIVE', now(), ${actorId}::uuid)
      `;

      await tx.$executeRaw`
        INSERT INTO rms.company_settings (tenant_id, company_id, created_by)
        VALUES (${tenantId}::uuid, ${newCompanyId}::uuid, ${actorId}::uuid)
      `;

      await this.insertSubscription(tx, tenantId, dto.planCode, null, null, actorId);

      await tx.$executeRaw`
        INSERT INTO rms.users
               (id, tenant_id, email, first_name, last_name, job_title, mobile_number,
                user_type, status, is_enabled, invited_at, created_by)
        VALUES (${adminUserId}::uuid, ${tenantId}::uuid, ${dto.companyAdmin.email},
                ${dto.companyAdmin.firstName}, ${dto.companyAdmin.lastName},
                ${dto.companyAdmin.jobTitle ?? null}, ${dto.companyAdmin.mobileNumber ?? null},
                'EMPLOYEE', 'INVITED', TRUE, now(), ${actorId}::uuid)
      `;

      await tx.$executeRaw`
        INSERT INTO rms.user_tenant_memberships (tenant_id, user_id, membership_status, is_enabled, is_primary, created_by)
        VALUES (${tenantId}::uuid, ${adminUserId}::uuid, 'ACTIVE', TRUE, TRUE, ${actorId}::uuid)
      `;

      await tx.$executeRaw`
        INSERT INTO rms.user_roles (tenant_id, user_id, role_id, assigned_by, created_by)
        SELECT ${tenantId}::uuid, ${adminUserId}::uuid, r.id, ${actorId}::uuid, ${actorId}::uuid
          FROM rms.roles r WHERE r.role_code = 'COMPANY_ADMIN'
      `;

      await tx.$executeRaw`
        INSERT INTO rms.tenant_status_history (tenant_id, new_status, new_login_enabled, reason, changed_by)
        VALUES (${tenantId}::uuid, 'ACTIVE', TRUE, 'Tenant provisioned', ${actorId}::uuid)
      `;

      // Platform-scoped audit and outbox rows: the transaction is on the
      // platform connection, so they are written with the new tenant's id.
      await this.writePlatformAudit(tx, tenantId, {
        action: 'company.created',
        entityType: 'company',
        entityId: newCompanyId,
        entityLabel: dto.displayName,
        isSensitive: true,
        after: { companyCode: dto.companyCode, displayName: dto.displayName, planCode: dto.planCode },
      });

      await this.writePlatformOutbox(tx, tenantId, {
        eventType: DOMAIN_EVENTS.COMPANY_CREATED,
        aggregateType: 'company',
        aggregateId: newCompanyId,
        payload: { companyId: newCompanyId, companyCode: dto.companyCode, createdByUserId: actorId },
      });

      await this.writePlatformOutbox(tx, tenantId, {
        eventType: DOMAIN_EVENTS.USER_INVITED,
        aggregateType: 'user',
        aggregateId: adminUserId,
        payload: {
          userId: adminUserId,
          roleCodes: ['COMPANY_ADMIN'],
          invitedByUserId: actorId,
          isCompanyAdmin: true,
        },
      });

      return newCompanyId;
    });

    this.logger.log(`Company ${dto.companyCode} created (${companyId})`);
    return this.getById(companyId);
  }

  async update(companyId: string, dto: UpdateCompanyDto): Promise<CompanyDetail> {
    const actorId = this.context.userId ?? null;

    await this.transactions.runAsPlatform(async (tx) => {
      const existing = await this.loadForUpdate(tx, companyId);

      const updated = await tx.$executeRaw`
        UPDATE rms.companies
           SET legal_name            = COALESCE(${dto.legalName ?? null}, legal_name),
               display_name          = COALESCE(${dto.displayName ?? null}, display_name),
               industry              = COALESCE(${dto.industry ?? null}, industry),
               website_url           = COALESCE(${dto.websiteUrl ?? null}, website_url),
               address_line1         = COALESCE(${dto.addressLine1 ?? null}, address_line1),
               address_line2         = COALESCE(${dto.addressLine2 ?? null}, address_line2),
               city                  = COALESCE(${dto.city ?? null}, city),
               state_province        = COALESCE(${dto.stateProvince ?? null}, state_province),
               postal_code           = COALESCE(${dto.postalCode ?? null}, postal_code),
               country_code          = COALESCE(${dto.countryCode ?? null}, country_code),
               primary_contact_name  = COALESCE(${dto.primaryContactName ?? null}, primary_contact_name),
               primary_contact_email = COALESCE(${dto.primaryContactEmail ?? null}, primary_contact_email),
               primary_contact_phone = COALESCE(${dto.primaryContactPhone ?? null}, primary_contact_phone),
               billing_contact_email = COALESCE(${dto.billingContactEmail ?? null}, billing_contact_email),
               default_currency_code = COALESCE(${dto.defaultCurrencyCode ?? null}, default_currency_code),
               default_timezone      = COALESCE(${dto.defaultTimezone ?? null}, default_timezone),
               updated_by            = ${actorId}::uuid
         WHERE id = ${companyId}::uuid
           AND version = ${dto.version}
      `;

      // Zero rows means a concurrent writer already bumped the version.
      if (updated === 0) throw new ConcurrencyException('company');

      await this.writePlatformAudit(tx, existing.tenant_id, {
        action: 'company.updated',
        entityType: 'company',
        entityId: companyId,
        entityLabel: dto.displayName ?? existing.display_name,
        after: { ...dto, version: undefined },
      });
    });

    return this.getById(companyId);
  }

  /**
   * Blocks sign-in and all API access for the tenant without touching its data.
   * PrincipalResolver re-reads this on every request, so the change takes
   * effect immediately for existing sessions too.
   */
  async setLoginEnabled(companyId: string, dto: ToggleCompanyLoginDto): Promise<CompanyDetail> {
    const actorId = this.context.userId ?? null;

    await this.transactions.runAsPlatform(async (tx) => {
      const existing = await this.loadForUpdate(tx, companyId);

      await tx.$executeRaw`
        UPDATE rms.tenants
           SET login_enabled         = ${dto.loginEnabled},
               login_disabled_reason = ${dto.loginEnabled ? null : (dto.reason ?? null)},
               updated_by            = ${actorId}::uuid
         WHERE id = ${existing.tenant_id}::uuid
      `;

      await tx.$executeRaw`
        INSERT INTO rms.tenant_status_history
               (tenant_id, previous_status, new_status, previous_login_enabled, new_login_enabled, reason, changed_by)
        VALUES (${existing.tenant_id}::uuid, ${existing.tenant_status}, ${existing.tenant_status},
                ${existing.login_enabled}, ${dto.loginEnabled}, ${dto.reason ?? null}, ${actorId}::uuid)
      `;

      await this.writePlatformAudit(tx, existing.tenant_id, {
        action: dto.loginEnabled ? 'company.login_enabled' : 'company.login_disabled',
        entityType: 'company',
        entityId: companyId,
        entityLabel: existing.display_name,
        isSensitive: true,
        before: { loginEnabled: existing.login_enabled },
        after: { loginEnabled: dto.loginEnabled, reason: dto.reason ?? null },
      });

      await this.writePlatformOutbox(tx, existing.tenant_id, {
        eventType: dto.loginEnabled
          ? DOMAIN_EVENTS.COMPANY_LOGIN_ENABLED
          : DOMAIN_EVENTS.COMPANY_LOGIN_DISABLED,
        aggregateType: 'company',
        aggregateId: companyId,
        payload: { companyId, loginEnabled: dto.loginEnabled },
      });
    });

    return this.getById(companyId);
  }

  async softDelete(companyId: string, dto: SoftDeleteCompanyDto): Promise<void> {
    const actorId = this.context.userId ?? null;

    await this.transactions.runAsPlatform(async (tx) => {
      const existing = await this.loadForUpdate(tx, companyId);

      await tx.$executeRaw`
        UPDATE rms.companies
           SET is_deleted = TRUE, deleted_by = ${actorId}::uuid, status = 'CLOSED'
         WHERE id = ${companyId}::uuid
      `;

      // Soft deleting the tenant keeps every row intact while making the whole
      // tenant unreachable - PrincipalResolver rejects a deleted tenant.
      await tx.$executeRaw`
        UPDATE rms.tenants
           SET is_deleted = TRUE, deleted_by = ${actorId}::uuid,
               status = 'CANCELLED', login_enabled = FALSE,
               login_disabled_reason = ${dto.reason}
         WHERE id = ${existing.tenant_id}::uuid
      `;

      await tx.$executeRaw`
        INSERT INTO rms.tenant_status_history
               (tenant_id, previous_status, new_status, previous_login_enabled, new_login_enabled, reason, changed_by)
        VALUES (${existing.tenant_id}::uuid, ${existing.tenant_status}, 'CANCELLED',
                ${existing.login_enabled}, FALSE, ${dto.reason}, ${actorId}::uuid)
      `;

      await this.writePlatformAudit(tx, existing.tenant_id, {
        action: 'company.soft_deleted',
        entityType: 'company',
        entityId: companyId,
        entityLabel: existing.display_name,
        isSensitive: true,
        after: { reason: dto.reason },
      });

      await this.writePlatformOutbox(tx, existing.tenant_id, {
        eventType: DOMAIN_EVENTS.COMPANY_SOFT_DELETED,
        aggregateType: 'company',
        aggregateId: companyId,
        payload: { companyId, reason: dto.reason },
      });
    });
  }

  async restore(companyId: string): Promise<CompanyDetail> {
    const actorId = this.context.userId ?? null;

    await this.transactions.runAsPlatform(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ tenant_id: string; display_name: string }>>`
        SELECT tenant_id, display_name FROM rms.companies
         WHERE id = ${companyId}::uuid AND is_deleted = TRUE
      `;
      const existing = rows[0];
      if (!existing) throw new NotFoundException('Company');

      await tx.$executeRaw`
        UPDATE rms.companies
           SET is_deleted = FALSE, status = 'ACTIVE', updated_by = ${actorId}::uuid
         WHERE id = ${companyId}::uuid
      `;

      // Login stays disabled on restore: re-enabling access is a separate,
      // deliberate decision rather than a side effect of undeleting.
      await tx.$executeRaw`
        UPDATE rms.tenants
           SET is_deleted = FALSE, status = 'ACTIVE', login_enabled = FALSE,
               login_disabled_reason = 'Restored; login must be re-enabled explicitly',
               updated_by = ${actorId}::uuid
         WHERE id = ${existing.tenant_id}::uuid
      `;

      await this.writePlatformAudit(tx, existing.tenant_id, {
        action: 'company.restored',
        entityType: 'company',
        entityId: companyId,
        entityLabel: existing.display_name,
        isSensitive: true,
      });
    });

    return this.getById(companyId);
  }

  async assignPlan(companyId: string, dto: AssignPlanDto): Promise<CompanyDetail> {
    const actorId = this.context.userId ?? null;

    await this.transactions.runAsPlatform(async (tx) => {
      const existing = await this.loadForUpdate(tx, companyId);

      const current = await tx.$queryRaw<Array<{ id: string; status: string; plan_code: string }>>`
        SELECT s.id, s.status, p.plan_code
          FROM rms.subscriptions s
          JOIN rms.subscription_plans p ON p.id = s.subscription_plan_id
         WHERE s.tenant_id = ${existing.tenant_id}::uuid AND s.is_deleted = FALSE
         ORDER BY s.created_at DESC LIMIT 1
      `;

      // Only one live subscription per tenant is allowed by
      // uq_subscriptions_one_live_per_tenant, so close the old one first.
      if (current[0]) {
        await tx.$executeRaw`
          UPDATE rms.subscriptions
             SET status = 'CANCELLED', cancelled_at = now(),
                 cancellation_reason = 'Superseded by a plan change',
                 updated_by = ${actorId}::uuid
           WHERE id = ${current[0].id}::uuid
        `;
      }

      await this.insertSubscription(
        tx,
        existing.tenant_id,
        dto.planCode,
        dto.trialDays ?? null,
        dto.notes ?? null,
        actorId
      );

      await this.writePlatformAudit(tx, existing.tenant_id, {
        action: 'subscription.plan_assigned',
        entityType: 'subscription',
        entityId: companyId,
        entityLabel: existing.display_name,
        isSensitive: true,
        before: { planCode: current[0]?.plan_code ?? null },
        after: { planCode: dto.planCode, notes: dto.notes ?? null },
      });

      await this.writePlatformOutbox(tx, existing.tenant_id, {
        eventType: DOMAIN_EVENTS.SUBSCRIPTION_CHANGED,
        aggregateType: 'subscription',
        aggregateId: companyId,
        payload: {
          previousStatus: current[0]?.status ?? null,
          newStatus: 'ACTIVE',
          planCode: dto.planCode,
          source: 'MANUAL',
        },
      });
    });

    return this.getById(companyId);
  }

  // ---------------------------------------------------------------------------
  // helpers
  // ---------------------------------------------------------------------------

  private async insertSubscription(
    tx: PlatformTx,
    tenantId: string,
    planCode: PlanCode,
    trialDaysOverride: number | null,
    notes: string | null,
    actorId: string | null
  ): Promise<void> {
    const inserted = await tx.$executeRaw`
      INSERT INTO rms.subscriptions
             (tenant_id, subscription_plan_id, status, source,
              current_period_start, current_period_end, trial_ends_at, activated_at, notes, created_by)
      SELECT ${tenantId}::uuid,
             p.id,
             CASE WHEN COALESCE(${trialDaysOverride}::int, p.trial_period_days) > 0 THEN 'TRIALING' ELSE 'ACTIVE' END,
             'MANUAL',
             now(),
             now() + interval '1 month',
             CASE WHEN COALESCE(${trialDaysOverride}::int, p.trial_period_days) > 0
                  THEN now() + (COALESCE(${trialDaysOverride}::int, p.trial_period_days)::text || ' days')::interval
                  ELSE NULL END,
             now(),
             ${notes},
             ${actorId}::uuid
        FROM rms.subscription_plans p
       WHERE p.plan_code = ${planCode} AND p.is_active = TRUE
    `;

    if (inserted === 0) {
      throw new NotFoundException('Subscription plan');
    }
  }

  private async assertCompanyCodeAvailable(tx: PlatformTx, companyCode: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ taken: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM rms.tenants  WHERE tenant_code = ${companyCode}
        UNION ALL
        SELECT 1 FROM rms.companies WHERE lower(company_code) = lower(${companyCode}) AND is_deleted = FALSE
      ) AS taken
    `;

    if (rows[0]?.taken) {
      throw new ConflictException('That company code is already in use.');
    }
  }

  private async assertAdminEmailAvailable(tx: PlatformTx, email: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ taken: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM rms.users
         WHERE email_normalized = lower(btrim(${email})) AND is_deleted = FALSE
      ) AS taken
    `;

    if (rows[0]?.taken) {
      // Safe to reveal: the Super Admin is authorised across the platform.
      throw new ConflictException('A user with that email already exists on the platform.');
    }
  }

  private async loadForUpdate(
    tx: PlatformTx,
    companyId: string
  ): Promise<{
    tenant_id: string;
    display_name: string;
    tenant_status: string;
    login_enabled: boolean;
  }> {
    const rows = await tx.$queryRaw<
      Array<{ tenant_id: string; display_name: string; tenant_status: string; login_enabled: boolean }>
    >`
      SELECT c.tenant_id, c.display_name, t.status AS tenant_status, t.login_enabled
        FROM rms.companies c
        JOIN rms.tenants t ON t.id = c.tenant_id
       WHERE c.id = ${companyId}::uuid AND c.is_deleted = FALSE
    `;

    const row = rows[0];
    if (!row) throw new NotFoundException('Company');
    return row;
  }

  /** AuditService reads the ambient tenant; platform work supplies it explicitly. */
  private async writePlatformAudit(
    tx: PlatformTx,
    tenantId: string,
    entry: {
      action: string;
      entityType: string;
      entityId: string;
      entityLabel?: string | null;
      isSensitive?: boolean;
      before?: Record<string, unknown>;
      after?: Record<string, unknown>;
    }
  ): Promise<void> {
    const requestContext = this.context.get();
    const principal = requestContext?.principal;

    await tx.$executeRaw`
      INSERT INTO rms.audit_logs
             (tenant_id, actor_user_id, actor_type, actor_display, actor_roles,
              action, entity_type, entity_id, entity_label, outcome, is_sensitive_access,
              before_state, after_state, source_ip_hash, user_agent_hash, correlation_id,
              request_path, http_method)
      VALUES (${tenantId}::uuid, ${principal?.userId ?? null}::uuid, 'SUPER_ADMIN',
              ${principal?.displayName ?? null}, ${principal?.roles ?? []}::text[],
              ${entry.action}, ${entry.entityType}, ${entry.entityId}::uuid, ${entry.entityLabel ?? null},
              'SUCCESS', ${entry.isSensitive ?? false},
              ${entry.before ? JSON.stringify(entry.before) : null}::jsonb,
              ${entry.after ? JSON.stringify(entry.after) : null}::jsonb,
              ${requestContext?.sourceIpHash ?? null}, ${requestContext?.userAgentHash ?? null},
              ${requestContext?.correlationId ?? null}, ${requestContext?.path ?? null},
              ${requestContext?.method ?? null})
    `;
  }

  private async writePlatformOutbox(
    tx: PlatformTx,
    tenantId: string,
    message: {
      eventType: string;
      aggregateType: string;
      aggregateId: string;
      payload: Record<string, unknown>;
    }
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO rms.outbox_events
             (tenant_id, event_type, event_version, aggregate_type, aggregate_id,
              payload, status, available_at, correlation_id, created_by)
      VALUES (${tenantId}::uuid, ${message.eventType}, 1, ${message.aggregateType},
              ${message.aggregateId}::uuid, ${JSON.stringify(message.payload)}::jsonb,
              'PENDING', now(), ${this.context.correlationId}, ${this.context.userId ?? null}::uuid)
    `;
  }

  private toSummary(row: CompanyRow): CompanySummary {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      companyCode: row.company_code,
      displayName: row.display_name,
      legalName: row.legal_name,
      status: row.status as CompanySummary['status'],
      logoUrl: row.logo_object_key ? `/api/v1/files/by-key/${encodeURIComponent(row.logo_object_key)}` : null,
      city: row.city,
      countryCode: row.country_code,
      loginEnabled: row.login_enabled,
      planCode: row.plan_code,
      subscriptionStatus: (row.subscription_status as SubscriptionStatus | null) ?? null,
      userCount: Number(row.user_count),
      activeJobCount: Number(row.active_job_count),
      candidateCount: Number(row.candidate_count),
    };
  }

  private toDetail(row: CompanyRow & Record<string, unknown>): CompanyDetail {
    return {
      ...this.toSummary(row),
      tenantCode: row.tenant_code,
      tenantStatus: row.tenant_status as CompanyDetail['tenantStatus'],
      registrationNumber: (row.registration_number as string | null) ?? null,
      taxIdentifier: (row.tax_identifier as string | null) ?? null,
      industry: (row.industry as string | null) ?? null,
      websiteUrl: (row.website_url as string | null) ?? null,
      addressLine1: (row.address_line1 as string | null) ?? null,
      addressLine2: (row.address_line2 as string | null) ?? null,
      stateProvince: (row.state_province as string | null) ?? null,
      postalCode: (row.postal_code as string | null) ?? null,
      primaryContactName: (row.primary_contact_name as string | null) ?? null,
      primaryContactEmail: (row.primary_contact_email as string | null) ?? null,
      primaryContactPhone: (row.primary_contact_phone as string | null) ?? null,
      billingContactEmail: (row.billing_contact_email as string | null) ?? null,
      defaultCurrencyCode: row.default_currency_code as string,
      defaultTimezone: row.default_timezone as string,
      onboardedAt: this.iso(row.onboarded_at),
      createdAt: this.iso(row.created_at)!,
      createdBy: (row.created_by as string | null) ?? null,
      updatedAt: this.iso(row.updated_at),
      updatedBy: (row.updated_by as string | null) ?? null,
      version: Number(row.version),
    };
  }

  private iso(value: unknown): string | null {
    return value instanceof Date ? value.toISOString() : null;
  }
}
