import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger } from '@nestjs/common';

import { AppConfigService } from '../../config';

import {
  StoragePort,
  type PresignDownloadInput,
  type PresignUploadInput,
  type PresignedUpload,
  type StoredObjectMetadata,
} from './storage.port';

@Injectable()
export class S3StorageAdapter extends StoragePort {
  private readonly logger = new Logger(S3StorageAdapter.name);
  private readonly client: S3Client;

  constructor(config: AppConfigService) {
    super();
    this.client = new S3Client({
      region: config.awsRegion,
      ...(config.awsEndpointUrl ? { endpoint: config.awsEndpointUrl, forcePathStyle: true } : {}),
    });
  }

  async presignUpload(input: PresignUploadInput): Promise<PresignedUpload> {
    this.logger.log(`Creating S3 upload URL bucket=${input.bucket} contentType=${input.contentType} contentLength=${input.contentLength}`);
    const encryptionHeaders: Record<string, string> = input.kmsKeyId
      ? {
          'x-amz-server-side-encryption': 'aws:kms',
          'x-amz-server-side-encryption-aws-kms-key-id': input.kmsKeyId,
        }
      : { 'x-amz-server-side-encryption': 'AES256' };
    const command = new PutObjectCommand({
      Bucket: input.bucket,
      Key: input.objectKey,
      ContentType: input.contentType,
      ContentLength: input.contentLength,
      ...(input.kmsKeyId
        ? { ServerSideEncryption: 'aws:kms' as const, SSEKMSKeyId: input.kmsKeyId }
        : { ServerSideEncryption: 'AES256' as const }),
      Metadata: input.metadata,
    });

    let uploadUrl: string;
    try {
      uploadUrl = await getSignedUrl(this.client, command, {
        expiresIn: input.ttlSeconds,
        signableHeaders: new Set([
          'content-type',
          'content-length',
          'x-amz-server-side-encryption',
          'x-amz-server-side-encryption-aws-kms-key-id',
        ]),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown S3 signing error';
      const name = error instanceof Error ? error.name : 'UnknownError';
      this.logger.error(`S3 upload URL creation failed bucket=${input.bucket} error=${name}: ${message}`);
      throw error;
    }
    this.logger.log(`S3 upload URL created bucket=${input.bucket} expiresInSeconds=${input.ttlSeconds}`);

    return {
      uploadUrl,
      method: 'PUT',
      headers: {
        'Content-Type': input.contentType,
        ...encryptionHeaders,
      },
      fields: {},
      expiresAt: new Date(Date.now() + input.ttlSeconds * 1000),
    };
  }

  async presignDownload(input: PresignDownloadInput): Promise<{ url: string; expiresAt: Date }> {
    const command = new GetObjectCommand({
      Bucket: input.bucket,
      Key: input.objectKey,
      // Force a download with the original name rather than inline rendering,
      // which also prevents a stored HTML/SVG file from executing on our origin.
      ResponseContentDisposition: `attachment; filename="${input.fileName.replace(/"/g, '')}"`,
      ResponseContentType: input.contentType,
    });

    const url = await getSignedUrl(this.client, command, { expiresIn: input.ttlSeconds });

    return { url, expiresAt: new Date(Date.now() + input.ttlSeconds * 1000) };
  }

  async head(bucket: string, objectKey: string): Promise<StoredObjectMetadata | null> {
    try {
      const response = await this.client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
      return {
        contentType: response.ContentType ?? 'application/octet-stream',
        sizeBytes: response.ContentLength ?? 0,
        checksumSha256: response.ChecksumSHA256 ?? null,
        lastModified: response.LastModified ?? new Date(),
      };
    } catch (error) {
      if (error instanceof NotFound) return null;
      throw error;
    }
  }

  async delete(bucket: string, objectKey: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
  }

  async putObject(input: {
    bucket: string;
    objectKey: string;
    body: Buffer;
    contentType: string;
    kmsKeyId?: string;
  }): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: input.bucket,
        Key: input.objectKey,
        Body: input.body,
        ContentType: input.contentType,
        ...(input.kmsKeyId
          ? { ServerSideEncryption: 'aws:kms' as const, SSEKMSKeyId: input.kmsKeyId }
          : { ServerSideEncryption: 'AES256' as const }),
      })
    );
  }
}
