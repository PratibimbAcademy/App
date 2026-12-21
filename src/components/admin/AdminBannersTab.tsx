import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import { deleteBanner, reorderCollectionBatch, saveBanner } from '../../lib/cmsService';
import { HERO_BANNER_IMAGE } from '../../lib/constants';
import { SafeImage } from '../SafeImage';
import { ImageUploadField } from './ImageUploadField';
import type { HomeBanner } from '../../types';

interface AdminBannersTabProps {
  banners: HomeBanner[];
  onChanged: () => Promise<void>;
}

export function AdminBannersTab({ banners, onChanged }: AdminBannersTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HomeBanner | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [order, setOrder] = useState('0');
  const [isVisible, setIsVisible] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setSubtitle('');
    setImageUrl(HERO_BANNER_IMAGE);
    setLinkUrl('');
    setLinkLabel('Explore');
    setOrder(String(banners.length));
    setIsVisible(true);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (b: HomeBanner) => {
    setEditing(b);
    setTitle(b.title);
    setSubtitle(b.subtitle);
    setImageUrl(b.imageUrl);
    setLinkUrl(b.linkUrl);
    setLinkLabel(b.linkLabel);
    setOrder(String(b.order));
    setIsVisible(b.isVisible);
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await saveBanner(
        {
          id: editing?.id,
          title,
          subtitle,
          imageUrl,
          linkUrl,
          linkLabel,
          order: Number(order) || 0,
          isVisible,
        },
        !editing,
      );
      setModalOpen(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save banner.');
    } finally {
      setSaving(false);
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= banners.length) return;
    const copy = [...banners];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    await reorderCollectionBatch(
      'home_banners',
      copy.map((b, i) => ({ id: b.id, order: i })),
    );
    await onChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Banner Slider</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Add, edit, delete, hide, and reorder promotional banners on the Student Home Page.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Banner
        </button>
      </div>

      {banners.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          No custom banners added yet. The Student Home Page shows a default Pratibimb Academy hero until you add banners here.
        </div>
      ) : (
        <div className="space-y-4">
          {banners.map((b, idx) => (
            <div
              key={b.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col sm:flex-row items-stretch"
            >
              <div className="sm:w-56 h-36 sm:h-auto bg-slate-100 shrink-0">
                <SafeImage src={b.imageUrl} alt={b.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 mb-1">
                    Order #{idx + 1} · {b.isVisible ? 'Visible' : 'Hidden'}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{b.title || 'Untitled Banner'}</h3>
                  {b.subtitle && <p className="text-xs text-slate-600 mt-1 line-clamp-2">{b.subtitle}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void move(idx, -1)}
                    aria-label="Move banner up"
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === banners.length - 1}
                    onClick={() => void move(idx, 1)}
                    aria-label="Move banner down"
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await saveBanner({ ...b, isVisible: !b.isVisible }, false);
                      await onChanged();
                    }}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {b.isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {b.isVisible ? 'Hide' : 'Show'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteBanner(b.id);
                      await onChanged();
                    }}
                    aria-label={`Delete ${b.title}`}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSave} className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{editing ? 'Edit Banner' : 'Add Banner'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <ImageUploadField
              label="Banner Image (16:9 recommended)"
              value={imageUrl}
              onChange={setImageUrl}
              folder="banners"
            />

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Headline *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. New BPSC 70th Prelims Test Series Live"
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
                placeholder="Short description shown on the banner"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Button Link URL (optional)</label>
                <input
                  type="text"
                  maxLength={600}
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://… or #series-catalog"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Button Label</label>
                <input
                  type="text"
                  maxLength={60}
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="Explore Now"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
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
                Visible to students
              </label>
            </div>

            {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="min-h-[44px] px-6 rounded-xl bg-blue-900 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">
                {saving ? 'Saving…' : 'Save Banner'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
