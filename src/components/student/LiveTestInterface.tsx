import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Grid2x2,
  Send,
  X,
} from 'lucide-react';
import { autoSaveAttemptProgress, submitAttemptWithRanking } from '../../lib/firestoreService';
import { syncTestSubmittedToSheets } from '../../lib/sheetsSync';
import { formatClock } from '../../lib/sanitize';
import { RichText } from '../RichText';
import type { TestAttempt, TestDocument } from '../../types';

interface LiveTestInterfaceProps {
  test: TestDocument;
  attempt: TestAttempt;
  onSubmitted: (submittedAttempt: TestAttempt) => void;
  onExit: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function LiveTestInterface({
  test,
  attempt,
  onSubmitted,
  onExit,
}: LiveTestInterfaceProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>(() => ({ ...(attempt.answers || {}) }));
  const [marked, setMarked] = useState<number[]>(() => [...(attempt.markedForReview || [])]);
  const [visited, setVisited] = useState<Set<number>>(() => {
    const initial = new Set<number>([0]);
    Object.keys(attempt.answers || {}).forEach((k) => {
      const n = Number(k);
      if (Number.isInteger(n)) initial.add(n);
    });
    return initial;
  });
  const [timeLeft, setTimeLeft] = useState<number>(() =>
    Math.max(1, Math.round(attempt.timeRemainingSec || test.duration * 60)),
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [submitError, setSubmitError] = useState('');

  const submittedRef = useRef(false);
  const answersRef = useRef(answers);
  const markedRef = useRef(marked);
  const timeRef = useRef(timeLeft);
  const saveTimerRef = useRef<number | null>(null);

  answersRef.current = answers;
  markedRef.current = marked;
  timeRef.current = timeLeft;

  const modules = useMemo(() => {
    const seen: string[] = [];
    test.questions.forEach((q) => {
      const m = q.module || 'General';
      if (!seen.includes(m)) seen.push(m);
    });
    return seen;
  }, [test.questions]);

  const currentQuestion = test.questions[currentIndex];
  const activeModule = currentQuestion?.module || 'General';

  const scheduleAutoSave = useCallback(() => {
    if (submittedRef.current) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    setSaveState('saving');
    saveTimerRef.current = window.setTimeout(async () => {
      if (submittedRef.current) return;
      try {
        await autoSaveAttemptProgress(
          attempt.id,
          answersRef.current,
          markedRef.current,
          timeRef.current,
        );
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, 1200);
  }, [attempt.id]);

  const handleFinalSubmit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const result = await submitAttemptWithRanking({
        attempt,
        test,
        answers: answersRef.current,
        markedForReview: markedRef.current,
        timeRemainingSec: timeRef.current,
      });
      void syncTestSubmittedToSheets(result.id);
      onSubmitted(result);
    } catch (err) {
      submittedRef.current = false;
      setSubmitting(false);
      setSubmitError(err instanceof Error ? err.message : 'Submission failed. Please retry.');
    }
  }, [attempt, onSubmitted, test]);

  // Countdown timer with auto-submit
  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          void handleFinalSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [handleFinalSubmit]);

