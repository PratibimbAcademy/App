import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_PAYMENT_SETTINGS } from './constants';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getMillis } from './firestoreService';
import type {
  EntitlementRecord,
  PaymentItemType,
  PaymentMethod,
  PaymentRecord,
  PaymentSettings,
  PaymentStatus,
} from '../types';

export function entitlementDocId(userId: string, itemType: PaymentItemType, itemId: string): string {
  return `${userId}__${itemType}__${itemId}`;
}

export function buildUpiIntentUrl(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const pa = params.upiId.trim();
  const pn = params.payeeName.trim();
  const am = Number(params.amount).toFixed(2);
  const tn = params.note.trim().slice(0, 80);
  if (!pa || !pn || !Number.isFinite(params.amount) || params.amount <= 0) return '';
  const queryParams = new URLSearchParams({
    pa,
    pn,
    am,
    cu: 'INR',
    tn,
  });
  return `upi://pay?${queryParams.toString()}`;
}

export function validateUtr(raw: string): string | null {
  const cleaned = raw.trim();
  if (cleaned.length < 6 || cleaned.length > 40) {
    return 'Enter a valid UTR / Transaction ID (6 to 40 characters).';
  }
  if (!/^[a-zA-Z0-9\-_]+$/.test(cleaned)) {
    return 'UTR / Transaction ID may only contain letters, numbers, hyphens, or underscores.';
  }
  return null;
}

// ---------- Payment Settings (Admin-Managed, Zero Hardcoded UPI) ----------

export async function fetchPaymentSettings(): Promise<PaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'payment_settings', 'upi'));
    if (!snap.exists()) return { ...DEFAULT_PAYMENT_SETTINGS };
    const d = snap.data() as Record<string, unknown>;
    return {
      upiId: typeof d.upiId === 'string' ? d.upiId : '',
      payeeName: typeof d.payeeName === 'string' ? d.payeeName : '',
      qrCodeUrl: typeof d.qrCodeUrl === 'string' ? d.qrCodeUrl : '',
      instructions:
        typeof d.instructions === 'string' && d.instructions.trim()
          ? d.instructions
          : DEFAULT_PAYMENT_SETTINGS.instructions,
      supportPhone: typeof d.supportPhone === 'string' ? d.supportPhone : '',
      isEnabled: d.isEnabled === true,
      updatedAt: d.updatedAt,
    };
  } catch {
    return { ...DEFAULT_PAYMENT_SETTINGS };
  }
}

