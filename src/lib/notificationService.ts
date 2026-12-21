import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app, auth, db } from './firebase';
import type {
  AppNotification,
  NotificationCategory,
  NotificationSettings,
  NotificationTargetScope,
  NotificationTargetType,
  StudentTab,
} from '../types';

const NOTIFICATIONS_COL = 'notifications';
const READS_COL = 'notification_reads';
const FCM_TOKENS_COL = 'fcm_tokens';
const SETTINGS_DOC_REF = () => doc(db, 'notification_settings', 'config');

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  fcmEnabled: false,
  fcmVapidKey: '',
  autoNotifyTest: true,
  autoNotifyNote: true,
  autoNotifyCourse: true,
  autoNotifyPayment: true,
  whatsappEnabled: true,
  whatsappMode: 'manual_link',
  whatsappNumber: '',
  whatsappTemplate:
    'Namaste! Pratibimb Academy par naya update aaya hai:\n\n*{title}*\n{message}\n\nApp kholkar turant dekhein.',
  metaPhoneNumberId: '',
};

export interface SendNotificationInput {
  title: string;
  message: string;
  category: NotificationCategory;
  targetType: NotificationTargetType;
  targetId?: string;
  targetLabel?: string;
  targetUserId?: string;
  actionTab?: StudentTab | '';
  actionUrl?: string;
}

export interface ForegroundPushPayload {
  title: string;
  body: string;
  url?: string;
}

export interface FcmRegistrationResult {
  ok: boolean;
  message: string;
  token?: string;
}

function getTimestampMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null) {
    const maybe = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function formatNotificationTime(value: unknown): string {
  const ms = getTimestampMillis(value);
  if (!ms) return 'Just now';
  try {
    const diffSec = Math.floor((Date.now() - ms) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(ms).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

export function sortNotificationsNewestFirst(items: AppNotification[]): AppNotification[] {
  return [...items].sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
}

export function isSafeActionUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function cleanOptional(value: string | undefined, maxLen: number): string {
  return (value || '').trim().slice(0, maxLen);
}

// ---------- Settings CRUD ----------

export async function fetchNotificationSettings(): Promise<NotificationSettings> {
  try {
    const snap = await getDoc(SETTINGS_DOC_REF());
    if (!snap.exists()) return { ...DEFAULT_NOTIFICATION_SETTINGS };
    const data = snap.data() as Partial<NotificationSettings>;
    return {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...data,
    };
  } catch (err) {
    console.warn('Could not load notification settings, using defaults:', err);
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
}

export async function saveNotificationSettings(
  settings: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  const next: NotificationSettings = {
    fcmEnabled: Boolean(settings.fcmEnabled),
    fcmVapidKey: cleanOptional(settings.fcmVapidKey, 240),
    autoNotifyTest: settings.autoNotifyTest !== false,
    autoNotifyNote: settings.autoNotifyNote !== false,
    autoNotifyCourse: settings.autoNotifyCourse !== false,
    autoNotifyPayment: settings.autoNotifyPayment !== false,
    whatsappEnabled: settings.whatsappEnabled !== false,
    whatsappMode:
      settings.whatsappMode === 'cloud_api_future' ? 'cloud_api_future' : 'manual_link',
    whatsappNumber: cleanOptional(settings.whatsappNumber, 32),
    whatsappTemplate: cleanOptional(
      settings.whatsappTemplate || DEFAULT_NOTIFICATION_SETTINGS.whatsappTemplate,
      1000,
    ),
    metaPhoneNumberId: cleanOptional(settings.metaPhoneNumberId, 80),
  };

  await setDoc(SETTINGS_DOC_REF(), {
    ...next,
    updatedAt: serverTimestamp(),
  });
  return next;
}

// ---------- Send / List / Delete Notifications ----------

export async function sendNotification(
  input: SendNotificationInput,
  options?: { fcmEnabledOverride?: boolean },
): Promise<string> {
  const title = cleanOptional(input.title, 140);
  const message = cleanOptional(input.message, 1200);
  if (!title || !message) {
    throw new Error('Title and message are required.');
  }

  const targetScope: NotificationTargetScope =
    input.targetType === 'student' ? 'personal' : 'broadcast';

  const targetUserId = cleanOptional(input.targetUserId, 128);
  if (targetScope === 'personal' && !targetUserId) {
    throw new Error('Student UID is required for a personal notification.');
  }

  let fcmEnabled = options?.fcmEnabledOverride;
  if (fcmEnabled === undefined) {
    const cfg = await fetchNotificationSettings();
    fcmEnabled = cfg.fcmEnabled;
  }

  const payload: Record<string, unknown> = {
    title,
    message,
    category: input.category,
    targetScope,
    targetType: input.targetType,
    pushStatus: fcmEnabled ? 'queued_for_fcm' : 'in_app_only',
    sentBy: cleanOptional(auth.currentUser?.email || auth.currentUser?.uid || 'admin', 180),
    createdAt: serverTimestamp(),
  };

  const targetId = cleanOptional(input.targetId, 128);
  if (targetId) payload.targetId = targetId;

  const targetLabel = cleanOptional(input.targetLabel, 140);
  if (targetLabel) payload.targetLabel = targetLabel;

  if (targetScope === 'personal') {
    payload.targetUserId = targetUserId;
  }

  const actionTab = cleanOptional(input.actionTab, 40);
  if (actionTab) payload.actionTab = actionTab;

  const actionUrl = cleanOptional(input.actionUrl, 600);
  if (actionUrl && isSafeActionUrl(actionUrl)) {
    payload.actionUrl = actionUrl;
  }

  const ref = await addDoc(collection(db, NOTIFICATIONS_COL), payload);
  return ref.id;
}

export async function deleteNotification(notifId: string): Promise<void> {
  await deleteDoc(doc(db, NOTIFICATIONS_COL, notifId));
}

export async function fetchAllNotificationsForAdmin(maxItems = 150): Promise<AppNotification[]> {
  const q = query(collection(db, NOTIFICATIONS_COL), limit(maxItems));
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<AppNotification, 'id'>),
  }));
  return sortNotificationsNewestFirst(items);
}

// ---------- Student Real-Time Subscriptions (Zero Composite Index Needed) ----------

export function subscribeBroadcastNotifications(
  onData: (items: AppNotification[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(
    collection(db, NOTIFICATIONS_COL),
    where('targetScope', '==', 'broadcast'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AppNotification, 'id'>),
      }));
      onData(sortNotificationsNewestFirst(items));
    },
    (err) => {
      console.warn('Broadcast notifications stream error:', err);
      onError?.(err);
    },
  );
}

