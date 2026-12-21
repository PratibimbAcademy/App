import { getMillis } from './firestoreService';
import type { TestAttempt, TestDocument, TestSeries, UserProfile } from '../types';

export interface PerformanceFilters {
  studentId?: string;
  testId?: string;
  seriesId?: string;
  subject?: string;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
}

export interface TopicStat {
  topic: string;
  totalQuestions: number;
  correct: number;
  wrong: number;
  unanswered: number;
  accuracy: number;
  percentage: number;
}

export interface StudentPerformanceSummary {
  totalAttempts: number;
  submittedCount: number;
  totalMarks: number;
  totalMaxMarks: number;
  avgPercentage: number;
  highestScore: number;
  highestPercent: number;
  correct: number;
  wrong: number;
  unanswered: number;
  overallAccuracy: number;
  topicStats: TopicStat[];
  strongTopics: TopicStat[];
  weakTopics: TopicStat[];
  testHistory: Array<{
    attemptId: string;
    studentName: string;
    userId: string;
    testId: string;
    testName: string;
    seriesId: string;
    seriesName: string;
    mode: string;
    score: number;
    maxScore: number;
    percentage: number;
    correct: number;
    wrong: number;
    unanswered: number;
    accuracy: number;
    timeTakenSec: number;
    dateMs: number;
  }>;
  topPerformers: Array<{
    userId: string;
    studentName: string;
    attempts: number;
    totalMarks: number;
    totalMaxMarks: number;
    avgPercentage: number;
    bestScore: number;
    accuracy: number;
  }>;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function extractUniqueSubjects(tests: TestDocument[]): string[] {
  const set = new Set<string>();
  tests.forEach((t) => {
    t.questions.forEach((q) => {
      const label = (q.module || '').trim();
      if (label) set.add(label);
    });
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function filterSubmittedAttempts(
  attempts: TestAttempt[],
  filters: PerformanceFilters,
): TestAttempt[] {
  const fromMs = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`).getTime() : 0;
  const toMs = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`).getTime() : 0;

  return attempts.filter((a) => {
    if (a.status !== 'submitted') return false;
    if (filters.studentId && filters.studentId !== 'all' && a.userId !== filters.studentId) {
      return false;
    }
    if (filters.testId && filters.testId !== 'all' && a.testId !== filters.testId) {
      return false;
    }
    if (filters.seriesId && filters.seriesId !== 'all' && a.seriesId !== filters.seriesId) {
      return false;
    }
    const ms = getMillis(a.submittedAt || a.updatedAt);
    if (fromMs && (!ms || ms < fromMs)) return false;
    if (toMs && (!ms || ms > toMs)) return false;
    return true;
  });
}

export function computePerformanceReport(params: {
  attempts: TestAttempt[];
  tests: TestDocument[];
  series: TestSeries[];
  students?: UserProfile[];
  filters?: PerformanceFilters;
}): StudentPerformanceSummary {
  const { attempts, tests, series, filters = {} } = params;
  const testMap = new Map(tests.map((t) => [t.id, t]));
  const seriesMap = new Map(series.map((s) => [s.id, s]));

  const filtered = filterSubmittedAttempts(attempts, filters);
  const subjectFilter =
    filters.subject && filters.subject !== 'all' ? filters.subject.trim().toLowerCase() : '';

  const topicMap = new Map<
    string,
    { totalQuestions: number; correct: number; wrong: number; unanswered: number }
  >();
  const performerMap = new Map<
    string,
    {
      studentName: string;
      attempts: number;
      totalMarks: number;
      totalMaxMarks: number;
      bestScore: number;
      correct: number;
      wrong: number;
    }
  >();

  let totalMarks = 0;
  let totalMaxMarks = 0;
  let highestScore = 0;
  let highestPercent = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalUnanswered = 0;
  let percentSum = 0;

  const testHistory: StudentPerformanceSummary['testHistory'] = [];

  filtered.forEach((att) => {
    const test = testMap.get(att.testId);
    const hasMatchingSubject =
      !subjectFilter ||
      Boolean(
        test?.questions.some((q) => (q.module || 'General').trim().toLowerCase() === subjectFilter),
      );
    if (!hasMatchingSubject) return;

    const score = att.score ?? 0;
    const maxScore = att.maxScore ?? 0;
    const pct = maxScore > 0 ? round1((score / maxScore) * 100) : 0;
    const c = att.correct ?? 0;
    const w = att.wrong ?? 0;
    const u = att.unanswered ?? 0;

    totalMarks += score;
    totalMaxMarks += maxScore;
    percentSum += pct;
    totalCorrect += c;
    totalWrong += w;
    totalUnanswered += u;

    if (score > highestScore || testHistory.length === 0) highestScore = score;
    if (pct > highestPercent || testHistory.length === 0) highestPercent = pct;

    testHistory.push({
      attemptId: att.id,
      studentName: att.studentName,
      userId: att.userId,
      testId: att.testId,
      testName: att.testName,
      seriesId: att.seriesId,
      seriesName: seriesMap.get(att.seriesId)?.name || att.seriesId,
      mode: att.attemptMode,
      score,
      maxScore,
      percentage: pct,
      correct: c,
      wrong: w,
      unanswered: u,
      accuracy: att.accuracy ?? 0,
      timeTakenSec: att.timeTakenSec ?? 0,
      dateMs: getMillis(att.submittedAt || att.updatedAt),
    });

    const pEntry = performerMap.get(att.userId) ?? {
      studentName: att.studentName,
      attempts: 0,
      totalMarks: 0,
      totalMaxMarks: 0,
      bestScore: score,
      correct: 0,
      wrong: 0,
    };
    pEntry.attempts += 1;
    pEntry.totalMarks += score;
    pEntry.totalMaxMarks += maxScore;
    pEntry.bestScore = Math.max(pEntry.bestScore, score);
    pEntry.correct += c;
    pEntry.wrong += w;
    performerMap.set(att.userId, pEntry);

    if (test && test.questions.length > 0) {
      test.questions.forEach((q, idx) => {
        const topic = (q.module || 'General').trim() || 'General';
        if (subjectFilter && topic.toLowerCase() !== subjectFilter) return;

        const bucket = topicMap.get(topic) ?? {
          totalQuestions: 0,
          correct: 0,
          wrong: 0,
          unanswered: 0,
        };
        bucket.totalQuestions += 1;
        const picked = att.answers?.[String(idx)];
        if (picked === undefined || picked === null) {
          bucket.unanswered += 1;
        } else if (picked === q.answer) {
          bucket.correct += 1;
        } else {
          bucket.wrong += 1;
        }
        topicMap.set(topic, bucket);
      });
    }
  });

  const submittedCount = testHistory.length;
  const totalAnswered = totalCorrect + totalWrong;
  const overallAccuracy = totalAnswered > 0 ? round1((totalCorrect / totalAnswered) * 100) : 0;
  const avgPercentage = submittedCount > 0 ? round1(percentSum / submittedCount) : 0;

  const topicStats: TopicStat[] = Array.from(topicMap.entries())
    .map(([topic, s]) => {
      const answered = s.correct + s.wrong;
      const accuracy = answered > 0 ? round1((s.correct / answered) * 100) : 0;
      const percentage = s.totalQuestions > 0 ? round1((s.correct / s.totalQuestions) * 100) : 0;
      return {
        topic,
        totalQuestions: s.totalQuestions,
        correct: s.correct,
        wrong: s.wrong,
        unanswered: s.unanswered,
        accuracy,
        percentage,
      };
    })
    .sort((a, b) => b.accuracy - a.accuracy || b.totalQuestions - a.totalQuestions);

  const strongTopics = topicStats.filter((t) => t.accuracy >= 70).slice(0, 5);
  const weakTopics = [...topicStats]
    .filter((t) => t.accuracy < 55)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 5);

  const topPerformers = Array.from(performerMap.entries())
    .map(([userId, p]) => {
      const answered = p.correct + p.wrong;
      return {
        userId,
        studentName: p.studentName,
        attempts: p.attempts,
        totalMarks: round2(p.totalMarks),
        totalMaxMarks: round2(p.totalMaxMarks),
        avgPercentage: p.totalMaxMarks > 0 ? round1((p.totalMarks / p.totalMaxMarks) * 100) : 0,
        bestScore: round2(p.bestScore),
        accuracy: answered > 0 ? round1((p.correct / answered) * 100) : 0,
      };
    })
    .sort((a, b) => b.avgPercentage - a.avgPercentage || b.totalMarks - a.totalMarks);

  testHistory.sort((a, b) => b.dateMs - a.dateMs);

  return {
    totalAttempts: filtered.length,
    submittedCount,
    totalMarks: round2(totalMarks),
    totalMaxMarks: round2(totalMaxMarks),
    avgPercentage,
    highestScore: round2(highestScore),
    highestPercent,
    correct: totalCorrect,
    wrong: totalWrong,
    unanswered: totalUnanswered,
    overallAccuracy,
    topicStats,
    strongTopics,
    weakTopics,
    testHistory,
    topPerformers,
  };
}
