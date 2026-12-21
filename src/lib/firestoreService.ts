import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizeExistingQuestions } from './questionParser';
import { slugifyDocId } from './sanitize';
import type {
  AttemptMode,
  QuestionItem,
  RankingEntry,
  TestAttempt,
  TestDocument,
  TestSeries,
  TestType,
  UserProfile,
} from '../types';

function mapSeriesDoc(id: string, data: Record<string, unknown>): TestSeries {
  return {
    id,
    name: typeof data.name === 'string' && data.name.trim() ? data.name : typeof data.title === 'string' ? data.title : id,
    description: typeof data.description === 'string' ? data.description : '',
    thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : '',
    isFree: typeof data.isFree === 'boolean' ? data.isFree : true,
    price: typeof data.price === 'number' ? data.price : 0,
    category: typeof data.category === 'string' ? data.category : 'General',
    order: typeof data.order === 'number' ? data.order : 0,
    isPublished: typeof data.isPublished === 'boolean' ? data.isPublished : true,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function mapTestDoc(id: string, data: Record<string, unknown>): TestDocument {
  const validTypes: TestType[] = ['live', 'upcoming', 'completed', 'practice'];
  const rawType = typeof data.testType === 'string' ? data.testType : 'practice';
  const testType: TestType = validTypes.includes(rawType as TestType) ? (rawType as TestType) : 'practice';

  return {
    id,
    testName: typeof data.testName === 'string' && data.testName.trim() ? data.testName : id,
    seriesId: typeof data.seriesId === 'string' ? data.seriesId : '',
    duration: typeof data.duration === 'number' && data.duration > 0 ? data.duration : 60,
    isPublished: data.isPublished === true,
    questions: normalizeExistingQuestions(data.questions),
    description: typeof data.description === 'string' ? data.description : '',
    isFree: typeof data.isFree === 'boolean' ? data.isFree : false,
    testType,
    marksPerQuestion: typeof data.marksPerQuestion === 'number' ? data.marksPerQuestion : 1,
    negativeMarks: typeof data.negativeMarks === 'number' ? data.negativeMarks : 0,
    liveStartsAt: typeof data.liveStartsAt === 'string' ? data.liveStartsAt : '',
    liveEndsAt: typeof data.liveEndsAt === 'string' ? data.liveEndsAt : '',
    order: typeof data.order === 'number' ? data.order : 0,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function fetchTestSeries(includeUnpublished = false): Promise<TestSeries[]> {
  try {
    const colRef = collection(db, 'test_series');
    const q = includeUnpublished
      ? query(colRef, limit(100))
      : query(colRef, where('isFree', 'in', [true, false]), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapSeriesDoc(d.id, d.data() as Record<string, unknown>));
    const filtered = includeUnpublished ? items : items.filter((s) => s.isPublished !== false);
    return filtered.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'test_series');
  }
}

export async function saveTestSeries(
  input: {
    id?: string;
    name: string;
    description: string;
    thumbnail: string;
    isFree: boolean;
    price: number;
    category: string;
    order: number;
    isPublished: boolean;
  },
  isNew: boolean,
): Promise<string> {
  const docId = input.id?.trim() ? slugifyDocId(input.id, 'series') : slugifyDocId(input.name, 'series');
  const path = `test_series/${docId}`;
  try {
    const ref = doc(db, 'test_series', docId);
    const payload = {
      name: input.name.trim().slice(0, 140),
      description: input.description.trim().slice(0, 1200),
      thumbnail: input.thumbnail.trim().slice(0, 1200),
      isFree: Boolean(input.isFree),
      price: input.isFree ? 0 : Math.max(0, Number(input.price) || 0),
      category: input.category.trim().slice(0, 60) || 'General',
      order: Number.isFinite(input.order) ? input.order : 0,
      isPublished: Boolean(input.isPublished),
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    };
    if (isNew) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTestSeries(seriesId: string): Promise<void> {
  const path = `test_series/${seriesId}`;
  try {
    await deleteDoc(doc(db, 'test_series', seriesId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchTests(options: { includeUnpublished?: boolean; seriesId?: string } = {}): Promise<TestDocument[]> {
  try {
    const colRef = collection(db, 'tests');
    const constraints = [];
    if (!options.includeUnpublished) {
      constraints.push(where('isPublished', '==', true));
    }
    if (options.seriesId) {
      constraints.push(where('seriesId', '==', options.seriesId));
    }
    constraints.push(limit(200));
    const snap = await getDocs(query(colRef, ...constraints));
    const items = snap.docs.map((d) => mapTestDoc(d.id, d.data() as Record<string, unknown>));
    return items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.testName.localeCompare(b.testName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tests');
  }
}

export async function fetchTestById(testId: string): Promise<TestDocument | null> {
  const path = `tests/${testId}`;
  try {
    const snap = await getDoc(doc(db, 'tests', testId));
    if (!snap.exists()) return null;
    return mapTestDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveTestDocument(
  input: {
    id?: string;
    testName: string;
    seriesId: string;
    duration: number;
    isPublished: boolean;
    questions: QuestionItem[];
    description?: string;
    isFree?: boolean;
    testType?: TestType;
    marksPerQuestion?: number;
    negativeMarks?: number;
    liveStartsAt?: string;
    liveEndsAt?: string;
    order?: number;
  },
  isNew: boolean,
): Promise<string> {
  const docId = input.id?.trim() ? slugifyDocId(input.id, 'test') : slugifyDocId(input.testName, 'test');
  const path = `tests/${docId}`;
  try {
    const ref = doc(db, 'tests', docId);
    const payload = {
      testName: input.testName.trim().slice(0, 180),
      seriesId: input.seriesId.trim(),
      duration: Math.max(1, Math.min(480, Math.round(Number(input.duration) || 60))),
      isPublished: Boolean(input.isPublished),
      questions: input.questions,
      description: (input.description ?? '').trim().slice(0, 1000),
      isFree: Boolean(input.isFree),
      testType: input.testType ?? 'practice',
      marksPerQuestion: Math.max(0, Number(input.marksPerQuestion ?? 1)),
      negativeMarks: Math.max(0, Number(input.negativeMarks ?? 0)),
      liveStartsAt: (input.liveStartsAt ?? '').trim().slice(0, 60),
      liveEndsAt: (input.liveEndsAt ?? '').trim().slice(0, 60),
      order: Number.isFinite(input.order) ? Number(input.order) : 0,
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    };
    if (isNew) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function toggleTestPublish(testId: string, isPublished: boolean): Promise<void> {
  const path = `tests/${testId}`;
  try {
    await updateDoc(doc(db, 'tests', testId), {
      isPublished,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderTestsBatch(orderedUpdates: Array<{ id: string; order: number }>): Promise<void> {
  try {
    const batch = writeBatch(db);
    orderedUpdates.forEach((item) => {
      batch.update(doc(db, 'tests', item.id), {
        order: item.order,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'tests');
  }
}

export async function deleteTestDocument(testId: string): Promise<void> {
  const path = `tests/${testId}`;
  try {
    await deleteDoc(doc(db, 'tests', testId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      uid: String(data.uid ?? uid),
      name: typeof data.name === 'string' ? data.name : 'Student',
      phone: typeof data.phone === 'string' ? data.phone : '',
      email: typeof data.email === 'string' ? data.email : '',
      examGoal: typeof data.examGoal === 'string' ? data.examGoal : '',
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(
  uid: string,
  input: { name: string; phone?: string; email?: string; examGoal?: string },
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    if (isNew) {
      await setDoc(ref, {
        uid,
        name: input.name.trim().slice(0, 100) || 'Student',
        phone: (input.phone ?? '').trim().slice(0, 32),
        email: (input.email ?? '').trim().slice(0, 180),
        examGoal: (input.examGoal ?? '').trim().slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const updates: Record<string, unknown> = {
        name: input.name.trim().slice(0, 100) || 'Student',
        examGoal: (input.examGoal ?? '').trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      };
      if (input.phone !== undefined) {
        updates.phone = input.phone.trim().slice(0, 32);
      }
      await updateDoc(ref, updates);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function checkIsAdminMarker(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchAllStudents(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(300)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: String(data.uid ?? d.id),
        name: typeof data.name === 'string' ? data.name : 'Student',
        phone: typeof data.phone === 'string' ? data.phone : '',
        email: typeof data.email === 'string' ? data.email : '',
        examGoal: typeof data.examGoal === 'string' ? data.examGoal : '',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function createOrResumeAttempt(params: {
  userId: string;
  studentName: string;
  test: TestDocument;
  attemptMode: AttemptMode;
}): Promise<TestAttempt> {
  const { userId, studentName, test, attemptMode } = params;
  try {
    const existingQ = query(
      collection(db, 'attempts'),
      where('userId', '==', userId),
      where('testId', '==', test.id),
      where('status', '==', 'in_progress'),
      limit(1),
    );
    const existingSnap = await getDocs(existingQ);
    if (!existingSnap.empty) {
      const d = existingSnap.docs[0];
      return { id: d.id, ...(d.data() as Omit<TestAttempt, 'id'>) };
    }

    const attemptId = `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const newAttempt: Omit<TestAttempt, 'id'> = {
      userId,
      studentName: studentName.trim().slice(0, 100) || 'Student',
      testId: test.id,
      seriesId: test.seriesId,
      testName: test.testName.slice(0, 180),
      status: 'in_progress',
      attemptMode,
      answers: {},
      markedForReview: [],
      timeRemainingSec: Math.max(60, Math.round(test.duration * 60)),
      totalQuestions: test.questions.length,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'attempts', attemptId), newAttempt);
    return { id: attemptId, ...newAttempt };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'attempts');
  }
}

export async function autoSaveAttemptProgress(
  attemptId: string,
  answers: Record<string, number>,
  markedForReview: number[],
  timeRemainingSec: number,
): Promise<void> {
  const path = `attempts/${attemptId}`;
  try {
    await updateDoc(doc(db, 'attempts', attemptId), {
      answers,
      markedForReview,
      timeRemainingSec: Math.max(0, Math.round(timeRemainingSec)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function gradeTestAttempt(
  test: TestDocument,
  answers: Record<string, number>,
  timeRemainingSec: number,
) {
  const marksPerQuestion = test.marksPerQuestion ?? 1;
  const negativeMarks = test.negativeMarks ?? 0;
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;

  test.questions.forEach((q, idx) => {
    const picked = answers[String(idx)];
    if (picked === undefined || picked === null) {
      unanswered += 1;
    } else if (picked === q.answer) {
      correct += 1;
    } else {
      wrong += 1;
    }
  });

  const rawScore = correct * marksPerQuestion - wrong * negativeMarks;
  const score = Math.round(rawScore * 100) / 100;
  const maxScore = Math.round(test.questions.length * marksPerQuestion * 100) / 100;
  const attempted = correct + wrong;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 1000) / 10 : 0;
  const totalDurationSec = Math.max(60, Math.round(test.duration * 60));
  const timeTakenSec = Math.max(1, Math.min(totalDurationSec, totalDurationSec - Math.max(0, Math.round(timeRemainingSec))));

  return { score, maxScore, correct, wrong, unanswered, accuracy, timeTakenSec };
}

export async function submitAttemptWithRanking(params: {
  attempt: TestAttempt;
  test: TestDocument;
  answers: Record<string, number>;
  markedForReview: number[];
  timeRemainingSec: number;
}): Promise<TestAttempt> {
  const { attempt, test, answers, markedForReview, timeRemainingSec } = params;
  const graded = gradeTestAttempt(test, answers, timeRemainingSec);

  const attemptRef = doc(db, 'attempts', attempt.id);
  const rankingRef = doc(db, 'rankings', attempt.id);

  try {
    const batch = writeBatch(db);
    batch.update(attemptRef, {
      answers,
      markedForReview,
      timeRemainingSec: Math.max(0, Math.round(timeRemainingSec)),
      status: 'submitted',
      score: graded.score,
      maxScore: graded.maxScore,
      correct: graded.correct,
      wrong: graded.wrong,
      unanswered: graded.unanswered,
      accuracy: graded.accuracy,
      timeTakenSec: graded.timeTakenSec,
      updatedAt: serverTimestamp(),
      submittedAt: serverTimestamp(),
    });

    batch.set(rankingRef, {
      attemptId: attempt.id,
      userId: attempt.userId,
      testId: attempt.testId,
      seriesId: attempt.seriesId,
      studentName: attempt.studentName.trim().slice(0, 100) || 'Student',
      attemptMode: attempt.attemptMode,
      score: graded.score,
      maxScore: graded.maxScore,
      correct: graded.correct,
      wrong: graded.wrong,
      unanswered: graded.unanswered,
      accuracy: graded.accuracy,
      timeTakenSec: graded.timeTakenSec,
      submittedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      ...attempt,
      answers,
      markedForReview,
      timeRemainingSec: Math.max(0, Math.round(timeRemainingSec)),
      status: 'submitted',
      ...graded,
      submittedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attempts/${attempt.id}`);
  }
}

export async function fetchUserAttempts(userId: string): Promise<TestAttempt[]> {
  try {
    const q = query(collection(db, 'attempts'), where('userId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TestAttempt, 'id'>) }))
      .sort((a, b) => getMillis(b.updatedAt) - getMillis(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attempts');
  }
}

export async function fetchAllAttemptsForAdmin(): Promise<TestAttempt[]> {
  try {
    const q = query(collection(db, 'attempts'), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TestAttempt, 'id'>) }))
      .sort((a, b) => getMillis(b.updatedAt) - getMillis(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'attempts');
  }
}

export async function fetchRankingsForTest(testId: string, mode: AttemptMode): Promise<RankingEntry[]> {
  try {
    const q = query(
      collection(db, 'rankings'),
      where('testId', '==', testId),
      where('attemptMode', '==', mode),
      limit(200),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RankingEntry, 'id'>) }));
    return rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.timeTakenSec !== b.timeTakenSec) return a.timeTakenSec - b.timeTakenSec;
      return b.accuracy - a.accuracy;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'rankings');
  }
}

export function getMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function formatReadableDate(ts: unknown): string {
  const ms = getMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