export function subscribePersonalNotifications(
  userId: string,
  onData: (items: AppNotification[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(
    collection(db, NOTIFICATIONS_COL),
    where('targetScope', '==', 'personal'),
    where('targetUserId', '==', userId),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AppNotification, 'id'>),
      }));
      onData(sortNotificationsNewestFirst(items));
    },
    (err) => {
      console.warn('Personal notifications stream error:', err);
      onError?.(err);
    },
  );
}

// ---------- Read / Unread State ----------

export function subscribeMyReadNotificationIds(
  userId: string,
  onData: (readIds: string[]) => void,
): () => void {
  return onSnapshot(
    doc(db, READS_COL, userId),
    (snap) => {
      if (!snap.exists()) {
        onData([]);
        return;
      }
      const data = snap.data() as { readIds?: unknown };
      const list = Array.isArray(data.readIds)
        ? data.readIds.filter((x): x is string => typeof x === 'string')
        : [];
      onData(list);
    },
    (err) => {
      console.warn('Notification reads stream error:', err);
      onData([]);
    },
  );
}

function capReadIds(ids: string[]): string[] {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  return unique.slice(-300);
}

export async function markNotificationRead(
  userId: string,
  notifId: string,
  currentReadIds: string[],
): Promise<void> {
  if (!userId || !notifId || currentReadIds.includes(notifId)) return;
  const next = capReadIds([...currentReadIds, notifId]);
  await setDoc(doc(db, READS_COL, userId), {
    readIds: next,
    updatedAt: serverTimestamp(),
  });
}

