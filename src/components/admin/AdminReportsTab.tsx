import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Download,
  FileSpreadsheet,
  TrendingUp,
} from 'lucide-react';
import {
  computePerformanceReport,
  extractUniqueSubjects,
  type PerformanceFilters,
} from '../../lib/analyticsService';
import { buildExportTable, downloadCsv, downloadExcel } from '../../lib/exportService';
import { formatReadableDate } from '../../lib/firestoreService';
import { formatClock } from '../../lib/sanitize';
import type { PaymentRecord, TestAttempt, TestDocument, TestSeries, UserProfile } from '../../types';

interface AdminReportsTabProps {
  students: UserProfile[];
  series: TestSeries[];
  tests: TestDocument[];
  attempts: TestAttempt[];
  payments: PaymentRecord[];
}

export function AdminReportsTab({
  students,
  series,
  tests,
  attempts,
  payments,
}: AdminReportsTabProps) {
  const [filters, setFilters] = useState<PerformanceFilters>({
    studentId: 'all',
    testId: 'all',
    seriesId: 'all',
    subject: 'all',
    dateFrom: '',
    dateTo: '',
  });
  const [exporting, setExporting] = useState(false);

  const subjects = useMemo(() => extractUniqueSubjects(tests), [tests]);

  const report = useMemo(
    () =>
      computePerformanceReport({
        attempts,
        tests,
        series,
        students,
        filters,
      }),
    [attempts, tests, series, students, filters],
  );

  const handleQuickExport = async (format: 'csv' | 'xlsx') => {
    setExporting(true);
    try {
      const table = buildExportTable({
        kind: filters.studentId && filters.studentId !== 'all' ? 'test_results' : 'student_performance',
        students,
        tests,
        series,
        attempts,
        payments,
        filters,
      });
      if (format === 'csv') {
        downloadCsv(table);
      } else {
        await downloadExcel(table);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Student Performance Report
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Individual progress, subject &amp; topic accuracy, weak areas, and academy analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting || report.submittedCount === 0}
            onClick={() => void handleQuickExport('csv')}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={exporting || report.submittedCount === 0}
            onClick={() => void handleQuickExport('xlsx')}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Student</label>
          <select
            value={filters.studentId}
            onChange={(e) => setFilters((f) => ({ ...f, studentId: e.target.value }))}
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">All Students</option>
            {students.map((st) => (
              <option key={st.uid} value={st.uid}>
                {st.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Test Series</label>
          <select
            value={filters.seriesId}
            onChange={(e) => setFilters((f) => ({ ...f, seriesId: e.target.value }))}
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">All Series</option>
            {series.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Exam / Test</label>
          <select
            value={filters.testId}
            onChange={(e) => setFilters((f) => ({ ...f, testId: e.target.value }))}
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">All Tests</option>
            {tests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.testName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Subject / Topic
          </label>
          <select
            value={filters.subject}
            onChange={(e) => setFilters((f) => ({ ...f, subject: e.target.value }))}
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">All Subjects</option>
            {subjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          />
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Tests Attempted</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {report.submittedCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Total Marks</div>
          <div className="text-2xl font-bold text-blue-900 tabular-nums mt-1">
            {report.totalMarks}
            <span className="text-xs font-medium text-slate-500"> / {report.totalMaxMarks}</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Average %</div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {report.avgPercentage}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Highest Score</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {report.highestScore}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">C / W / U</div>
          <div className="text-lg font-bold tabular-nums mt-1.5">
            <span className="text-emerald-700">{report.correct}</span>
            <span className="text-slate-400"> / </span>
            <span className="text-rose-700">{report.wrong}</span>
            <span className="text-slate-400"> / </span>
            <span className="text-slate-600">{report.unanswered}</span>
          </div>
        </div>
      </div>

      {/* Strong vs Weak Topics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-emerald-800 flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Strong Topics (≥ 70% Accuracy)
          </h2>
          {report.strongTopics.length === 0 ? (
            <p className="text-xs text-slate-500">Not enough high-accuracy topic data yet.</p>
          ) : (
            <div className="space-y-2.5">
              {report.strongTopics.map((t) => (
                <div key={t.topic} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate pr-2">{t.topic}</span>
                    <span className="font-bold text-emerald-700 tabular-nums">{t.accuracy}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-emerald-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${Math.min(100, t.accuracy)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            Weak Topics (&lt; 55% Accuracy)
          </h2>
          {report.weakTopics.length === 0 ? (
            <p className="text-xs text-slate-500">No weak topics detected in this selection.</p>
          ) : (
            <div className="space-y-2.5">
              {report.weakTopics.map((t) => (
                <div key={t.topic} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate pr-2">{t.topic}</span>
                    <span className="font-bold text-rose-700 tabular-nums">{t.accuracy}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-rose-100 overflow-hidden">
                    <div
                      className="h-full bg-rose-600 rounded-full"
                      style={{ width: `${Math.min(100, t.accuracy)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Subject-wise & Topic-wise Performance Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-blue-900" />
          <h2 className="text-base font-bold text-slate-900">
            Subject-wise &amp; Topic-wise Performance
          </h2>
        </div>
        {report.topicStats.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No submitted attempts match the selected filters yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-5 py-3 font-semibold">Subject / Topic</th>
                  <th className="text-right px-4 py-3 font-semibold">Questions</th>
                  <th className="text-right px-4 py-3 font-semibold">Correct</th>
                  <th className="text-right px-4 py-3 font-semibold">Wrong</th>
                  <th className="text-right px-4 py-3 font-semibold">Unanswered</th>
                  <th className="text-right px-5 py-3 font-semibold">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {report.topicStats.map((t) => (
                  <tr key={t.topic}>
                    <td className="px-5 py-3 font-medium text-slate-900">{t.topic}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{t.totalQuestions}</td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-semibold">{t.correct}</td>
                    <td className="px-4 py-3 text-right text-rose-700 font-semibold">{t.wrong}</td>
                    <td className="px-4 py-3 text-right text-slate-500">{t.unanswered}</td>
                    <td className="px-5 py-3 text-right font-bold text-slate-900">{t.accuracy}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Top Performers */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-600" />
          <h2 className="text-base font-bold text-slate-900">Top Performers &amp; Ranking Analysis</h2>
        </div>
        {report.topPerformers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No ranking data yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-5 py-3 font-semibold">Rank</th>
                  <th className="text-left px-4 py-3 font-semibold">Student</th>
                  <th className="text-right px-4 py-3 font-semibold">Tests</th>
                  <th className="text-right px-4 py-3 font-semibold">Total Marks</th>
                  <th className="text-right px-4 py-3 font-semibold">Avg %</th>
                  <th className="text-right px-5 py-3 font-semibold">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {report.topPerformers.slice(0, 20).map((p, i) => (
                  <tr key={p.userId}>
                    <td className="px-5 py-3 font-bold text-slate-900">#{i + 1}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.studentName}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{p.attempts}</td>
                    <td className="px-4 py-3 text-right font-semibold text-blue-900">
                      {p.totalMarks}/{p.totalMaxMarks}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-semibold">
                      {p.avgPercentage}%
                    </td>
                    <td className="px-5 py-3 text-right text-slate-700">{p.accuracy}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Test-wise History */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">Test-wise Progress History</h2>
        </div>
        {report.testHistory.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No completed tests found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-5 py-3 font-semibold">Student</th>
                  <th className="text-left px-4 py-3 font-semibold">Test</th>
                  <th className="text-right px-4 py-3 font-semibold">Score</th>
                  <th className="text-right px-4 py-3 font-semibold">%</th>
                  <th className="text-right px-4 py-3 font-semibold">Time</th>
                  <th className="text-right px-5 py-3 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {report.testHistory.slice(0, 30).map((h) => (
                  <tr key={h.attemptId}>
                    <td className="px-5 py-3 font-medium text-slate-900">{h.studentName}</td>
                    <td className="px-4 py-3 text-slate-700">{h.testName}</td>
                    <td className="px-4 py-3 text-right font-semibold text-blue-900">
                      {h.score}/{h.maxScore}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">{h.percentage}%</td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600">
                      {formatClock(h.timeTakenSec)}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500">
                      {h.dateMs ? formatReadableDate(h.dateMs) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
