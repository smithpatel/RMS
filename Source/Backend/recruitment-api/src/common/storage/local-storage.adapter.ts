import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { Injectable, Logger } from '@nestjs/common';

import { AppConfigService } from '../../config';
import {
  StoragePort,
  type PresignDownloadInput,
  type PresignUploadInput,
  type PresignedUpload,
  type StoredObjectMetadata,
} from './storage.port';

/**
 * Local development storage.
 *
 * Writes under ./.localdev/s3 and hands out URLs that point back at the API's
 * own /api/v1/files/local-* endpoints, so the browser upload flow is byte for
 * byte the same shape as the S3 one. It is bound ONLY when
 * AWS_ADAPTER_MODE=local, which env.validation.ts rejects outright in
 * production - there is no way to ship this adapter to prod by accident.
 */
@Injectable()
export class LocalStorageAdapter extends StoragePort {
  private readonly logger = new Logger(LocalStorageAdapter.name);
  private readonly root: string;

  constructor(private readonly config: AppConfigService) {
    super();
    this.root = resolve(process.cwd(), '.localdev', 's3');
    this.logger.warn(`Local storage adapter active. Objects are written to ${this.root}`);
  }

  private pathFor(bucket: string, objectKey: string): string {
    // Reject traversal before touching the filesystem.
    const target = resolve(join(this.root, bucket, objectKey));
    const bucketRoot = resolve(join(this.root, bucket));
    if (!target.startsWith(bucketRoot)) {
      throw new Error('Rejected object key that escapes the bucket root.');
    }
    return target;
  }

  async presignUpload(input: PresignUploadInput): Promise<PresignedUpload> {
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const token = Buffer.from(`${input.bucket}|${input.objectKey}|${expiresAt.getTime()}`).toString('base64url');

    return {
      uploadUrl: `http://localhost:${this.config.port}/api/v1/files/local-upload/${token}`,
      method: 'PUT',
      headers: { 'Content-Type': input.contentType },
      fields: {},
      expiresAt,
    };
  }

  async presignDownload(input: PresignDownloadInput): Promise<{ url: string; expiresAt: Date }> {
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const token = Buffer.from(`${input.bucket}|${input.objectKey}|${expiresAt.getTime()}`).toString('base64url');

    return {
      url: `http://localhost:${this.config.port}/api/v1/files/local-download/${token}`,
      expiresAt,
    };
  }

  async head(bucket: string, objectKey: string): Promise<StoredObjectMetadata | null> {
    const path = this.pathFor(bucket, objectKey);

    try {
      const stats = await stat(path);
      const body = await readFile(path);
      const meta = await readFile(`${path}.meta.json`, 'utf8').then(
        (raw) => JSON.parse(raw) as { contentType?: string },
        () => ({ contentType: 'application/octet-stream' })
      );

      return {
        contentType: meta.contentType ?? 'application/octet-stream',
        sizeBytes: stats.size,
        checksumSha256: createHash('sha256').update(body).digest('base64'),
        lastModified: stats.mtime,
      };
    } catch {
      return null;
    }
  }

  async delete(bucket: string, objectKey: string): Promise<void> {
    const path = this.pathFor(bucket, objectKey);
    await rm(path, { force: true });
    await rm(`${path}.meta.json`, { force: true });
  }

  async putObject(input: {
    bucket: string;
    objectKey: string;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    const path = this.pathFor(input.bucket, input.objectKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, input.body);
    await writeFile(`${path}.meta.json`, JSON.stringify({ contentType: input.contentType }), 'utf8');
  }

  /** Used by the local upload/download endpoints to decode their token. */
  decodeToken(token: string): { bucket: string; objectKey: string; expiresAt: Date } | null {
    try {
      const [bucket, objectKey, expiry] = Buffer.from(token, 'base64url').toString('utf8').split('|');
      if (!bucket || !objectKey || !expiry) return null;
      return { bucket, objectKey, expiresAt: new Date(Number(expiry)) };
    } catch {
      return null;
    }
  }

  async readObject(bucket: string, objectKey: string): Promise<Buffer | null> {
    try {
      return await readFile(this.pathFor(bucket, objectKey));
    } catch {
      return null;
    }
  }
}