export async function savePaymentSettings(
  input: Omit<PaymentSettings, 'updatedAt'>,
): Promise<void> {
  const path = 'payment_settings/upi';
  try {
    await setDoc(doc(db, 'payment_settings', 'upi'), {
      upiId: input.upiId.trim().slice(0, 120),
      payeeName: input.payeeName.trim().slice(0, 120),
      qrCodeUrl: input.qrCodeUrl.trim().slice(0, 1200),
      instructions: input.instructions.trim().slice(0, 1000),
      supportPhone: input.supportPhone.trim().slice(0, 40),
      isEnabled: Boolean(input.isEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Payment Records ----------

function mapPaymentDoc(id: string, d: Record<string, unknown>): PaymentRecord {
  const rawType = typeof d.itemType === 'string' ? d.itemType : 'series';
  const itemType: PaymentItemType =
    rawType === 'course' || rawType === 'note' ? rawType : 'series';
  const rawMethod = typeof d.paymentMethod === 'string' ? d.paymentMethod : 'upi_intent';
  const paymentMethod: PaymentMethod = rawMethod === 'qr_code' ? 'qr_code' : 'upi_intent';
  const rawStatus = typeof d.status === 'string' ? d.status : 'pending';
  const status: PaymentStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';

  return {
    id,
    userId: typeof d.userId === 'string' ? d.userId : '',
    studentName: typeof d.studentName === 'string' ? d.studentName : 'Student',
    studentPhone: typeof d.studentPhone === 'string' ? d.studentPhone : '',
    studentEmail: typeof d.studentEmail === 'string' ? d.studentEmail : '',
    itemType,
    itemId: typeof d.itemId === 'string' ? d.itemId : '',
    itemTitle: typeof d.itemTitle === 'string' ? d.itemTitle : '',
    amount: typeof d.amount === 'number' ? d.amount : 0,
    paymentMethod,
    utr: typeof d.utr === 'string' ? d.utr : '',
    screenshotUrl: typeof d.screenshotUrl === 'string' ? d.screenshotUrl : '',
    status,
    adminNote: typeof d.adminNote === 'string' ? d.adminNote : '',
    reviewedBy: typeof d.reviewedBy === 'string' ? d.reviewedBy : '',
    reviewedAt: d.reviewedAt,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export async function submitPaymentRequest(input: {
  userId: string;
  studentName: string;
  studentPhone: string;
  studentEmail: string;
  itemType: PaymentItemType;
  itemId: string;
  itemTitle: string;
  amount: number;
  paymentMethod: PaymentMethod;
  utr: string;
  screenshotUrl: string;
}): Promise<string> {
  const utrError = validateUtr(input.utr);
  if (utrError) throw new Error(utrError);
  if (!input.screenshotUrl.trim()) {
    throw new Error('Please upload your payment screenshot before submitting.');
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Invalid payment amount.');
  }

  // Prevent duplicate purchase requests when access is already approved or pending
  try {
    const entSnap = await getDocs(
      query(collection(db, 'entitlements'), where('userId', '==', input.userId), limit(200)),
    );
    const alreadyUnlocked = entSnap.docs.some((d) => {
      const data = d.data() as Record<string, unknown>;
      return data.itemType === input.itemType && data.itemId === input.itemId;
    });
    if (alreadyUnlocked) {
      throw new Error('यह item पहले से आपकी My Library में अनलॉक है।');
    }

    const dupSnap = await getDocs(
      query(collection(db, 'payments'), where('userId', '==', input.userId), limit(100)),
    );
    const hasPending = dupSnap.docs.some((d) => {
      const data = d.data() as Record<string, unknown>;
      return (
        data.itemType === input.itemType &&
        data.itemId === input.itemId &&
        data.status === 'pending'
      );
    });
    if (hasPending) {
      throw new Error('इस item के लिए आपका payment पहले से Pending Verification में है। कृपया admin approval की प्रतीक्षा करें।');
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('My Library') || err.message.includes('Pending Verification'))
    ) {
      throw err;
    }
  }

  const paymentId = `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `payments/${paymentId}`;
  try {
    await setDoc(doc(db, 'payments', paymentId), {
      userId: input.userId,
      studentName: input.studentName.trim().slice(0, 100) || 'Student',
      studentPhone: input.studentPhone.trim().slice(0, 32),
      studentEmail: input.studentEmail.trim().slice(0, 180),
      itemType: input.itemType,
      itemId: input.itemId,
      itemTitle: input.itemTitle.trim().slice(0, 180),
      amount: Number(input.amount),
      paymentMethod: input.paymentMethod,
      utr: input.utr.trim().toUpperCase().slice(0, 40),
      screenshotUrl: input.screenshotUrl.trim().slice(0, 1200),
      status: 'pending',
      adminNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return paymentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyPayments(userId: string): Promise<PaymentRecord[]> {
  try {
    const q = query(collection(db, 'payments'), where('userId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPaymentDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export function subscribeMyPayments(
  userId: string,
  onData: (rows: PaymentRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'payments'), where('userId', '==', userId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => mapPaymentDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
      onData(rows);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function fetchAllPaymentsForAdmin(): Promise<PaymentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(400)));
    return snap.docs
      .map((d) => mapPaymentDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function approvePaymentAtomic(params: {
  payment: PaymentRecord;
  reviewerEmail: string;
  adminNote: string;
}): Promise<void> {
  const { payment, reviewerEmail, adminNote } = params;
  if (payment.status !== 'pending') {
    throw new Error('This payment has already been reviewed.');
  }

  const entId = entitlementDocId(payment.userId, payment.itemType, payment.itemId);
  const entRef = doc(db, 'entitlements', entId);
  const existingEnt = await getDoc(entRef);
  if (existingEnt.exists()) {
    throw new Error('This student already has approved access to this item (duplicate approval prevented).');
  }

  const payRef = doc(db, 'payments', payment.id);
  try {
    const batch = writeBatch(db);
    batch.update(payRef, {
      status: 'approved',
      adminNote: adminNote.trim().slice(0, 500),
      reviewedBy: reviewerEmail.trim().slice(0, 180) || 'Admin',
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(entRef, {
      userId: payment.userId,
      itemType: payment.itemType,
      itemId: payment.itemId,
      itemTitle: payment.itemTitle.slice(0, 180),
      paymentId: payment.id,
      amount: payment.amount,
      grantedBy: reviewerEmail.trim().slice(0, 180) || 'Admin',
      grantedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${payment.id}`);
  }
}

export async function rejectPayment(params: {
  payment: PaymentRecord;
  reviewerEmail: string;
  adminNote: string;
}): Promise<void> {
  const { payment, reviewerEmail, adminNote } = params;
  if (payment.status !== 'pending') {
    throw new Error('This payment has already been reviewed.');
  }
  const path = `payments/${payment.id}`;
  try {
    await updateDoc(doc(db, 'payments', payment.id), {
      status: 'rejected',
      adminNote: adminNote.trim().slice(0, 500) || 'Payment could not be verified.',
      reviewedBy: reviewerEmail.trim().slice(0, 180) || 'Admin',
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Entitlements ----------

function mapEntitlementDoc(id: string, d: Record<string, unknown>): EntitlementRecord {
  const rawType = typeof d.itemType === 'string' ? d.itemType : 'series';
  const itemType: PaymentItemType =
    rawType === 'course' || rawType === 'note' ? rawType : 'series';
  return {
    id,
    userId: typeof d.userId === 'string' ? d.userId : '',
    itemType,
    itemId: typeof d.itemId === 'string' ? d.itemId : '',
    itemTitle: typeof d.itemTitle === 'string' ? d.itemTitle : '',
    paymentId: typeof d.paymentId === 'string' ? d.paymentId : '',
    amount: typeof d.amount === 'number' ? d.amount : 0,
    grantedBy: typeof d.grantedBy === 'string' ? d.grantedBy : '',
    grantedAt: d.grantedAt,
  };
}

export async function fetchMyEntitlements(userId: string): Promise<EntitlementRecord[]> {
  try {
    const q = query(collection(db, 'entitlements'), where('userId', '==', userId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapEntitlementDoc(d.id, d.data() as Record<string, unknown>));
  } catch {
    return [];
  }
}

export function subscribeMyEntitlements(
  userId: string,
  onData: (rows: EntitlementRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'entitlements'), where('userId', '==', userId), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => mapEntitlementDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => getMillis(b.grantedAt) - getMillis(a.grantedAt));
      onData(rows);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function fetchAllEntitlementsForAdmin(): Promise<EntitlementRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'entitlements'), limit(500)));
    return snap.docs.map((d) => mapEntitlementDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'entitlements');
  }
}

// ---------- Protected Paid Note URLs (material_secrets) ----------

export async function saveMaterialSecret(
  materialId: string,
  input: { url: string; storagePath?: string; fileName?: string; fileSize?: number },
): Promise<void> {
  const path = `material_secrets/${materialId}`;
  try {
    await setDoc(doc(db, 'material_secrets', materialId), {
      url: input.url.trim().slice(0, 1200),
      storagePath: (input.storagePath ?? '').trim().slice(0, 400),
      fileName: (input.fileName ?? '').trim().slice(0, 200),
      fileSize: Math.max(0, Number(input.fileSize) || 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMaterialSecret(materialId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'material_secrets', materialId));
  } catch {
    // Ignore if secret doc does not exist
  }
}

export async function fetchMaterialSecretUrl(materialId: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'material_secrets', materialId));
    if (!snap.exists()) return null;
    const url = (snap.data() as Record<string, unknown>).url;
    return typeof url === 'string' && url.trim() ? url.trim() : null;
  } catch {
    return null;
  }
}
