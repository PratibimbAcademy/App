import { useMemo } from 'react';
import { AlertCircle, BarChart3, TrendingUp } from 'lucide-react';
import { computePerformanceReport } from '../../lib/analyticsService';
import { formatReadableDate } from '../../lib/firestoreService';
import { formatClock } from '../../lib/sanitize';
import type { TestAttempt, TestDocument, TestSeries } from '../../types';

interface StudentPerformanceViewProps {
  attempts: TestAttempt[];
  tests: TestDocument[];
  series: TestSeries[];
  primaryColor: string;
}

export function StudentPerformanceView({
  attempts,
  tests,
  series,
  primaryColor,
}: StudentPerformanceViewProps) {
  const report = useMemo(
    () => computePerformanceReport({ attempts, tests, series }),
    [attempts, tests, series],
  );

  if (report.submittedCount === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
        Complete at least one test to unlock your detailed subject-wise and topic-wise performance report.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Tests Taken</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {report.submittedCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Total Marks</div>
          <div className="text-2xl font-bold tabular-nums mt-1" style={{ color: primaryColor }}>
            {report.totalMarks}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Avg %</div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {report.avgPercentage}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Highest</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {report.highestScore}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">C / W / U</div>
          <div className="text-base font-bold tabular-nums mt-1.5">
            <span className="text-emerald-700">{report.correct}</span>
            <span className="text-slate-400"> / </span>
            <span className="text-rose-700">{report.wrong}</span>
            <span className="text-slate-400"> / </span>
            <span className="text-slate-600">{report.unanswered}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-emerald-800 flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Strong Topics
          </h3>
          {report.strongTopics.length === 0 ? (
            <p className="text-xs text-slate-500">Attempt more tests to identify strong areas.</p>
          ) : (
            <div className="space-y-2">
              {report.strongTopics.map((t) => (
                <div key={t.topic} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate">{t.topic}</span>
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
          <h3 className="text-sm font-bold text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            Needs Improvement
          </h3>
          {report.weakTopics.length === 0 ? (
            <p className="text-xs text-slate-500">Great work — no weak topics detected.</p>
          ) : (
            <div className="space-y-2">
              {report.weakTopics.map((t) => (
                <div key={t.topic} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate">{t.topic}</span>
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

      {report.topicStats.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
            <BarChart3 className="w-4 h-4" style={{ color: primaryColor }} />
            <h3 className="text-sm font-bold text-slate-900">Subject &amp; Topic Breakdown</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-5 py-2.5 font-semibold">Topic</th>
                  <th className="text-right px-3 py-2.5 font-semibold">C / W / U</th>
                  <th className="text-right px-5 py-2.5 font-semibold">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {report.topicStats.map((t) => (
                  <tr key={t.topic}>
                    <td className="px-5 py-2.5 font-medium text-slate-900">{t.topic}</td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {t.correct} / {t.wrong} / {t.unanswered}
                    </td>
                    <td className="px-5 py-2.5 text-right font-bold text-slate-900">{t.accuracy}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Progress History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left px-5 py-2.5 font-semibold">Test</th>
                <th className="text-right px-3 py-2.5 font-semibold">Score</th>
                <th className="text-right px-3 py-2.5 font-semibold">%</th>
                <th className="text-right px-3 py-2.5 font-semibold">Time</th>
                <th className="text-right px-5 py-2.5 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {report.testHistory.map((h) => (
                <tr key={h.attemptId}>
                  <td className="px-5 py-2.5 font-medium text-slate-900">{h.testName}</td>
                  <td className="px-3 py-2.5 text-right font-semibold" style={{ color: primaryColor }}>
                    {h.score}/{h.maxScore}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{h.percentage}%</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{formatClock(h.timeTakenSec)}</td>
                  <td className="px-5 py-2.5 text-right text-slate-500">
                    {h.dateMs ? formatReadableDate(h.dateMs) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
