import type { FileAssetCategory } from '@rms/shared';

/**
 * Upload policy per asset category.
 *
 * Content types are an ALLOWLIST, never a blocklist, and the same list is
 * enforced twice: here when the presigned URL is minted (so S3 itself rejects a
 * mismatched upload), and again on upload confirmation when the stored object's
 * real content type is read back.
 */
export interface UploadPolicy {
  category: FileAssetCategory;
  allowedContentTypes: readonly string[];
  allowedExtensions: readonly string[];
  maxSizeBytesKey: 'maxResumeBytes' | 'maxDocumentBytes' | 'maxVideoBytes' | 'maxLogoBytes';
  /** Logos are the only assets that may ever be served publicly. */
  isPublic: boolean;
  requiresMalwareScan: boolean;
}

export const UPLOAD_POLICIES: Readonly<Record<FileAssetCategory, UploadPolicy>> = {
  RESUME: {
    category: 'RESUME',
    allowedContentTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    allowedExtensions: ['.pdf', '.doc', '.docx'],
    maxSizeBytesKey: 'maxResumeBytes',
    isPublic: false,
    requiresMalwareScan: true,
  },
  CANDIDATE_DOCUMENT: {
    category: 'CANDIDATE_DOCUMENT',
    allowedContentTypes: [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    allowedExtensions: ['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx'],
    maxSizeBytesKey: 'maxDocumentBytes',
    isPublic: false,
    requiresMalwareScan: true,
  },
  VIDEO_ANSWER: {
    category: 'VIDEO_ANSWER',
    allowedContentTypes: ['video/webm', 'video/mp4', 'video/quicktime'],
    allowedExtensions: ['.webm', '.mp4', '.mov'],
    maxSizeBytesKey: 'maxVideoBytes',
    isPublic: false,
    requiresMalwareScan: true,
  },
  COMPANY_LOGO: {
    category: 'COMPANY_LOGO',
    allowedContentTypes: ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'],
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.svg', '.webp'],
    maxSizeBytesKey: 'maxLogoBytes',
    isPublic: true,
    requiresMalwareScan: true,
  },
  USER_AVATAR: {
    category: 'USER_AVATAR',
    allowedContentTypes: ['image/png', 'image/jpeg', 'image/webp'],
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
    maxSizeBytesKey: 'maxLogoBytes',
    isPublic: false,
    requiresMalwareScan: true,
  },
  OFFER_LETTER: {
    category: 'OFFER_LETTER',
    allowedContentTypes: ['application/pdf'],
    allowedExtensions: ['.pdf'],
    maxSizeBytesKey: 'maxDocumentBytes',
    isPublic: false,
    requiresMalwareScan: false,
  },
  EXPORT: {
    category: 'EXPORT',
    allowedContentTypes: ['text/csv', 'application/json', 'application/zip'],
    allowedExtensions: ['.csv', '.json', '.zip'],
    maxSizeBytesKey: 'maxDocumentBytes',
    isPublic: false,
    requiresMalwareScan: false,
  },
  OTHER: {
    category: 'OTHER',
    allowedContentTypes: ['application/pdf', 'image/png', 'image/jpeg'],
    allowedExtensions: ['.pdf', '.png', '.jpg', '.jpeg'],
    maxSizeBytesKey: 'maxDocumentBytes',
    isPublic: false,
    requiresMalwareScan: true,
  },
};

const SAFE_FILENAME = /[^A-Za-z0-9._-]/g;

/**
 * Builds the S3 object key.
 *
 * Every key begins `tenants/{tenantId}/` - the same prefix the database CHECK
 * constraint `ck_fa_tenant_prefixed_key` enforces - so an object key can never
 * address another tenant's data even if an id is tampered with. The caller's
 * file name is sanitised and only used as a trailing label; the unique part is
 * always a server-generated id.
 */
export function buildObjectKey(input: {
  tenantId: string;
  category: FileAssetCategory;
  fileAssetId: string;
  originalFileName: string;
  ownerEntityId?: string | null;
}): string {
  const safeName = input.originalFileName.replace(SAFE_FILENAME, '_').slice(-80) || 'file';
  const folder = input.category.toLowerCase();
  const owner = input.ownerEntityId ? `${input.ownerEntityId}/` : '';

  return `tenants/${input.tenantId}/${folder}/${owner}${input.fileAssetId}-${safeName}`;
}

export function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf('.');
  return index === -1 ? '' : fileName.slice(index).toLowerCase();
}

export function isContentTypeAllowed(policy: UploadPolicy, contentType: string, fileName: string): boolean {
  const normalised = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  return (
    policy.allowedContentTypes.includes(normalised) &&
    policy.allowedExtensions.includes(extensionOf(fileName))
  );
}
