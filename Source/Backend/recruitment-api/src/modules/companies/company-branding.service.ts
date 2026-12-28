import { Injectable } from '@nestjs/common';

import { TenantTransactionService } from '../../common/database/tenant-transaction.service';
import { NotFoundException, ValidationException } from '../../common/errors';
import { StoragePort } from '../../common/storage/storage.port';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { AppConfigService } from '../../config';
import type { UpdateCompanyBrandingDto } from './dto/company-branding.dto';

interface CompanyBrandingRow {
  company_id: string;
  display_name: string;
  logo_file_asset_id: string | null;
  bucket_name: string | null;
  object_key: string | null;
  legal_name: string | null;
  industry: string | null;
  website_url: string | null;
  original_file_name: string | null;
  content_type: string | null;
  upload_status: string | null;
  scan_status: string | null;
}

export interface CompanyBranding {
  companyId: string;
  displayName: string;
  legalName: string | null;
  industry: string | null;
  websiteUrl: string | null;
  logoFileAssetId: string | null;
  logoUrl: string | null;
}

@Injectable()
export class CompanyBrandingService {
  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly context: RequestContextService,
    private readonly storage: StoragePort,
    private readonly config: AppConfigService
  ) {}

  async getBranding(): Promise<CompanyBranding> {
    const tenantId = this.context.requireTenantId();
    const company = await this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<CompanyBrandingRow[]>`
        SELECT c.id AS company_id, c.display_name, c.legal_name, c.industry, c.website_url,
               c.logo_file_asset_id,
               f.bucket_name, f.object_key, f.original_file_name, f.content_type,
               f.upload_status, f.scan_status
          FROM rms.companies c
          LEFT JOIN rms.file_assets f
            ON f.tenant_id = c.tenant_id
           AND f.id = c.logo_file_asset_id
         WHERE c.tenant_id = ${tenantId}::uuid
           AND c.is_deleted = FALSE
         ORDER BY c.created_at DESC
         LIMIT 1
      `;
      return rows[0] ?? null;
    });

    if (!company) throw new NotFoundException('Company');

    let logoUrl: string | null = null;
    if (
      company.logo_file_asset_id &&
      company.bucket_name &&
      company.object_key &&
      company.original_file_name &&
      company.content_type &&
      company.upload_status === 'CONFIRMED' &&
      ['SKIPPED', 'CLEAN'].includes(company.scan_status ?? '')
    ) {
      const download = await this.storage.presignDownload({
        bucket: company.bucket_name,
        objectKey: company.object_key,
        fileName: company.original_file_name,
        contentType: company.content_type,
        ttlSeconds: this.config.storage.downloadTtlSec,
      });
      logoUrl = download.url;
    }

    return {
      companyId: company.company_id,
      displayName: company.display_name,
      legalName: company.legal_name,
      industry: company.industry,
      websiteUrl: company.website_url,
      logoFileAssetId: company.logo_file_asset_id,
      logoUrl,
    };
  }

  async updateDetails(dto: UpdateCompanyBrandingDto): Promise<CompanyBranding> {
    const tenantId = this.context.requireTenantId();
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      const companies = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
          FROM rms.companies
         WHERE tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
         ORDER BY created_at DESC
         LIMIT 1
      `;
      const companyId = companies[0]?.id;
      if (!companyId) throw new NotFoundException('Company');

      await tx.$executeRaw`
        UPDATE rms.companies
           SET display_name = COALESCE(${dto.displayName ?? null}, display_name),
               legal_name = COALESCE(${dto.legalName ?? null}, legal_name),
               industry = COALESCE(${dto.industry ?? null}, industry),
               website_url = COALESCE(${dto.websiteUrl ?? null}, website_url),
               updated_at = now(),
               updated_by = ${actorId}::uuid,
               version = version + 1
         WHERE id = ${companyId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
      `;
    });

    return this.getBranding();
  }

  async setLogo(fileAssetId: string | null): Promise<CompanyBranding> {
    const tenantId = this.context.requireTenantId();
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      const companies = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
          FROM rms.companies
         WHERE tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
         ORDER BY created_at DESC
         LIMIT 1
      `;
      const companyId = companies[0]?.id;
      if (!companyId) throw new NotFoundException('Company');

      if (fileAssetId) {
        const assets = await tx.$queryRaw<Array<{ size_bytes: string }>>`
          SELECT size_bytes::text AS size_bytes
            FROM rms.file_assets
           WHERE id = ${fileAssetId}::uuid
             AND tenant_id = ${tenantId}::uuid
             AND owner_entity_type = 'COMPANY'
             AND owner_entity_id = ${companyId}::uuid
             AND asset_category = 'COMPANY_LOGO'
             AND content_type IN ('image/png', 'image/jpeg', 'image/webp')
             AND size_bytes <= ${this.config.storage.maxLogoBytes}
             AND upload_status = 'CONFIRMED'
             AND scan_status IN ('SKIPPED', 'CLEAN')
             AND is_deleted = FALSE
        `;
        if (!assets[0]) {
          throw new ValidationException([
            { field: 'fileAssetId', message: 'Choose a confirmed PNG, JPEG, or WebP logo for this company.' },
          ]);
        }
      }

      await tx.$executeRaw`
        UPDATE rms.companies
           SET logo_file_asset_id = ${fileAssetId}::uuid,
               updated_at = now(),
               updated_by = ${actorId}::uuid
        WHERE id = ${companyId}::uuid
          AND tenant_id = ${tenantId}::uuid
      `;
    });

    return this.getBranding();
  }
}
