import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { extractUniqueSubjects, type PerformanceFilters } from '../../lib/analyticsService';
import {
  buildExportTable,
  downloadCsv,
  downloadExcel,
  type ExportDatasetKind,
} from '../../lib/exportService';
import type {
  PaymentRecord,
  PaymentStatus,
  TestAttempt,
  TestDocument,
  TestSeries,
  UserProfile,
} from '../../types';

interface AdminExportsTabProps {
  students: UserProfile[];
  series: TestSeries[];
  tests: TestDocument[];
  attempts: TestAttempt[];
  payments: PaymentRecord[];
}

const EXPORT_OPTIONS: Array<{
  kind: ExportDatasetKind;
  title: string;
  desc: string;
}> = [
  {
    kind: 'students',
    title: 'Complete Student List',
    desc: 'Profiles, contact details, exam goal, total attempts, and average %.',
  },
  {
    kind: 'test_results',
    title: 'Test-wise Results',
    desc: 'Every submitted attempt with score, %, correct, wrong, unanswered, and time.',
  },
  {
    kind: 'student_performance',
    title: 'Individual Student Performance',
    desc: 'Aggregated marks, highest score, accuracy, and overall rank per student.',
  },
  {
    kind: 'attempts_rankings',
    title: 'Attempts & Rankings',
    desc: 'Per-test rankings across live and later modes with full score breakdowns.',
  },
  {
    kind: 'payments',
    title: 'Payment Records & Status',
    desc: 'UPI/QR submissions, UTR IDs, amounts, approval status, and reviewer notes.',
  },
  {
    kind: 'series_reports',
    title: 'Test Series-wise Reports',
    desc: 'Series pricing, published test count, attempt count, and average/highest score.',
  },
  {
    kind: 'subject_topic_reports',
    title: 'Subject & Topic-wise Reports',
    desc: 'Accuracy and strong/weak remarks aggregated from question modules.',
  },
];

export function AdminExportsTab({
  students,
  series,
  tests,
  attempts,
  payments,
}: AdminExportsTabProps) {
  const [selectedKind, setSelectedKind] = useState<ExportDatasetKind>('students');
  const [filters, setFilters] = useState<PerformanceFilters & { paymentStatus: 'all' | PaymentStatus }>({
    studentId: 'all',
    testId: 'all',
    seriesId: 'all',
    subject: 'all',
    dateFrom: '',
    dateTo: '',
    paymentStatus: 'all',
  });
  const [busy, setBusy] = useState<'csv' | 'xlsx' | null>(null);
  const [notice, setNotice] = useState('');

  const subjects = useMemo(() => extractUniqueSubjects(tests), [tests]);

  const previewTable = useMemo(
    () =>
      buildExportTable({
        kind: selectedKind,
        students,
        tests,
        series,
        attempts,
        payments,
        filters,
      }),
    [selectedKind, students, tests, series, attempts, payments, filters],
  );

  const handleDownload = async (format: 'csv' | 'xlsx') => {
    setBusy(format);
    setNotice('');
    try {
      if (format === 'csv') {
        downloadCsv(previewTable);
      } else {
        await downloadExcel(previewTable);
      }
      setNotice(
        `Downloaded ${previewTable.fileBaseName}.${format} (${previewTable.rows.length} rows).`,
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">CSV &amp; Excel Export Center</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Filter records and download clean, mobile-friendly CSV or Excel (.xlsx) reports.
        </p>
      </div>

      {/* Report picker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {EXPORT_OPTIONS.map((opt) => {
          const active = selectedKind === opt.kind;
          return (
            <button
              key={opt.kind}
              type="button"
              onClick={() => setSelectedKind(opt.kind)}
              className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
                active
                  ? 'border-blue-900 bg-indigo-50/60'
                  : 'border-slate-200 bg-white hover:border-slate-400'
              }`}
            >
              <div className="text-sm font-bold text-slate-900">{opt.title}</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{opt.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Filters before export */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="text-sm font-bold text-slate-900">Filter Before Exporting</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Student</label>
            <select
              value={filters.studentId}
              onChange={(e) => setFilters((f) => ({ ...f, studentId: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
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
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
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
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Test / Exam</label>
            <select
              value={filters.testId}
              onChange={(e) => setFilters((f) => ({ ...f, testId: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
            >
              <option value="all">All Tests</option>
              {tests.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.testName}
                </option>
              ))}
            </select>
          </div>

          {selectedKind === 'payments' ? (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Payment Status
              </label>
              <select
                value={filters.paymentStatus}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    paymentStatus: e.target.value as 'all' | PaymentStatus,
                  }))
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Subject / Topic
              </label>
              <select
                value={filters.subject}
                onChange={(e) => setFilters((f) => ({ ...f, subject: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="all">All Subjects</option>
                {subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-slate-600 tabular-nums">
            Ready to export <span className="font-bold text-slate-900">{previewTable.rows.length}</span>{' '}
            row(s) · <span className="font-semibold">{previewTable.headers.length}</span> columns
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleDownload('csv')}
              className="min-h-[44px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {busy === 'csv' ? 'Preparing CSV…' : 'Download CSV'}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleDownload('xlsx')}
              className="min-h-[44px] px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {busy === 'xlsx' ? 'Preparing Excel…' : 'Download Excel (.xlsx)'}
            </button>
          </div>
        </div>

        {notice && (
          <p className="text-xs font-medium text-emerald-700">{notice}</p>
        )}
      </div>

      {/* Column preview */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 text-xs font-semibold text-slate-700">
          Preview (first 5 rows)
        </div>
        {previewTable.rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No matching rows for the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  {previewTable.headers.map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewTable.rows.slice(0, 5).map((r, rIdx) => (
                  <tr key={rIdx}>
                    {r.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                        {cell === null || cell === undefined ? '' : String(cell)}
                      </td>
                    ))}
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
