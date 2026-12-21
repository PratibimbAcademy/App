import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { SheetsSyncSettings } from '../types';

export const DEFAULT_SHEETS_SYNC_URL =
  'https://script.google.com/macros/s/AKfycbxB2r1vKLKYV6uIJtj8s4P4FIlBjoZK4hfSQ1epyjXwjNZT1mXX1X5DRUWfXeDwVzmx/exec';

export const DEFAULT_SHEETS_SYNC_SETTINGS: SheetsSyncSettings = {
  webAppUrl: DEFAULT_SHEETS_SYNC_URL,
  sheetUrl: '',
  isEnabled: true,
};

let cachedSettings: { value: SheetsSyncSettings; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 60_000;

function getEffectiveDefaultUrl(): string {
  const envUrl =
    typeof import.meta.env.VITE_SHEETS_SYNC_URL === 'string'
      ? import.meta.env.VITE_SHEETS_SYNC_URL.trim()
      : '';
  return envUrl || DEFAULT_SHEETS_SYNC_URL;
}

export function isValidAppsScriptWebAppUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return (
      u.protocol === 'https:' &&
      u.hostname === 'script.google.com' &&
      u.pathname.includes('/macros/s/') &&
      u.pathname.endsWith('/exec')
    );
  } catch {
    return false;
  }
}

export function clearSheetsSettingsCache(): void {
  cachedSettings = null;
}

export async function fetchSheetsSyncSettings(forceFresh = false): Promise<SheetsSyncSettings> {
  if (!forceFresh && cachedSettings && Date.now() - cachedSettings.fetchedAt < CACHE_TTL_MS) {
    return cachedSettings.value;
  }

  const fallbackUrl = getEffectiveDefaultUrl();
  const fallbackValue: SheetsSyncSettings = {
    webAppUrl: fallbackUrl,
    sheetUrl: '',
    isEnabled: isValidAppsScriptWebAppUrl(fallbackUrl),
  };

  if (!auth.currentUser) {
    return fallbackValue;
  }

  try {
    const snap = await getDoc(doc(db, 'sheets_settings', 'config'));
    if (!snap.exists()) {
      cachedSettings = { value: fallbackValue, fetchedAt: Date.now() };
      return fallbackValue;
    }
    const d = snap.data() as Record<string, unknown>;
    const savedUrl = typeof d.webAppUrl === 'string' && d.webAppUrl.trim() ? d.webAppUrl.trim() : fallbackUrl;
    const value: SheetsSyncSettings = {
      webAppUrl: savedUrl,
      sheetUrl: typeof d.sheetUrl === 'string' ? d.sheetUrl.trim() : '',
      isEnabled: d.isEnabled === true,
      updatedAt: d.updatedAt,
    };
    cachedSettings = { value, fetchedAt: Date.now() };
    return value;
  } catch {
    return fallbackValue;
  }
}

export async function saveSheetsSyncSettings(
  input: Omit<SheetsSyncSettings, 'updatedAt'>,
): Promise<void> {
  const path = 'sheets_settings/config';
  const cleanUrl = input.webAppUrl.trim();
  const cleanSheetUrl = input.sheetUrl.trim();

  if (cleanUrl && !isValidAppsScriptWebAppUrl(cleanUrl)) {
    throw new Error(
      'Enter a valid Google Apps Script Web App URL (must start with https://script.google.com/macros/s/ and end with /exec).',
    );
  }
  if (input.isEnabled && !cleanUrl) {
    throw new Error('Add your Google Apps Script Web App URL before enabling live sync.');
  }
  if (cleanSheetUrl && !/^https:\/\//i.test(cleanSheetUrl)) {
    throw new Error('Google Sheet link must start with https://');
  }

  try {
    await setDoc(doc(db, 'sheets_settings', 'config'), {
      webAppUrl: cleanUrl.slice(0, 600),
      sheetUrl: cleanSheetUrl.slice(0, 600),
      isEnabled: Boolean(input.isEnabled),
      updatedAt: serverTimestamp(),
    });
    cachedSettings = {
      value: {
        webAppUrl: cleanUrl,
        sheetUrl: cleanSheetUrl,
        isEnabled: Boolean(input.isEnabled),
      },
      fetchedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

interface SyncResponse {
  ok: boolean;
  action?: string;
  error?: string;
  result?: Record<string, unknown>;
}

/**
 * Low-level authenticated POST helper for Google Apps Script.
 * - Uses text/plain to avoid CORS preflight failures on Apps Script Web Apps.
 * - Always attaches a fresh Firebase ID Token verified server-side.
 * - Never sends passwords, OTPs, or secrets.
 */
async function postToAppsScript(
  webAppUrl: string,
  payload: Record<string, unknown>,
  options?: { forceRefreshToken?: boolean },
): Promise<SyncResponse> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'Not signed in.' };
  }
  const idToken = await user.getIdToken(Boolean(options?.forceRefreshToken));
  const res = await fetch(webAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      ...payload,
      idToken,
    }),
  });
  const text = await res.text();
  try {
    return JSON.parse(text) as SyncResponse;
  } catch {
    return {
      ok: false,
      error: res.ok
        ? 'Unexpected non-JSON response from Apps Script.'
        : `HTTP ${res.status}: Could not reach Apps Script Web App.`,
    };
  }
}

