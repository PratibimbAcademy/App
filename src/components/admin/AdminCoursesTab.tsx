import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Pencil, Plus, Share2, Trash2, X } from 'lucide-react';
import { deleteCourse, saveCourse } from '../../lib/cmsService';
import { ACADEMY_NAME, SERIES_THUMBNAIL_PRESETS } from '../../lib/constants';
import type { PromotionItem } from '../../lib/promotionService';
import { autoNotifyNewCourse } from '../../lib/notificationService';
import { SafeImage } from '../SafeImage';
import { ImageUploadField } from './ImageUploadField';
import { SharePromoteModal } from './SharePromoteModal';
import type { CourseItem } from '../../types';

interface AdminCoursesTabProps {
  courses: CourseItem[];
  academyName?: string;
  onChanged: () => Promise<void>;
}

export function AdminCoursesTab({
  courses,
  academyName = ACADEMY_NAME,
  onChanged,
}: AdminCoursesTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CourseItem | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnail, setThumbnail] = useState<string>(SERIES_THUMBNAIL_PRESETS[0].url);
  const [category, setCategory] = useState('UPSC / State PCS');
  const [subject, setSubject] = useState('');
  const [isFree, setIsFree] = useState(false);
  const [price, setPrice] = useState('499');
  const [durationLabel, setDurationLabel] = useState('6 Months');
  const [externalLink, setExternalLink] = useState('');
  const [order, setOrder] = useState('0');
  const [isVisible, setIsVisible] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [promoteItem, setPromoteItem] = useState<PromotionItem | null>(null);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setThumbnail(SERIES_THUMBNAIL_PRESETS[0].url);
    setCategory('UPSC / State PCS');
    setSubject('');
    setIsFree(false);
    setPrice('499');
    setDurationLabel('6 Months');
    setExternalLink('');
    setOrder(String(courses.length));
    setIsVisible(true);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (c: CourseItem) => {
    setEditing(c);
    setTitle(c.title);
    setDescription(c.description);
    setThumbnail(c.thumbnail);
    setCategory(c.category);
    setSubject(c.subject);
    setIsFree(c.isFree);
    setPrice(String(c.price));
    setDurationLabel(c.durationLabel);
    setExternalLink(c.externalLink);
    setOrder(String(c.order));
    setIsVisible(c.isVisible);
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const isNewCourse = !editing;
      await saveCourse(
        {
          id: editing?.id,
          title,
          description,
          thumbnail,
          category,
          subject,
          isFree,
          price: Number(price) || 0,
          durationLabel,
          externalLink,
          order: Number(order) || 0,
          isVisible,
        },
        isNewCourse,
      );
      if (isNewCourse && isVisible) {
        void autoNotifyNewCourse(title.trim(), isFree, Number(price) || 0);
      }
      setModalOpen(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save course.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Courses &amp; Batches</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Create and manage courses displayed alongside Test Series on the Student Home Page.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Course
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          No courses created yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses.map((c) => (
            <div key={c.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
              <div className="h-40 w-full bg-slate-100">
                <SafeImage src={c.thumbnail} alt={c.title} fallbackTitle={c.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <div className="text-xs text-slate-500 mb-1">
                  {c.category} ·{' '}
                  <span className={c.isFree ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    {c.isFree ? 'Free' : `₹${c.price}`}
                  </span>{' '}
                  · {c.isVisible ? 'Visible' : 'Hidden'}
                </div>
                <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2 flex-1">{c.description}</p>
                <div className="space-y-2 pt-4 mt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      setPromoteItem({
                        itemType: 'course',
                        id: c.id,
                        title: c.title,
                        description: c.description,
                        isFree: c.isFree,
                        price: c.price,
                        thumbnail: c.thumbnail,
                        subject: c.subject || c.category,
                        extraLabel: c.durationLabel ? `Duration: ${c.durationLabel}` : undefined,
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share / Promote
                  </button>
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => openEdit(c)} className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await saveCourse({ ...c, isVisible: !c.isVisible }, false);
                        await onChanged();
                      }}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {c.isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {c.isVisible ? 'Hide' : 'Show'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteCourse(c.id);
                        await onChanged();
                      }}
                      className="min-h-[38px] min-w-[38px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                      aria-label={`Delete ${c.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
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
              <h2 className="text-lg font-bold text-slate-900">{editing ? 'Edit Course' : 'Add Course'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <ImageUploadField
              label="Course Thumbnail"
              value={thumbnail}
              onChange={setThumbnail}
              folder="courses"
              presets={SERIES_THUMBNAIL_PRESETS}
            />

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Course Title *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description *</label>
              <textarea
                rows={3}
                required
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Category</label>
                <input type="text" maxLength={80} value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Subject</label>
                <input type="text" maxLength={80} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Polity, History" className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Duration Label</label>
                <input type="text" maxLength={60} value={durationLabel} onChange={(e) => setDurationLabel(e.target.value)} placeholder="6 Months" className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">External / Course Link</label>
                <input type="url" maxLength={600} value={externalLink} onChange={(e) => setExternalLink(e.target.value)} placeholder="https://…" className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Access</label>
                <select value={isFree ? 'free' : 'paid'} onChange={(e) => setIsFree(e.target.value === 'free')} className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm">
                  <option value="free">Free</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Price (₹)</label>
                <input type="number" min={0} disabled={isFree} value={isFree ? '0' : price} onChange={(e) => setPrice(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Order</label>
                <input type="number" value={order} onChange={(e) => setOrder(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums" />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
              <input type="checkbox" checked={isVisible} onChange={(e) => setIsVisible(e.target.checked)} className="w-4 h-4 rounded border-slate-300" />
              Visible to students
            </label>

            {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[44px] px-6 rounded-xl bg-blue-900 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">
                {saving ? 'Saving…' : 'Save Course'}
              </button>
            </div>
          </form>
        </div>
      )}

      <SharePromoteModal
        item={promoteItem}
        academyName={academyName}
        onClose={() => setPromoteItem(null)}
      />
    </div>
  );
}
