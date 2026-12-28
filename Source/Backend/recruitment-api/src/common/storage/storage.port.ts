/**
 * Storage port.
 *
 * The application only ever talks to this interface, so switching between the
 * real S3 adapter and the local development adapter is a module binding rather
 * than a code change. Large files never pass through the API container: the
 * browser uploads straight to S3 with a presigned URL and the server only
 * confirms the result.
 */

export interface PresignedUpload {
  uploadUrl: string;
  method: 'PUT' | 'POST';
  headers: Record<string, string>;
  fields: Record<string, string>;
  expiresAt: Date;
}

export interface StoredObjectMetadata {
  contentType: string;
  sizeBytes: number;
  checksumSha256: string | null;
  lastModified: Date;
}

export interface PresignUploadInput {
  bucket: string;
  objectKey: string;
  contentType: string;
  contentLength: number;
  ttlSeconds: number;
  kmsKeyId?: string;
  metadata?: Record<string, string>;
}

export interface PresignDownloadInput {
  bucket: string;
  objectKey: string;
  fileName: string;
  contentType: string;
  ttlSeconds: number;
}

export abstract class StoragePort {
  abstract presignUpload(input: PresignUploadInput): Promise<PresignedUpload>;

  abstract presignDownload(input: PresignDownloadInput): Promise<{ url: string; expiresAt: Date }>;

  /** Used on upload confirmation to verify what was actually stored. */
  abstract head(bucket: string, objectKey: string): Promise<StoredObjectMetadata | null>;

  abstract delete(bucket: string, objectKey: string): Promise<void>;

  abstract putObject(input: {
    bucket: string;
    objectKey: string;
    body: Buffer;
    contentType: string;
    kmsKeyId?: string;
  }): Promise<void>;
}

/**
 * Malware scanning port.
 *
 * The initial release ships a no-op implementation that marks assets SKIPPED
 * and records the decision; the production binding is an S3 event that invokes
 * a ClamAV Lambda and calls back into /internal/files/{id}/scan-result. Having
 * the seam from day one means enabling it is configuration, not a refactor.
 */
export abstract class MalwareScannerPort {
  abstract requestScan(input: { bucket: string; objectKey: string; fileAssetId: string }): Promise<void>;
}