/**
 * Fire-and-forget wrapper for live student/admin events.
 * Always non-blocking so Login, Payment, or Test Submit never fails if Sheets is slow or unconfigured.
 */
async function triggerBackgroundSync(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  try {
    if (!auth.currentUser) return;
    const settings = await fetchSheetsSyncSettings();
    if (!settings.isEnabled || !isValidAppsScriptWebAppUrl(settings.webAppUrl)) return;
    await postToAppsScript(settings.webAppUrl, { action, ...payload });
  } catch {
    // Non-blocking: Firestore remains the primary source of truth.
  }
}

export async function syncStudentProfileToSheets(isNew = false): Promise<void> {
  await triggerBackgroundSync('sync_student_profile', { isNew });
}

export async function syncStudentLoginToSheets(): Promise<void> {
  await triggerBackgroundSync('sync_login');
}

export async function syncPaymentSubmittedToSheets(paymentId: string): Promise<void> {
  if (!paymentId) return;
  await triggerBackgroundSync('sync_payment_submitted', { paymentId });
}

export async function syncPaymentReviewedToSheets(paymentId: string): Promise<void> {
  if (!paymentId) return;
  await triggerBackgroundSync('sync_payment_reviewed', { paymentId });
}

export async function syncTestSubmittedToSheets(attemptId: string): Promise<void> {
  if (!attemptId) return;
  await triggerBackgroundSync('sync_test_submitted', { attemptId });
}

export async function testSheetsConnection(overrideUrl?: string): Promise<SyncResponse> {
  const settings = await fetchSheetsSyncSettings(true);
  const url = (overrideUrl ?? settings.webAppUrl).trim();
  if (!isValidAppsScriptWebAppUrl(url)) {
    throw new Error('Enter a valid Apps Script Web App URL ending with /exec.');
  }
  return postToAppsScript(url, { action: 'test_connection' }, { forceRefreshToken: true });
}

export async function runSheetsBackfillPage(params: {
  collection: 'users' | 'payments' | 'entitlements' | 'attempts';
  pageToken?: string;
  overrideUrl?: string;
}): Promise<{ processed: number; nextPageToken: string }> {
  const settings = await fetchSheetsSyncSettings(true);
  const url = (params.overrideUrl ?? settings.webAppUrl).trim();
  if (!isValidAppsScriptWebAppUrl(url)) {
    throw new Error('Enter a valid Apps Script Web App URL ending with /exec.');
  }
  const resp = await postToAppsScript(url, {
    action: 'admin_backfill',
    collection: params.collection,
    pageToken: params.pageToken || '',
  });
  if (!resp.ok) {
    throw new Error(resp.error || `Backfill failed for ${params.collection}.`);
  }
  const result = resp.result ?? {};
  return {
    processed: typeof result.processed === 'number' ? result.processed : 0,
    nextPageToken: typeof result.nextPageToken === 'string' ? result.nextPageToken : '',
  };
}
