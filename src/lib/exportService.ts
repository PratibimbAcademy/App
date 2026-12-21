import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import { computePerformanceReport, type PerformanceFilters } from './analyticsService';
import { formatReadableDate } from './firestoreService';
import type {
  PaymentRecord,
  PaymentStatus,
  TestAttempt,
  TestDocument,
  TestSeries,
  UserProfile,
} from '../types';

export type ExportDatasetKind =
  | 'students'
  | 'test_results'
  | 'student_performance'
  | 'attempts_rankings'
  | 'payments'
  | 'series_reports'
  | 'subject_topic_reports';

export type CellScalar = string | number | boolean | null | undefined;

export interface ExportTable {
  fileBaseName: string;
  sheetName: string;
  headers: string[];
  rows: CellScalar[][];
}

// Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) on string cells
function safeText(raw: CellScalar): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(val: CellScalar): string {
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  const safe = safeText(val);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadCsv(table: ExportTable): void {
  const lines = [
    table.headers.map((h) => escapeCsvCell(h)).join(','),
    ...table.rows.map((r) => r.map((cell) => escapeCsvCell(cell)).join(',')),
  ];
  // UTF-8 BOM ensures Hindi / Devanagari displays properly in Excel on Windows/Mobile
  const csv = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${table.fileBaseName}.csv`);
}

export async function downloadExcel(table: ExportTable): Promise<void> {
  const headerRow: Row = table.headers.map((h) => ({
    value: h,
    type: String,
    fontWeight: 'bold',
    backgroundColor: '#E2E8F0',
  }));

  const dataRows: Row[] = table.rows.map((row) =>
    row.map((cell) => {
      if (typeof cell === 'number' && Number.isFinite(cell)) {
        return { value: cell, type: Number };
      }
      if (typeof cell === 'boolean') {
        return { value: cell, type: Boolean };
      }
      return { value: safeText(cell), type: String };
    }),
  );

  const blob = await writeXlsxFile(
    [headerRow, ...dataRows],
    { sheet: table.sheetName },
    { fontFamily: 'Calibri', fontSize: 11 },
  ).toBlob();

  triggerBlobDownload(blob, `${table.fileBaseName}.xlsx`);
}

export function buildExportTable(params: {
  kind: ExportDatasetKind;
  students: UserProfile[];
  tests: TestDocument[];
  series: TestSeries[];
  attempts: TestAttempt[];
  payments: PaymentRecord[];
  filters: PerformanceFilters & { paymentStatus?: 'all' | PaymentStatus };
}): ExportTable {
  const { kind, students, tests, series, attempts, payments, filters } = params;
  const stamp = new Date().toISOString().slice(0, 10);

  switch (kind) {
    case 'students': {
      const attemptCount = new Map<string, number>();
      const avgPct = new Map<string, { sum: number; count: number }>();
      attempts.forEach((a) => {
        attemptCount.set(a.userId, (attemptCount.get(a.userId) ?? 0) + 1);
        if (a.status === 'submitted' && (a.maxScore ?? 0) > 0) {
          const pct = ((a.score ?? 0) / (a.maxScore ?? 1)) * 100;
          const prev = avgPct.get(a.userId) ?? { sum: 0, count: 0 };
          avgPct.set(a.userId, { sum: prev.sum + pct, count: prev.count + 1 });
        }
      });

      return {
        fileBaseName: `pratibimb_students_${stamp}`,
        sheetName: 'Students',
        headers: [
          'Student UID',
          'Full Name',
          'Phone',
          'Email',
          'Exam Goal',
          'Total Attempts',
          'Average %',
          'Joined Date',
        ],
        rows: students.map((st) => {
          const stat = avgPct.get(st.uid);
          const avg = stat && stat.count > 0 ? Math.round((stat.sum / stat.count) * 10) / 10 : 0;
          return [
            st.uid,
            st.name,
            st.phone || '',
            st.email || '',
            st.examGoal || '',
            attemptCount.get(st.uid) ?? 0,
            avg,
            formatReadableDate(st.createdAt),
          ];
        }),
      };
    }

    case 'test_results': {
      const report = computePerformanceReport({ attempts, tests, series, students, filters });
      return {
        fileBaseName: `pratibimb_test_results_${stamp}`,
        sheetName: 'Test Results',
        headers: [
          'Test Name',
          'Series',
          'Student',
          'Mode',
          'Score',
          'Max Score',
          'Percentage %',
          'Correct',
          'Wrong',
          'Unanswered',
          'Accuracy %',
          'Time Taken (sec)',
          'Date',
        ],
        rows: report.testHistory.map((h) => [
          h.testName,
          h.seriesName,
          h.studentName,
          h.mode,
          h.score,
          h.maxScore,
          h.percentage,
          h.correct,
          h.wrong,
          h.unanswered,
          h.accuracy,
          h.timeTakenSec,
          h.dateMs ? formatReadableDate(h.dateMs) : '—',
        ]),
      };
    }

    case 'student_performance': {
      const report = computePerformanceReport({ attempts, tests, series, students, filters });
      return {
        fileBaseName: `pratibimb_student_performance_${stamp}`,
        sheetName: 'Student Performance',
        headers: [
          'Rank',
          'Student',
          'Tests Submitted',
          'Total Marks',
          'Total Max Marks',
          'Average %',
          'Highest Score',
          'Overall Accuracy %',
        ],
        rows: report.topPerformers.map((p, idx) => [
          idx + 1,
          p.studentName,
          p.attempts,
          p.totalMarks,
          p.totalMaxMarks,
          p.avgPercentage,
          p.bestScore,
          p.accuracy,
        ]),
      };
    }

    case 'attempts_rankings': {
      const report = computePerformanceReport({ attempts, tests, series, students, filters });
      const sorted = [...report.testHistory].sort((a, b) => {
        if (a.testId !== b.testId) return a.testName.localeCompare(b.testName);
        if (b.score !== a.score) return b.score - a.score;
        return a.timeTakenSec - b.timeTakenSec;
      });
      let currentTest = '';
      let rank = 0;
      return {
        fileBaseName: `pratibimb_attempts_rankings_${stamp}`,
        sheetName: 'Attempts & Rankings',
        headers: [
          'Test Rank',
          'Test Name',
          'Series',
          'Mode',
          'Student',
          'Score',
          'Max Score',
          'Percentage %',
          'Correct',
          'Wrong',
          'Unanswered',
          'Accuracy %',
          'Time Taken (sec)',
        ],
        rows: sorted.map((r) => {
          if (r.testId !== currentTest) {
            currentTest = r.testId;
            rank = 1;
          } else {
            rank += 1;
          }
          return [
            rank,
            r.testName,
            r.seriesName,
            r.mode,
            r.studentName,
            r.score,
            r.maxScore,
            r.percentage,
            r.correct,
            r.wrong,
            r.unanswered,
            r.accuracy,
            r.timeTakenSec,
          ];
        }),
      };
    }

    case 'payments': {
      const statusFilter = filters.paymentStatus || 'all';
      const fromMs = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`).getTime() : 0;
      const toMs = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`).getTime() : 0;

      const filteredPay = payments.filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (filters.studentId && filters.studentId !== 'all' && p.userId !== filters.studentId) {
          return false;
        }
        const dateVal = formatReadableDate(p.createdAt);
        if (fromMs || toMs) {
          const raw = p.createdAt as { toMillis?: () => number; seconds?: number } | undefined;
          const ms =
            raw && typeof raw.toMillis === 'function'
              ? raw.toMillis()
              : raw && typeof raw.seconds === 'number'
                ? raw.seconds * 1000
                : 0;
          if (fromMs && (!ms || ms < fromMs)) return false;
          if (toMs && (!ms || ms > toMs)) return false;
        }
        return Boolean(dateVal);
      });

      return {
        fileBaseName: `pratibimb_payments_${stamp}`,
        sheetName: 'Payments',
        headers: [
          'Payment ID',
          'Student Name',
          'Phone',
          'Email',
          'Item Type',
          'Item Title',
          'Amount (INR)',
          'Method',
          'UTR / Transaction ID',
          'Status',
          'Reviewed By',
          'Admin Note',
          'Submitted Date',
        ],
        rows: filteredPay.map((p) => [
          p.id,
          p.studentName,
          p.studentPhone,
          p.studentEmail,
          p.itemType,
          p.itemTitle,
          p.amount,
          p.paymentMethod === 'qr_code' ? 'QR Code' : 'UPI App',
          p.utr,
          p.status,
          p.reviewedBy,
          p.adminNote,
          formatReadableDate(p.createdAt),
        ]),
      };
    }

    case 'series_reports': {
      return {
        fileBaseName: `pratibimb_series_reports_${stamp}`,
        sheetName: 'Series Reports',
        headers: [
          'Series ID',
          'Series Name',
          'Category',
          'Access',
          'Price (INR)',
          'Published Tests',
          'Total Attempts',
          'Average Score %',
          'Highest Score',
        ],
        rows: series
          .filter((s) => !filters.seriesId || filters.seriesId === 'all' || s.id === filters.seriesId)
          .map((s) => {
            const sTests = tests.filter((t) => t.seriesId === s.id);
            const sAttempts = attempts.filter(
              (a) => a.seriesId === s.id && a.status === 'submitted',
            );
            const avgPct =
              sAttempts.length > 0
                ? Math.round(
                    (sAttempts.reduce(
                      (sum, a) => sum + ((a.maxScore ?? 0) > 0 ? ((a.score ?? 0) / (a.maxScore ?? 1)) * 100 : 0),
                      0,
                    ) /
                      sAttempts.length) *
                      10,
                  ) / 10
                : 0;
            const high = sAttempts.reduce((max, a) => Math.max(max, a.score ?? 0), 0);
            return [
              s.id,
              s.name,
              s.category || 'General',
              s.isFree ? 'Free' : 'Paid',
              s.price ?? 0,
              sTests.filter((t) => t.isPublished).length,
              sAttempts.length,
              avgPct,
              high,
            ];
          }),
      };
    }

    case 'subject_topic_reports': {
      const report = computePerformanceReport({ attempts, tests, series, students, filters });
      return {
        fileBaseName: `pratibimb_subject_topic_report_${stamp}`,
        sheetName: 'Subject & Topic Report',
        headers: [
          'Subject / Topic',
          'Total Questions Seen',
          'Correct',
          'Wrong',
          'Unanswered',
          'Accuracy %',
          'Score Rate %',
          'Remark',
        ],
        rows: report.topicStats.map((t) => [
          t.topic,
          t.totalQuestions,
          t.correct,
          t.wrong,
          t.unanswered,
          t.accuracy,
          t.percentage,
          t.accuracy >= 70 ? 'Strong' : t.accuracy < 55 ? 'Needs Focus' : 'Average',
        ]),
      };
    }
  }
}

export function getTestNameLookup(tests: TestDocument[], testId: string): string {
  return tests.find((t) => t.id === testId)?.testName || testId;
}

export function getSeriesNameLookup(series: TestSeries[], seriesId: string): string {
  return series.find((s) => s.id === seriesId)?.name || seriesId;
}
