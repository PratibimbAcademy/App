import { useMemo, useState } from 'react';
import { ArrowLeft, CheckSquare, Clock, FileText, Play, Square } from 'lucide-react';
import { formatDuration } from '../../lib/sanitize';
import type { AttemptMode, TestDocument, TestSeries } from '../../types';

interface TestInstructionsProps {
  test: TestDocument;
  series?: TestSeries;
  hasInProgress: boolean;
  onBack: () => void;
  onStart: (mode: AttemptMode) => void;
  starting: boolean;
}

export function TestInstructions({
  test,
  series,
  hasInProgress,
  onBack,
  onStart,
  starting,
}: TestInstructionsProps) {
  const [acknowledged, setAcknowledged] = useState(hasInProgress);

  const attemptMode: AttemptMode = test.testType === 'live' ? 'live' : 'later';
  const marksPerQ = test.marksPerQuestion ?? 1;
  const negMarks = test.negativeMarks ?? 0;
  const maxMarks = Math.round(test.questions.length * marksPerQ * 100) / 100;

  const moduleBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    test.questions.forEach((q) => {
      const m = q.module || 'General';
      map.set(m, (map.get(m) ?? 0) + 1);
    });
    return Array.from(map.entries());
  }, [test.questions]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-28 sm:pb-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-slate-600 hover:text-slate-900 mb-4 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Series
      </button>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
            <span>{series?.name || 'Test Series'}</span>
            <span aria-hidden="true">·</span>
            <span>{attemptMode === 'live' ? 'Live Test Ranking Eligible' : 'Later Attempt Ranking'}</span>
            {test.isFree && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-medium">Free Demo</span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            {test.testName}
          </h1>
          {test.description && (
            <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-2xl">
              {test.description}
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">Duration</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-900" />
                {formatDuration(test.duration)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Questions</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-900" />
                {test.questions.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Maximum Marks</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{maxMarks}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Marking Scheme</div>
              <div className="text-sm font-semibold text-slate-900 tabular-nums mt-1">
                +{marksPerQ} / {negMarks > 0 ? `-${negMarks}` : 'No negative'}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {moduleBreakdown.length > 0 && (
            <div>
              <h2 className="text-base font-bold text-slate-900 mb-3">Section Breakdown</h2>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {moduleBreakdown.map(([moduleName, count]) => (
                  <div
                    key={moduleName}
                    className="flex items-center justify-between px-4 py-3 text-sm bg-slate-50/50"
                  >
                    <span className="font-medium text-slate-800">{moduleName}</span>
                    <span className="text-slate-600 tabular-nums">{count} questions</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h2 className="text-base font-bold text-slate-900 mb-3">General Instructions</h2>
            <ol className="space-y-2.5 text-sm text-slate-700 list-decimal pl-5 leading-relaxed">
              <li>
                The countdown timer begins immediately once you start. When time reaches <span className="font-mono tabular-nums">00:00</span>, your test submits automatically.
              </li>
              <li>
                Your selected answers and marked-for-review questions auto-save securely to your account so you can resume if interrupted.
              </li>
              <li>
                Use the question palette to jump directly between questions or switch modules.
              </li>
              <li>
                Correct responses award <span className="font-semibold tabular-nums">+{marksPerQ}</span> marks.{' '}
                {negMarks > 0
                  ? `Incorrect responses deduct ${negMarks} marks.`
                  : 'There is no negative marking for incorrect responses.'}
              </li>
              <li>
                Rankings are separated into <span className="font-semibold">Live Test Ranking</span> and{' '}
                <span className="font-semibold">Later Attempt Ranking</span> for fair comparison.
              </li>
            </ol>
          </div>

          <button
            type="button"
            onClick={() => setAcknowledged((v) => !v)}
            className="w-full flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100/70 transition-colors text-left cursor-pointer"
          >
            {acknowledged ? (
              <CheckSquare className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            ) : (
              <Square className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
            )}
            <span className="text-sm text-slate-700 leading-snug">
              I have read and understood the instructions and marking scheme for this test.
            </span>
          </button>

          {test.questions.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              This test currently has no uploaded questions. Please check back once Pratibimb Academy publishes the question set.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onBack}
                className="min-h-[48px] px-6 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!acknowledged || starting}
                onClick={() => onStart(attemptMode)}
                className="min-h-[48px] px-8 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {starting ? 'Starting Test…' : hasInProgress ? 'Resume Test' : 'Start Test'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