export async function markAllNotificationsRead(
  userId: string,
  allVisibleIds: string[],
  currentReadIds: string[],
): Promise<void> {
  if (!userId || allVisibleIds.length === 0) return;
  const next = capReadIds([...currentReadIds, ...allVisibleIds]);
  await setDoc(doc(db, READS_COL, userId), {
    readIds: next,
    updatedAt: serverTimestamp(),
  });
}

// ---------- Safe Auto-Notification Hooks (Non-Blocking) ----------

export async function autoNotifyNewTest(testName: string, seriesId: string, seriesName?: string): Promise<void> {
  try {
    const cfg = await fetchNotificationSettings();
    if (!cfg.autoNotifyTest) return;
    await sendNotification(
      {
        title: `Naya Test Published: ${testName}`,
        message: seriesName
          ? `${seriesName} me naya test "${testName}" ab live hai. Turant attempt karein!`
          : `Naya test "${testName}" ab live hai. Abhi attempt karein aur apni rank dekhein.`,
        category: 'test',
        targetType: seriesId ? 'series' : 'all',
        targetId: seriesId || undefined,
        targetLabel: seriesName || (seriesId ? 'Test Series' : 'All Students'),
        actionTab: 'my-tests',
      },
      { fcmEnabledOverride: cfg.fcmEnabled },
    );
  } catch (err) {
    console.warn('Auto-notify new test skipped:', err);
  }
}

export async function autoNotifyNewNote(noteTitle: string, subject?: string): Promise<void> {
  try {
    const cfg = await fetchNotificationSettings();
    if (!cfg.autoNotifyNote) return;
    await sendNotification(
      {
        title: `Naye Notes Upload Hue: ${noteTitle}`,
        message: subject
          ? `${subject} ke naye study notes "${noteTitle}" Study Library me jod diye gaye hain.`
          : `Naye study notes "${noteTitle}" ab Study Library me uplabdh hain.`,
        category: 'note',
        targetType: 'all',
        targetLabel: 'All Students',
        actionTab: 'library',
      },
      { fcmEnabledOverride: cfg.fcmEnabled },
    );
  } catch (err) {
    console.warn('Auto-notify new note skipped:', err);
  }
}

export async function autoNotifyNewCourse(courseTitle: string, isFree: boolean, price?: number): Promise<void> {
  try {
    const cfg = await fetchNotificationSettings();
    if (!cfg.autoNotifyCourse) return;
    await sendNotification(
      {
        title: `Naya Course Launch: ${courseTitle}`,
        message: isFree
          ? `Free course "${courseTitle}" ab sabhi students ke liye uplabdh hai.`
          : `Naya course "${courseTitle}" (Rs. ${price || 0}) ab enrollment ke liye taiyaar hai.`,
        category: 'course',
        targetType: 'all',
        targetLabel: 'All Students',
        actionTab: 'home',
      },
      { fcmEnabledOverride: cfg.fcmEnabled },
    );
  } catch (err) {
    console.warn('Auto-notify new course skipped:', err);
  }
}

export async function autoNotifyPaymentReviewed(params: {
  userId: string;
  itemTitle: string;
  itemType: 'course' | 'series' | 'note';
  amount: number;
  status: 'approved' | 'rejected';
  adminNote?: string;
}): Promise<void> {
  try {
    const cfg = await fetchNotificationSettings();
    if (!cfg.autoNotifyPayment) return;
    const isApproved = params.status === 'approved';
    const typeLabel =
      params.itemType === 'course'
        ? 'Course'
        : params.itemType === 'series'
          ? 'Test Series'
          : 'Notes';
    await sendNotification(
      {
        title: isApproved
          ? `Payment Approved: ${params.itemTitle}`
          : `Payment Rejected: ${params.itemTitle}`,
        message: isApproved
          ? `Aapka Rs. ${params.amount} ka payment approve ho gaya hai! "${params.itemTitle}" (${typeLabel}) ab aapki My Library me unlock hai.`
          : `Aapka Rs. ${params.amount} ka payment reject hua hai (${params.itemTitle}).${
              params.adminNote ? ` Kaaran: ${params.adminNote}` : ' Kripya UTR aur screenshot check karke dobara submit karein.'
            }`,
        category: 'payment',
        targetType: 'student',
        targetUserId: params.userId,
        targetLabel: typeLabel,
        actionTab: isApproved ? 'library' : 'profile',
      },
      { fcmEnabledOverride: cfg.fcmEnabled },
    );
  } catch (err) {
    console.warn('Auto-notify payment review skipped:', err);
  }
}

