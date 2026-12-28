import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../config';
import { TenantTransactionService } from '../../common/database/tenant-transaction.service';
import { NotFoundException, ValidationException } from '../../common/errors';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { StoragePort } from '../../common/storage/storage.port';
import {
  buildObjectKey,
  isContentTypeAllowed,
  UPLOAD_POLICIES,
} from '../../common/storage/upload-policy';
import type { RequestUploadDto } from './dto/file.dto';
import type { FileAssetCategory } from '@rms/shared';

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(private readonly transactions: TenantTransactionService, private readonly context: RequestContextService, private readonly storage: StoragePort, private readonly config: AppConfigService) {}

  async requestUpload(dto: RequestUploadDto) {
    const tenantId = this.context.requireTenantId(); const actorId = this.context.userId; const id = randomUUID();
    this.logger.log(`Upload requested fileAssetId=${id} tenantId=${tenantId} category=${dto.assetCategory} owner=${dto.ownerEntityType}/${dto.ownerEntityId} sizeBytes=${dto.sizeBytes} contentType=${dto.contentType}`);
    const category = dto.assetCategory.toUpperCase() as FileAssetCategory;
    const policy = UPLOAD_POLICIES[category];

    if (!policy) {
      throw new ValidationException([{ field: 'assetCategory', message: 'The asset category is not supported.' }]);
    }

    if (!isContentTypeAllowed(policy, dto.contentType, dto.originalFileName)) {
      throw new ValidationException([{
        field: 'contentType',
        message: 'The file extension or content type is not permitted for this asset category.',
      }]);
    }

    const max = this.config.storage[policy.maxSizeBytesKey];
    if (dto.sizeBytes > max) {
      this.logger.warn(`Upload rejected fileAssetId=${id} reason=size-limit sizeBytes=${dto.sizeBytes} maxBytes=${max}`);
      throw new ValidationException([{ field: 'sizeBytes', message: 'The file exceeds the configured size limit.' }]);
    }
    const objectKey = buildObjectKey({
      tenantId,
      category,
      fileAssetId: id,
      originalFileName: dto.originalFileName,
      ownerEntityId: dto.ownerEntityId,
    });
    try {
      const upload = await this.storage.presignUpload({ bucket: this.config.storage.privateBucket, objectKey, contentType: dto.contentType, contentLength: dto.sizeBytes, ttlSeconds: this.config.storage.uploadTtlSec, kmsKeyId: this.config.storage.kmsKeyId });
      await this.transactions.run((tx) => tx.$executeRaw`INSERT INTO rms.file_assets (id, tenant_id, asset_category, owner_entity_type, owner_entity_id, bucket_name, object_key, original_file_name, content_type, size_bytes, upload_status, uploaded_by, created_by) VALUES (${id}::uuid, ${tenantId}::uuid, ${dto.assetCategory}, ${dto.ownerEntityType}, ${dto.ownerEntityId}::uuid, ${this.config.storage.privateBucket}, ${objectKey}, ${dto.originalFileName}, ${dto.contentType}, ${dto.sizeBytes}, 'PENDING', ${actorId}::uuid, ${actorId}::uuid)`);
      this.logger.log(`Upload URL created fileAssetId=${id} bucket=${this.config.storage.privateBucket} method=${upload.method} expiresAt=${upload.expiresAt.toISOString()}`);
      return { fileAssetId: id, objectKey, uploadUrl: upload.uploadUrl, method: upload.method, headers: upload.headers, fields: upload.fields, expiresAt: upload.expiresAt.toISOString() };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown storage error';
      const name = error instanceof Error ? error.name : 'UnknownError';
      this.logger.error(`Upload presign failed fileAssetId=${id} bucket=${this.config.storage.privateBucket} error=${name}: ${message}`);
      throw error;
    }
  }

  async completeUpload(id: string) {
    const tenantId = this.context.requireTenantId();
    this.logger.log(`Upload confirmation started fileAssetId=${id} tenantId=${tenantId}`);
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ bucket_name: string; object_key: string; content_type: string; original_file_name: string }>>`SELECT bucket_name, object_key, content_type, original_file_name FROM rms.file_assets WHERE id = ${id}::uuid AND tenant_id = ${tenantId}::uuid AND is_deleted = FALSE`;
      if (!rows[0]) {
        this.logger.warn(`Upload confirmation failed fileAssetId=${id} reason=file-asset-not-found tenantId=${tenantId}`);
        throw new NotFoundException('File asset');
      }
      let metadata;
      try {
        metadata = await this.storage.head(rows[0].bucket_name, rows[0].object_key);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown storage error';
        const name = error instanceof Error ? error.name : 'UnknownError';
        this.logger.error(`Upload object check failed fileAssetId=${id} bucket=${rows[0].bucket_name} error=${name}: ${message}`);
        throw error;
      }
      if (!metadata) {
        this.logger.warn(`Upload confirmation failed fileAssetId=${id} reason=object-not-found bucket=${rows[0].bucket_name}`);
        throw new ValidationException([{ field: 'upload', message: 'The object is not available yet.' }]);
      }
      await tx.$executeRaw`UPDATE rms.file_assets SET upload_status = 'CONFIRMED', upload_completed_at = now(), size_bytes = ${metadata.sizeBytes}, checksum_sha256 = ${metadata.checksumSha256}, scan_status = 'SKIPPED', scanned_at = now() WHERE id = ${id}::uuid`;
      this.logger.log(`Upload confirmed fileAssetId=${id} bucket=${rows[0].bucket_name} sizeBytes=${metadata.sizeBytes} contentType=${metadata.contentType}`);
      return { fileAssetId: id, originalFileName: rows[0].original_file_name, contentType: rows[0].content_type, sizeBytes: metadata.sizeBytes, status: 'CONFIRMED' };
    });
  }

  async requestDownload(id: string) {
    const tenantId = this.context.requireTenantId();
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ bucket_name: string; object_key: string; original_file_name: string; content_type: string; upload_status: string; scan_status: string }>>`
        SELECT bucket_name, object_key, original_file_name, content_type, upload_status, scan_status
          FROM rms.file_assets
         WHERE id = ${id}::uuid AND tenant_id = ${tenantId}::uuid AND is_deleted = FALSE
      `;
      const asset = rows[0];
      if (!asset) throw new NotFoundException('File asset');
      if (asset.upload_status !== 'CONFIRMED' || !['SKIPPED', 'CLEAN'].includes(asset.scan_status)) {
        throw new ValidationException([{ field: 'file', message: 'The file is not available for download yet.' }]);
      }
      const download = await this.storage.presignDownload({
        bucket: asset.bucket_name,
        objectKey: asset.object_key,
        fileName: asset.original_file_name,
        contentType: asset.content_type,
        ttlSeconds: this.config.storage.uploadTtlSec,
      });
      return { fileAssetId: id, url: download.url, expiresAt: download.expiresAt.toISOString(), contentType: asset.content_type };
    });
  }
}