  // Periodic background checkpoint every 30 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      if (submittedRef.current) return;
      void autoSaveAttemptProgress(
        attempt.id,
        answersRef.current,
        markedRef.current,
        timeRef.current,
      ).catch(() => undefined);
    }, 30000);
    return () => {
      window.clearInterval(id);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [attempt.id]);

  const jumpToQuestion = (index: number) => {
    if (index < 0 || index >= test.questions.length) return;
    setCurrentIndex(index);
    setVisited((prev) => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });
    setPaletteOpen(false);
  };

  const selectOption = (optionIndex: number) => {
    const key = String(currentIndex);
    setAnswers((prev) => ({ ...prev, [key]: optionIndex }));
    scheduleAutoSave();
  };

  const clearResponse = () => {
    const key = String(currentIndex);
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    scheduleAutoSave();
  };

  const toggleMarkForReview = () => {
    setMarked((prev) =>
      prev.includes(currentIndex)
        ? prev.filter((i) => i !== currentIndex)
        : [...prev, currentIndex],
    );
    scheduleAutoSave();
  };

  const answeredCount = Object.keys(answers).length;
  const markedCount = marked.length;
  const unansweredCount = Math.max(0, test.questions.length - answeredCount);
  const lowTime = timeLeft <= 300;

  const getQuestionState = (idx: number) => {
    const isAnswered = answers[String(idx)] !== undefined;
    const isMarked = marked.includes(idx);
    const isVisited = visited.has(idx);
    if (isMarked && isAnswered) return 'marked-answered';
    if (isMarked) return 'marked';
    if (isAnswered) return 'answered';
    if (isVisited) return 'not-answered';
    return 'not-visited';
  };

  const paletteContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Question Palette</h3>
          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
            {answeredCount} answered · {unansweredCount} left
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPaletteOpen(false)}
          aria-label="Close palette"
          className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 grid grid-cols-2 gap-2 text-xs text-slate-600 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center font-semibold">
            <Check className="w-3 h-3" />
          </span>
          <span>Answered</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-amber-500 text-white flex items-center justify-center font-semibold">
            <Flag className="w-3 h-3" />
          </span>
          <span>Marked ({markedCount})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-rose-100 border border-rose-300 text-rose-800 flex items-center justify-center font-bold text-[10px]">
            !
          </span>
          <span>Skipped</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-slate-100 border border-slate-300 text-slate-600 flex items-center justify-center text-[10px]">
            –
          </span>
          <span>Unvisited</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-5 gap-2">
          {test.questions.map((_, idx) => {
            const state = getQuestionState(idx);
            const active = idx === currentIndex;
            let cls = 'bg-slate-100 border-slate-300 text-slate-700';
            if (state === 'answered') cls = 'bg-emerald-600 border-emerald-700 text-white';
            if (state === 'marked') cls = 'bg-amber-500 border-amber-600 text-white';
            if (state === 'marked-answered') cls = 'bg-indigo-700 border-indigo-800 text-white';
            if (state === 'not-answered') cls = 'bg-rose-50 border-rose-300 text-rose-800';

            return (
              <button
                key={idx}
                type="button"
                onClick={() => jumpToQuestion(idx)}
                className={`min-h-[44px] rounded-xl border text-sm font-semibold tabular-nums transition-transform active:scale-95 cursor-pointer relative ${cls} ${
                  active ? 'ring-2 ring-blue-900 ring-offset-2' : ''
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 border-t border-slate-200 bg-slate-50">
        <button
          type="button"
          onClick={() => {
            setPaletteOpen(false);
            setConfirmOpen(true);
          }}
          className="w-full h-11 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          Submit Test
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col">
      {/* Compact Sticky Exam Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              scheduleAutoSave();
              onExit();
            }}
            className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Save & Exit
          </button>
          <h1 className="text-sm font-bold text-slate-900 truncate hidden sm:block">
            {test.testName}
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span className="text-xs text-slate-500 hidden md:inline">
            {saveState === 'saving'
              ? 'Saving…'
              : saveState === 'saved'
                ? 'Saved'
                : saveState === 'error'
                  ? 'Offline — retrying'
                  : ''}
          </span>

          <div
            className={`px-3 py-1.5 rounded-lg font-mono text-sm font-semibold tabular-nums flex items-center gap-1.5 border ${
              lowTime
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-slate-100 border-slate-200 text-slate-900'
            }`}
            aria-label="Time remaining"
          >
            <Clock className="w-4 h-4" />
            {formatClock(timeLeft)}
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open question palette"
            className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Grid2x2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Module Tabs */}
      {modules.length > 1 && (
        <div className="bg-white border-b border-slate-200 px-3 sm:px-6 overflow-x-auto">
          <div className="flex items-center gap-1 py-2">
            {modules.map((mod) => {
              const firstIdx = test.questions.findIndex((q) => (q.module || 'General') === mod);
              const isActive = mod === activeModule;
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => jumpToQuestion(firstIdx)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {mod}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-28 lg:pb-8">
          <div className="max-w-3xl mx-auto">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-100">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="font-bold text-slate-900 text-sm tabular-nums">
                    Question {currentIndex + 1} of {test.questions.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeModule}</span>
                  {currentQuestion?.language && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{currentQuestion.language}</span>
                    </>
                  )}
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  +{test.marksPerQuestion ?? 1} / {(test.negativeMarks ?? 0) > 0 ? `-${test.negativeMarks}` : '0'}
                </div>
              </div>

              {currentQuestion ? (
                <>
                  <RichText
                    html={currentQuestion.question}
                    className="text-base sm:text-[17px] leading-relaxed text-slate-900 mb-6"
                  />

                  <div className="space-y-3">
                    {currentQuestion.option.map((optText, optIdx) => {
                      const selected = answers[String(currentIndex)] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => selectOption(optIdx)}
                          className={`w-full min-h-[52px] p-4 rounded-xl border text-left transition-all flex items-start gap-3.5 cursor-pointer ${
                            selected
                              ? 'border-blue-900 bg-indigo-50/70 ring-1 ring-blue-900'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg text-xs font-bold shrink-0 flex items-center justify-center mt-0.5 ${
                              selected
                                ? 'bg-blue-900 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                          </span>
                          <RichText
                            html={optText}
                            className="text-sm sm:text-[15px] text-slate-800 leading-relaxed flex-1"
                          />
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-600">No question found at this index.</p>
              )}

              {/* Desktop / Tablet Controls */}
              <div className="hidden sm:flex flex-wrap items-center justify-between gap-3 pt-6 mt-6 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMarkForReview}
                    className={`min-h-[44px] px-4 rounded-xl border text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      marked.includes(currentIndex)
                        ? 'border-amber-400 bg-amber-50 text-amber-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Flag className="w-4 h-4" />
                    {marked.includes(currentIndex) ? 'Marked' : 'Mark for Review'}
                  </button>
                  <button
                    type="button"
                    onClick={clearResponse}
                    disabled={answers[String(currentIndex)] === undefined}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Eraser className="w-4 h-4" />
                    Clear
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => jumpToQuestion(currentIndex - 1)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>
                  {currentIndex < test.questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => jumpToQuestion(currentIndex + 1)}
                      className="min-h-[44px] px-5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      Save & Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmOpen(true)}
                      className="min-h-[44px] px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      Submit Test
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* Desktop Right Palette Sidebar */}
        <aside className="hidden lg:block w-80 shrink-0 bg-white border-l border-slate-200 sticky top-14 h-[calc(100vh-3.5rem)]">
          {paletteContent}
        </aside>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 px-3 py-2.5 pb-safe flex items-center gap-2">
        <button
          type="button"
          onClick={toggleMarkForReview}
          aria-label="Mark for review"
          className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer ${
            marked.includes(currentIndex)
              ? 'border-amber-400 bg-amber-50 text-amber-800'
              : 'border-slate-300 text-slate-600'
          }`}
        >
          <Flag className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={currentIndex === 0}
          onClick={() => jumpToQuestion(currentIndex - 1)}
          className="flex-1 min-h-[44px] rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
        >
          Prev
        </button>
        {currentIndex < test.questions.length - 1 ? (
          <button
            type="button"
            onClick={() => jumpToQuestion(currentIndex + 1)}
            className="flex-[1.5] min-h-[44px] rounded-xl bg-blue-900 text-white text-sm font-semibold cursor-pointer"
          >
            Save & Next
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="flex-[1.5] min-h-[44px] rounded-xl bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
          >
            Submit
          </button>
        )}
      </div>

      {/* Mobile Palette Drawer */}
      {paletteOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 flex items-end">
          <div className="w-full max-h-[80vh] bg-white rounded-t-3xl overflow-hidden flex flex-col">
            {paletteContent}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Submit Test?</h2>
            <p className="text-sm text-slate-600 mt-1">
              Once submitted, your responses are locked and your score and rank are recorded immediately.
            </p>
            <div className="grid grid-cols-3 gap-3 my-5 text-center">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <div className="text-xl font-bold text-emerald-800 tabular-nums">{answeredCount}</div>
                <div className="text-xs text-emerald-700">Answered</div>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                <div className="text-xl font-bold text-amber-800 tabular-nums">{markedCount}</div>
                <div className="text-xs text-amber-700">Marked</div>
              </div>
              <div className="rounded-xl bg-slate-100 border border-slate-200 p-3">
                <div className="text-xl font-bold text-slate-800 tabular-nums">{unansweredCount}</div>
                <div className="text-xs text-slate-600">Unanswered</div>
              </div>
            </div>
            {submitError && (
              <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {submitError}
              </div>
            )}
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit()}
                className="flex-1 min-h-[44px] rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Submitting…' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