// ---------- Firebase Cloud Messaging (Spark-Plan ₹0 Client Registration) ----------

async function buildTokenDocId(userId: string, token: string): Promise<string> {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const raw = `${userId}:${token}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const encoded = new TextEncoder().encode(raw);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .slice(0, 12)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `tok_${safeUser}_${hex}`;
    } catch {
      // Fallback below
    }
  }
  const suffix = token.replace(/[^a-zA-Z0-9]/g, '').slice(-16);
  return `tok_${safeUser}_${suffix}`;
}

export async function isFcmSupportedInBrowser(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
      return false;
    }
    return await isSupported();
  } catch {
    return false;
  }
}

export async function registerFcmDeviceToken(
  userId: string,
  vapidKeyOverride?: string,
): Promise<FcmRegistrationResult> {
  if (!userId) {
    return { ok: false, message: 'Push notifications on karne ke liye pehle login karein.' };
  }

  const supported = await isFcmSupportedInBrowser();
  if (!supported) {
    return {
      ok: false,
      message:
        'Is browser/iFrame preview me Web Push support nahi hai. App ke andar Notification Inbox hamesha live chalega.',
    };
  }

  const cfg = await fetchNotificationSettings();
  const vapidKey = cleanOptional(vapidKeyOverride || cfg.fcmVapidKey, 240);
  if (!vapidKey) {
    return {
      ok: false,
      message:
        'Admin ne abhi FCM VAPID Key set nahi ki hai. Tab tak In-App Notification Inbox live chalega.',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        ok: false,
        message: 'Browser notification permission allow nahi ki gayi. Settings se allow karein.',
      };
    }

    const registration = await navigator.serviceWorker.register(
      `${import.meta.env.BASE_URL}firebase-messaging-sw.js`,
    );
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return {
        ok: false,
        message: 'FCM token nahi mil saka. VAPID Key aur browser permissions check karein.',
      };
    }

    const tokenDocId = await buildTokenDocId(userId, token);
    const platform =
      typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'web';

    await setDoc(doc(db, FCM_TOKENS_COL, tokenDocId), {
      userId,
      token,
      platform,
      updatedAt: serverTimestamp(),
    });

    return {
      ok: true,
      token,
      message: 'Is device par FCM Push Notifications safaltapoorvak enable ho gaye hain!',
    };
  } catch (err) {
    console.warn('FCM token registration failed:', err);
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Push enable nahi ho saka: ${err.message}`
          : 'Push notification enable karne me error aayi.',
    };
  }
}

export function subscribeForegroundPush(
  onPayload: (payload: ForegroundPushPayload) => void,
): () => void {
  let unsubscribe = () => {};
  let active = true;

  void isFcmSupportedInBrowser().then((supported) => {
    if (!supported || !active) return;
    try {
      const messaging = getMessaging(app);
      unsubscribe = onMessage(messaging, (msg) => {
        const title = msg.notification?.title || msg.data?.title || 'Pratibimb Academy';
        const body = msg.notification?.body || msg.data?.body || '';
        const url = msg.data?.url || msg.fcmOptions?.link || '';
        onPayload({ title, body, url });
      });
    } catch (err) {
      console.warn('Foreground FCM listener skipped:', err);
    }
  });

  return () => {
    active = false;
    unsubscribe();
  };
}

export async function fetchFcmTokenCountForAdmin(): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, FCM_TOKENS_COL));
    return snap.data().count;
  } catch {
    return 0;
  }
}

// ---------- WhatsApp Manual Share Helper (₹0 Safe — NO Fake Auto-Send) ----------

export function buildWhatsAppShareUrl(phone: string, text: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  const encoded = encodeURIComponent(text || '');
  if (digits.length >= 10) {
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
