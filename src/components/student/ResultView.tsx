import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, MinusCircle, Trophy, XCircle } from 'lucide-react';
import { fetchRankingsForTest } from '../../lib/firestoreService';
import { formatClock } from '../../lib/sanitize';
import { RichText } from '../RichText';
import type { AttemptMode, RankingEntry, TestAttempt, TestDocument } from '../../types';

interface ResultViewProps {
  test: TestDocument;
  attempt: TestAttempt;
  currentUserId?: string;
  onBack: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function ResultView({ test, attempt, currentUserId, onBack }: ResultViewProps) {
  const [sectionTab, setSectionTab] = useState<'summary' | 'rankings' | 'solutions'>('summary');
  const [rankMode, setRankMode] = useState<AttemptMode>(attempt.attemptMode || 'later');
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [loadingRankings, setLoadingRankings] = useState(false);
  const [solFilter, setSolFilter] = useState<'all' | 'correct' | 'wrong' | 'unanswered'>('all');

  useEffect(() => {
    let cancelled = false;
    setLoadingRankings(true);
    fetchRankingsForTest(test.id, rankMode)
      .then((rows) => {
        if (!cancelled) setRankings(rows);
      })
      .catch(() => {
        if (!cancelled) setRankings([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRankings(false);
      });
    return () => {
      cancelled = true;
    };
  }, [test.id, rankMode]);

  const myRank = useMemo(() => {
    const idx = rankings.findIndex((r) => r.attemptId === attempt.id || r.userId === currentUserId);
    return idx === -1 ? null : idx + 1;
  }, [rankings, attempt.id, currentUserId]);

  const moduleStats = useMemo(() => {
    const map = new Map<string, { total: number; correct: number; wrong: number; unanswered: number }>();
    test.questions.forEach((q, idx) => {
      const m = q.module || 'General';
      const entry = map.get(m) ?? { total: 0, correct: 0, wrong: 0, unanswered: 0 };
      entry.total += 1;
      const picked = attempt.answers?.[String(idx)];
      if (picked === undefined || picked === null) entry.unanswered += 1;
      else if (picked === q.answer) entry.correct += 1;
      else entry.wrong += 1;
      map.set(m, entry);
    });
    return Array.from(map.entries());
  }, [test.questions, attempt.answers]);

  const filteredQuestions = useMemo(() => {
    return test.questions
      .map((q, idx) => {
        const picked = attempt.answers?.[String(idx)];
        const status =
          picked === undefined || picked === null
            ? 'unanswered'
            : picked === q.answer
              ? 'correct'
              : 'wrong';
        return { q, idx, picked, status };
      })
      .filter((row) => (solFilter === 'all' ? true : row.status === solFilter));
  }, [test.questions, attempt.answers, solFilter]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-slate-600 hover:text-slate-900 mb-4 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Tests
      </button>

      {/* Score Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 mb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
          <span>{attempt.attemptMode === 'live' ? 'Live Test Attempt' : 'Later Attempt'}</span>
          <span aria-hidden="true">·</span>
          <span>Time taken {formatClock(attempt.timeTakenSec ?? 0)}</span>
          {myRank !== null && rankMode === attempt.attemptMode && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-blue-900 tabular-nums">
                Rank #{myRank} of {rankings.length}
              </span>
            </>
          )}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
          {test.testName}
        </h1>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-6 pt-6 border-t border-slate-100">
          <div className="col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-500">Score</div>
            <div className="text-2xl font-bold text-blue-900 tabular-nums mt-0.5">
              {attempt.score ?? 0}
              <span className="text-sm font-medium text-slate-400"> / {attempt.maxScore ?? 0}</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Correct</div>
            <div className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {attempt.correct ?? 0}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Wrong</div>
            <div className="text-xl font-bold text-rose-700 tabular-nums mt-0.5 flex items-center gap-1.5">
              <XCircle className="w-4 h-4" />
              {attempt.wrong ?? 0}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Unanswered</div>
            <div className="text-xl font-bold text-slate-600 tabular-nums mt-0.5 flex items-center gap-1.5">
              <MinusCircle className="w-4 h-4" />
              {attempt.unanswered ?? 0}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Accuracy</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {attempt.accuracy ?? 0}%
            </div>
          </div>
        </div>
      </div>

      {/* Section Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit mb-6 overflow-x-auto">
        {(
          [
            { id: 'summary', label: 'Summary' },
            { id: 'rankings', label: 'Rankings' },
            { id: 'solutions', label: 'Solutions' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionTab(tab.id)}
            className={`flex-1 sm:flex-initial min-h-[40px] px-5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              sectionTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Summary Tab */}
      {sectionTab === 'summary' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">Module-wise Performance</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-6 py-3 font-semibold">Module</th>
                  <th className="text-right px-4 py-3 font-semibold">Questions</th>
                  <th className="text-right px-4 py-3 font-semibold">Correct</th>
                  <th className="text-right px-4 py-3 font-semibold">Wrong</th>
                  <th className="text-right px-4 py-3 font-semibold">Unanswered</th>
                  <th className="text-right px-6 py-3 font-semibold">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {moduleStats.map(([mod, s]) => {
                  const att = s.correct + s.wrong;
                  const acc = att > 0 ? Math.round((s.correct / att) * 100) : 0;
                  return (
                    <tr key={mod}>
                      <td className="px-6 py-3.5 font-medium text-slate-900">{mod}</td>
                      <td className="px-4 py-3.5 text-right text-slate-700">{s.total}</td>
                      <td className="px-4 py-3.5 text-right text-emerald-700 font-semibold">{s.correct}</td>
                      <td className="px-4 py-3.5 text-right text-rose-700 font-semibold">{s.wrong}</td>
                      <td className="px-4 py-3.5 text-right text-slate-500">{s.unanswered}</td>
                      <td className="px-6 py-3.5 text-right font-semibold text-slate-900">{acc}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Separate Live vs Later Rankings Tab */}
      {sectionTab === 'rankings' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-600" />
              <h2 className="text-base font-bold text-slate-900">
                {rankMode === 'live' ? 'Live Test Ranking' : 'Later Attempt Ranking'}
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setRankMode('live')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  rankMode === 'live' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Ranking
              </button>
              <button
                type="button"
                onClick={() => setRankMode('later')}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  rankMode === 'later' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Later Attempt Ranking
              </button>
            </div>
          </div>

          {loadingRankings ? (
            <div className="p-10 text-center text-sm text-slate-500">Loading leaderboard…</div>
          ) : rankings.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No {rankMode === 'live' ? 'live test' : 'later attempt'} submissions yet for this test.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-6 py-3 font-semibold">Rank</th>
                    <th className="text-left px-4 py-3 font-semibold">Student</th>
                    <th className="text-right px-4 py-3 font-semibold">Score</th>
                    <th className="text-right px-4 py-3 font-semibold">Accuracy</th>
                    <th className="text-right px-6 py-3 font-semibold">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {rankings.map((entry, idx) => {
                    const isMe = entry.userId === currentUserId || entry.attemptId === attempt.id;
                    return (
                      <tr key={entry.id} className={isMe ? 'bg-indigo-50/60' : ''}>
                        <td className="px-6 py-3.5 font-bold text-slate-900">#{idx + 1}</td>
                        <td className="px-4 py-3.5 font-medium text-slate-900">
                          {entry.studentName}
                          {isMe && <span className="ml-2 text-xs text-blue-900 font-semibold">(You)</span>}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-blue-900">
                          {entry.score} <span className="font-normal text-slate-400">/ {entry.maxScore}</span>
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700">{entry.accuracy}%</td>
                        <td className="px-6 py-3.5 text-right font-mono text-xs text-slate-600">
                          {formatClock(entry.timeTakenSec)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Detailed Solutions Tab */}
      {sectionTab === 'solutions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
            {(
              [
                { id: 'all', label: `All (${test.questions.length})` },
                { id: 'correct', label: `Correct (${attempt.correct ?? 0})` },
                { id: 'wrong', label: `Wrong (${attempt.wrong ?? 0})` },
                { id: 'unanswered', label: `Unanswered (${attempt.unanswered ?? 0})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSolFilter(f.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  solFilter === f.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredQuestions.map(({ q, idx, picked, status }) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-3">
                <div className="flex items-center gap-2 text-slate-500">
                  <span className="font-bold text-slate-900 tabular-nums">Q{idx + 1}</span>
                  <span aria-hidden="true">·</span>
                  <span>{q.module || 'General'}</span>
                </div>
                <span
                  className={`font-semibold ${
                    status === 'correct'
                      ? 'text-emerald-700'
                      : status === 'wrong'
                        ? 'text-rose-700'
                        : 'text-slate-500'
                  }`}
                >
                  {status === 'correct' ? 'Correct' : status === 'wrong' ? 'Incorrect' : 'Unanswered'}
                </span>
              </div>

              <RichText html={q.question} className="text-[15px] text-slate-900 leading-relaxed mb-4" />

              <div className="space-y-2 mb-4">
                {q.option.map((opt, oIdx) => {
                  const isCorrectOpt = oIdx === q.answer;
                  const isPickedOpt = oIdx === picked;
                  let cls = 'border-slate-200 bg-white text-slate-700';
                  if (isCorrectOpt) cls = 'border-emerald-300 bg-emerald-50 text-emerald-950';
                  else if (isPickedOpt && !isCorrectOpt) cls = 'border-rose-300 bg-rose-50 text-rose-950';
                  return (
                    <div
                      key={oIdx}
                      className={`p-3 rounded-xl border text-sm flex items-start gap-3 ${cls}`}
                    >
                      <span className="font-bold shrink-0">{OPTION_LETTERS[oIdx] ?? oIdx + 1}.</span>
                      <RichText html={opt} className="flex-1" />
                      {isCorrectOpt && <span className="text-xs font-semibold text-emerald-700 shrink-0">Correct</span>}
                      {isPickedOpt && !isCorrectOpt && (
                        <span className="text-xs font-semibold text-rose-700 shrink-0">Your choice</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {q.solution && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <div className="text-xs font-bold text-slate-700 mb-1.5">Solution</div>
                  <RichText html={q.solution} className="text-sm text-slate-700 leading-relaxed" />
                </div>
              )}
            </div>
          ))}

          {filteredQuestions.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No questions match this filter.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
