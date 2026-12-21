import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, LayoutList, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  deleteHomeSection,
  initializeDefaultHomeSections,
  reorderCollectionBatch,
  saveHomeSection,
} from '../../lib/cmsService';
import type { HomeSection, HomeSectionType } from '../../types';

const SECTION_TYPES: Array<{ value: HomeSectionType; label: string }> = [
  { value: 'banners', label: 'Banner Slider' },
  { value: 'quick_actions', label: 'Quick Access Grid' },
  { value: 'test_series', label: 'Test Series' },
  { value: 'courses', label: 'Courses & Batches' },
  { value: 'subjects', label: 'Subjects & Categories' },
  { value: 'materials', label: 'Free Study Material & PDFs' },
  { value: 'videos', label: 'YouTube Classes' },
  { value: 'community', label: 'Telegram & Community Links' },
];

interface AdminLayoutTabProps {
  sections: HomeSection[];
  onChanged: () => Promise<void>;
}

export function AdminLayoutTab({ sections, onChanged }: AdminLayoutTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HomeSection | null>(null);
  const [type, setType] = useState<HomeSectionType>('test_series');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [order, setOrder] = useState('0');
  const [isVisible, setIsVisible] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const openNew = () => {
    setEditing(null);
    setType('courses');
    setTitle('');
    setSubtitle('');
    setOrder(String(sections.length));
    setIsVisible(true);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (s: HomeSection) => {
    setEditing(s);
    setType(s.type);
    setTitle(s.title);
    setSubtitle(s.subtitle);
    setOrder(String(s.order));
    setIsVisible(s.isVisible);
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await saveHomeSection({
        id: editing?.id,
        type,
        title,
        subtitle,
        order: Number(order) || 0,
        isVisible,
      });
      setModalOpen(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save section.');
    } finally {
      setBusy(false);
    }
  };

  const handleInitDefaults = async () => {
    setBusy(true);
    setError('');
    try {
      await initializeDefaultHomeSections();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize default sections.');
    } finally {
      setBusy(false);
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    await reorderCollectionBatch(
      'home_sections',
      copy.map((s, i) => ({ id: s.id, order: i })),
    );
    await onChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Home Page Layout</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Rename, reorder, show, or hide any section displayed on the Student Home Page.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sections.length === 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleInitDefaults()}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
            >
              <LayoutList className="w-4 h-4" />
              Load Default Sections
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Section
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">{error}</div>}

      {sections.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          No custom sections saved in Firestore yet. Click <strong>Load Default Sections</strong> to start customizing order, titles, and visibility.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {sections.map((s, idx) => (
            <div key={s.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs text-slate-500 mb-0.5">
                  #{idx + 1} · {SECTION_TYPES.find((t) => t.value === s.type)?.label || s.type} ·{' '}
                  <span className={s.isVisible ? 'text-emerald-700 font-semibold' : 'text-slate-600 font-semibold'}>
                    {s.isVisible ? 'Visible' : 'Hidden'}
                  </span>
                </div>
                <div className="text-base font-bold text-slate-900">{s.title}</div>
                {s.subtitle && <div className="text-xs text-slate-600 mt-0.5">{s.subtitle}</div>}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void move(idx, -1)}
                  className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  aria-label="Move section up"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === sections.length - 1}
                  onClick={() => void move(idx, 1)}
                  className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  aria-label="Move section down"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await saveHomeSection({ ...s, isVisible: !s.isVisible });
                    await onChanged();
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {s.isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {s.isVisible ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteHomeSection(s.id);
                    await onChanged();
                  }}
                  className="min-h-[38px] min-w-[38px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                  aria-label={`Delete ${s.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSave} className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{editing ? 'Edit Section' : 'Add Section'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Section Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as HomeSectionType)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {SECTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Display Title *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Subtitle</label>
              <input
                type="text"
                maxLength={300}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Order</label>
                <input
                  type="number"
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 mt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300"
                />
                Visible
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="min-h-[44px] px-6 rounded-xl bg-blue-900 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">
                {busy ? 'Saving…' : 'Save Section'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
