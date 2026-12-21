import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Eye,
  FileJson,
  Save,
  X,
} from 'lucide-react';
import { SAMPLE_QUESTIONS_FORMAT } from '../../lib/constants';
import { parseAndValidateQuestionsJson } from '../../lib/questionParser';
import { RichText } from '../RichText';
import type { TestDocument, TestSeries, TestType } from '../../types';

interface TestEditorModalProps {
  open: boolean;
  initialTest: TestDocument | null;
  seriesList: TestSeries[];
  defaultSeriesId?: string;
  onClose: () => void;
  onSave: (
    payload: {
      id?: string;
      testName: string;
      seriesId: string;
      duration: number;
      isPublished: boolean;
      questions: ReturnType<typeof parseAndValidateQuestionsJson>['questions'];
      description: string;
      isFree: boolean;
      testType: TestType;
      marksPerQuestion: number;
      negativeMarks: number;
      order: number;
    },
    isNew: boolean,
  ) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function TestEditorModal({
  open,
  initialTest,
  seriesList,
  defaultSeriesId,
  onClose,
  onSave,
}: TestEditorModalProps) {
  const isNew = !initialTest;

  const [customId, setCustomId] = useState(initialTest?.id ?? '');
  const [testName, setTestName] = useState(initialTest?.testName ?? '');
  const [seriesId, setSeriesId] = useState(
    initialTest?.seriesId || defaultSeriesId || seriesList[0]?.id || '',
  );
  const [duration, setDuration] = useState(String(initialTest?.duration ?? 60));
  const [testType, setTestType] = useState<TestType>(initialTest?.testType ?? 'live');
  const [marksPerQuestion, setMarksPerQuestion] = useState(String(initialTest?.marksPerQuestion ?? 1));
  const [negativeMarks, setNegativeMarks] = useState(String(initialTest?.negativeMarks ?? 0));
  const [description, setDescription] = useState(initialTest?.description ?? '');
  const [isFree, setIsFree] = useState(Boolean(initialTest?.isFree));
  const [isPublished, setIsPublished] = useState(Boolean(initialTest?.isPublished));
  const [order, setOrder] = useState(String(initialTest?.order ?? 0));

  const [jsonText, setJsonText] = useState(() =>
    initialTest?.questions?.length ? JSON.stringify(initialTest.questions, null, 2) : '',
  );
  const [editorTab, setEditorTab] = useState<'json' | 'preview'>('json');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const parsed = useMemo(() => parseAndValidateQuestionsJson(jsonText), [jsonText]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError('');

    if (!testName.trim()) {
      setSaveError('Please enter a test name.');
      return;
    }
    if (!seriesId) {
      setSaveError('Please select a parent test series.');
      return;
    }
    if (parsed.errors.length > 0) {
      setSaveError(`Fix ${parsed.errors.length} JSON validation error(s) before saving.`);
      return;
    }
    if (isPublished && parsed.questions.length === 0) {
      setSaveError('Add at least one valid question before publishing this test.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          id: isNew ? customId.trim() || undefined : initialTest.id,
          testName: testName.trim(),
          seriesId,
          duration: Math.max(1, Number(duration) || 60),
          isPublished,
          questions: parsed.questions,
          description: description.trim(),
          isFree,
          testType,
          marksPerQuestion: Math.max(0, Number(marksPerQuestion) || 1),
          negativeMarks: Math.max(0, Number(negativeMarks) || 0),
          order: Number(order) || 0,
        },
        isNew,
      );
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save test.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-5xl max-h-[94vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isNew ? 'Create New Test & Upload Questions' : `Edit Test: ${initialTest.testName}`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete questions JSON array is saved directly inside <span className="font-mono">tests/{initialTest?.id || customId || '<auto>'}</span>. No question IDs required.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close test editor"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2 lg:col-span-2">
              <label htmlFor="test-name-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Test Name *
              </label>
              <input
                id="test-name-input"
                type="text"
                required
                maxLength={180}
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                placeholder="e.g. BPSC 70th Prelims Full Mock Test 01"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>

            <div>
              <label htmlFor="test-id-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Document ID (optional)
              </label>
              <input
                id="test-id-input"
                type="text"
                disabled={!isNew}
                value={customId}
                onChange={(e) => setCustomId(e.target.value)}
                placeholder="e.g. test001 (auto if blank)"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm font-mono disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>

            <div>
              <label htmlFor="test-series-select" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Series *
              </label>
              <select
                id="test-series-select"
                required
                value={seriesId}
                onChange={(e) => setSeriesId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              >
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="test-duration-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Duration (minutes) *
              </label>
              <input
                id="test-duration-input"
                type="number"
                required
                min={1}
                max={480}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>

            <div>
              <label htmlFor="test-type-select" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Schedule Status
              </label>
              <select
                id="test-type-select"
                value={testType}
                onChange={(e) => setTestType(e.target.value as TestType)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              >
                <option value="live">Live (Live Ranking)</option>
                <option value="upcoming">Upcoming</option>
                <option value="completed">Completed (Later Ranking)</option>
                <option value="practice">Practice (Later Ranking)</option>
              </select>
            </div>

            <div>
              <label htmlFor="test-pos-marks" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Marks per Correct
              </label>
              <input
                id="test-pos-marks"
                type="number"
                step="0.25"
                min={0}
                max={100}
                value={marksPerQuestion}
                onChange={(e) => setMarksPerQuestion(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>

            <div>
              <label htmlFor="test-neg-marks" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Negative Marks
              </label>
              <input
                id="test-neg-marks"
                type="number"
                step="0.25"
                min={0}
                max={50}
                value={negativeMarks}
                onChange={(e) => setNegativeMarks(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>

            <div>
              <label htmlFor="test-order-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Display Order
              </label>
              <input
                id="test-order-input"
                type="number"
                value={order}
                onChange={(e) => setOrder(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="test-desc-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Short Description / Instructions Note
            </label>
            <input
              id="test-desc-input"
              type="text"
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional syllabus notes or exam guidelines…"
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isFree}
                onChange={(e) => setIsFree(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-900"
              />
              Mark as Free Demo Test
            </label>

            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-900"
              />
              Publish immediately (visible to students)
            </label>
          </div>

          {/* Bulk JSON Paste & Preview Panel */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEditorTab('json')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    editorTab === 'json' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  Paste JSON Array
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('preview')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    editorTab === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview ({parsed.questions.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="text-slate-500 tabular-nums">
                  {(parsed.estimatedBytes / 1024).toFixed(1)} KB / 950 KB
                </span>
                <button
                  type="button"
                  onClick={() => setJsonText(SAMPLE_QUESTIONS_FORMAT)}
                  className="inline-flex items-center gap-1.5 font-semibold text-blue-900 hover:underline cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  Load Format Example
                </button>
              </div>
            </div>

            {editorTab === 'json' ? (
              <div className="p-4 space-y-3">
                <textarea
                  value={jsonText}
                  onChange={(e) => setJsonText(e.target.value)}
                  rows={14}
                  spellCheck={false}
                  placeholder={`Paste complete JSON array here:\n[\n  {\n    "module": "General Studies",\n    "question": "प्रश्न में <b>बोल्ड</b> या <i>इटैलिक</i> HTML समर्थित है",\n    "option": ["विकल्प A", "विकल्प B", "विकल्प C", "विकल्प D"],\n    "answer": 1,\n    "solution": "<ul><li>व्याख्या यहाँ लिखें</li></ul>",\n    "language": "hi"\n  }\n]`}
                  className="w-full p-4 rounded-xl border border-slate-300 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-900/30"
                />

                {parsed.errors.length > 0 && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 space-y-1">
                    <div className="text-xs font-bold text-red-800 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4" />
                      {parsed.errors.length} validation error(s) — fix before saving
                    </div>
                    <ul className="list-disc pl-5 text-xs text-red-700 space-y-0.5 max-h-36 overflow-y-auto">
                      {parsed.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {parsed.errors.length === 0 && parsed.questions.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Validated {parsed.questions.length} question(s) successfully. Switch to Preview to inspect Hindi HTML formatting.
                  </div>
                )}

                {parsed.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
                    <div className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Notes ({parsed.warnings.length})
                    </div>
                    <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5 max-h-24 overflow-y-auto">
                      {parsed.warnings.slice(0, 8).map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 sm:p-5 max-h-[420px] overflow-y-auto space-y-4 bg-slate-50/60">
                {parsed.questions.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    Paste valid JSON questions to preview them here.
                  </div>
                ) : (
                  parsed.questions.map((q, idx) => (
                    <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-bold text-slate-900 tabular-nums">Q{idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.module}</span>
                        <span aria-hidden="true">·</span>
                        <span className="uppercase">{q.language}</span>
                      </div>
                      <RichText html={q.question} className="text-sm text-slate-900 leading-relaxed" />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.option.map((opt, oIdx) => {
                          const isAns = oIdx === q.answer;
                          return (
                            <div
                              key={oIdx}
                              className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                                isAns
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950 font-medium'
                                  : 'border-slate-200 text-slate-700'
                              }`}
                            >
                              <span className="font-bold shrink-0">{OPTION_LETTERS[oIdx] ?? oIdx + 1}.</span>
                              <RichText html={opt} className="flex-1" />
                              {isAns && <span className="text-emerald-700 font-bold shrink-0">Ans</span>}
                            </div>
                          );
                        })}
                      </div>
                      {q.solution && (
                        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                          <div className="font-semibold text-slate-800 mb-1">Solution</div>
                          <RichText html={q.solution} />
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {saveError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 font-medium">
              {saveError}
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || parsed.errors.length > 0}
              className="min-h-[44px] px-6 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving to Firestore…' : isNew ? 'Save Test' : 'Update Test'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
