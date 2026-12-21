import { isSafeExternalUrl } from './sanitize';

const DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]{10,80}$/;

export function extractGoogleDriveFileId(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (
    host !== 'drive.google.com' &&
    host !== 'docs.google.com' &&
    host !== 'drive.usercontent.google.com'
  ) {
    return null;
  }

  // Matches /file/d/<id>/..., /document/d/<id>/..., /presentation/d/<id>/..., /spreadsheets/d/<id>/...
  const pathMatch = parsed.pathname.match(
    /\/(?:file|document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]{10,80})/,
  );
  if (pathMatch?.[1] && DRIVE_ID_PATTERN.test(pathMatch[1])) {
    return pathMatch[1];
  }

  // Matches ?id=<id> (open?id=, uc?export=download&id=, thumbnail?id=)
  const queryId = parsed.searchParams.get('id');
  if (queryId && DRIVE_ID_PATTERN.test(queryId)) {
    return queryId;
  }

  return null;
}

export function isGoogleDriveUrl(url: string | undefined | null): boolean {
  return extractGoogleDriveFileId(url) !== null;
}

/**
 * Converts a Google Drive share/view/download link into an embeddable preview URL
 * for iframes on desktop & mobile. Non-Drive URLs are returned if safe http(s).
 */
export function getDrivePdfPreviewUrl(url: string | undefined | null): string | null {
  const safe = isSafeExternalUrl(url);
  if (!safe) return null;
  const driveId = extractGoogleDriveFileId(safe);
  if (!driveId) return safe;
  return `https://drive.google.com/file/d/${driveId}/preview`;
}

/**
 * Converts a Google Drive link into a standard viewable page URL.
 */
export function getDrivePdfViewUrl(url: string | undefined | null): string | null {
  const safe = isSafeExternalUrl(url);
  if (!safe) return null;
  const driveId = extractGoogleDriveFileId(safe);
  if (!driveId) return safe;
  return `https://drive.google.com/file/d/${driveId}/view`;
}

/**
 * Converts a Google Drive link into a direct download URL.
 * Returns null if URL is unsafe.
 */
export function getDrivePdfDownloadUrl(url: string | undefined | null): string | null {
  const safe = isSafeExternalUrl(url);
  if (!safe) return null;
  const driveId = extractGoogleDriveFileId(safe);
  if (!driveId) return safe;
  return `https://drive.google.com/uc?export=download&id=${driveId}`;
}

/**
 * Normalizes Google Drive image links into a direct displayable image URL.
 * Leaves standard https/http image URLs and local asset paths untouched.
 */
export function normalizeImageUrl(url: string | undefined | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1200`;
  }
  return trimmed;
}

export function validateExternalResourceUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return 'Please enter a valid URL.';
  if (!isSafeExternalUrl(trimmed)) {
    return 'URL must start with https:// or http:// (for example, a Google Drive link).';
  }
  if (trimmed.length > 1200) {
    return 'URL is too long (maximum 1200 characters).';
  }
  return null;
}
