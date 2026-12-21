import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Link2,
  Lock,
  Pencil,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteStudyMaterial,
  saveStudyMaterial,
} from '../../lib/cmsService';
import { ACADEMY_NAME } from '../../lib/constants';
import { autoNotifyNewNote } from '../../lib/notificationService';
import {
  getDrivePdfViewUrl,
  isGoogleDriveUrl,
  validateExternalResourceUrl,
} from '../../lib/driveLinks';
import {
  deleteMaterialSecret,
  fetchMaterialSecretUrl,
  saveMaterialSecret,
} from '../../lib/paymentService';
import type { PromotionItem } from '../../lib/promotionService';
import { formatFileSize } from '../../lib/sanitize';
import { ImageUploadField } from './ImageUploadField';
import { SharePromoteModal } from './SharePromoteModal';
import type { StudyFolder, StudyMaterial } from '../../types';

interface AdminNotesTabProps {
  folders: StudyFolder[];
  materials: StudyMaterial[];
  academyName?: string;
  onChanged: () => Promise<void>;
}

export function AdminNotesTab({
  folders,
  materials,
  academyName = ACADEMY_NAME,
  onChanged,
}: AdminNotesTabProps) {
  const [filterAccess, setFilterAccess] = useState<'all' | 'free' | 'paid'>('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [promoteItem, setPromoteItem] = useState<PromotionItem | null>(null);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StudyMaterial | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [folderId, setFolderId] = useState('');
  const [topic, setTopic] = useState('');
  const [isFree, setIsFree] = useState(true);
  const [price, setPrice] = useState('0');
  const [pdfUrl, setPdfUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [storagePath, setStoragePath] = useState('');
  const [thumbnail, setThumbnail] = useState('');
  const [order, setOrder] = useState('0');
  const [isVisible, setIsVisible] = useState(true);

  const [saving, setSaving] = useState(false);

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const folderLabel = (f: StudyFolder) => {
    const parent = f.parentId ? folderMap.get(f.parentId) : undefined;
    return parent ? `${parent.name} → ${f.name}` : f.name;
  };

  const notes = useMemo(
    () =>
      materials.filter((m) => {
        if (m.type === 'link') return false;
        if (filterAccess === 'free' && !m.isFree) return false;
        if (filterAccess === 'paid' && m.isFree) return false;
        return true;
      }),
    [materials, filterAccess],
  );

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setSubject('');
    setFolderId(folders[0]?.id || '');
    setTopic('');
    setIsFree(true);
    setPrice('0');
    setPdfUrl('');
    setFileName('');
    setFileSize(0);
    setStoragePath('');
    setThumbnail('');
    setOrder(String(materials.length));
    setIsVisible(true);
    setError('');
    setOpen(true);
  };

  const openEdit = async (m: StudyMaterial) => {
    setEditing(m);
    setTitle(m.title);
    setDescription(m.description);
    setSubject(m.subject);
    setFolderId(m.folderId);
    setTopic(m.topic || '');
    setIsFree(m.isFree);
    setPrice(String(m.price ?? 0));
    setFileName(m.fileName || '');
    setFileSize(m.fileSize || 0);
    setStoragePath(m.storagePath || '');
    setThumbnail(m.thumbnail || '');
    setOrder(String(m.order));
    setIsVisible(m.isVisible);
    setError('');
    setOpen(true);

    if (!m.isFree && !m.url) {
      const secretUrl = await fetchMaterialSecretUrl(m.id);
      setPdfUrl(secretUrl || '');
    } else {
      setPdfUrl(m.url || '');
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const urlErr = validateExternalResourceUrl(pdfUrl);
    if (urlErr) {
      setError(urlErr);
      return;
    }
    const numericPrice = isFree ? 0 : Math.max(0, Number(price) || 0);
    if (!isFree && numericPrice <= 0) {
      setError('Enter a price greater than ₹0 for Paid Notes.');
      return;
    }

    setSaving(true);
    try {
      // Keep Paid Note URLs OUT of the public study_materials doc; store them securely in material_secrets
      const docId = await saveStudyMaterial(
        {
          id: editing?.id,
          title,
          description,
          folderId,
          subject,
          topic,
          type: 'notes',
          url: isFree ? pdfUrl.trim() : '',
          thumbnail,
          isFree,
          price: numericPrice,
          fileName,
          fileSize,
          storagePath: isFree ? storagePath : '',
          order: Number(order) || 0,
          isVisible,
        },
        !editing,
      );

      if (!isFree) {
        await saveMaterialSecret(docId, {
          url: pdfUrl.trim(),
          storagePath,
          fileName,
          fileSize,
        });
      } else {
        await deleteMaterialSecret(docId);
      }

      if (!editing && isVisible) {
        void autoNotifyNewNote(title.trim(), subject.trim() || undefined);
      }

      setOpen(false);
      setNotice(isFree ? 'Free note saved.' : 'Paid note saved securely (locked until payment approval).');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save note.');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (m: StudyMaterial) => {
    try {
      const nextVisible = !m.isVisible;
      await saveStudyMaterial(
        {
          ...m,
          isVisible: nextVisible,
        },
        false,
      );
      if (nextVisible) {
        void autoNotifyNewNote(m.title, m.subject || undefined);
      }
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update visibility.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Notes Management (PDF Links)</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Add Google Drive PDF links (no paid storage plan needed), organize by subject/folder/topic, and manage Free or Paid Notes.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add PDF Note
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        {(
          [
            { id: 'all', label: 'All Notes' },
            { id: 'free', label: 'Free' },
            { id: 'paid', label: 'Paid (Locked)' },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilterAccess(f.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filterAccess === f.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {notes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          No PDF notes added yet. Tap “Add PDF Note” to paste a Google Drive PDF link.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {notes.map((m) => (
            <div
              key={m.id}
              className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                  {m.isFree ? (
                    <FileText className="w-5 h-5 text-blue-900" />
                  ) : (
                    <Lock className="w-5 h-5 text-amber-700" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={m.isFree ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                      {m.isFree ? 'Free' : `Paid · ₹${m.price ?? 0}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{m.isVisible ? 'Published' : 'Unpublished'}</span>
                    {m.subject && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{m.subject}</span>
                      </>
                    )}
                    {m.topic && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{m.topic}</span>
                      </>
                    )}
                    {m.fileSize ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatFileSize(m.fileSize)}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="text-base font-bold text-slate-900 truncate">{m.title}</div>
                  {m.description && (
                    <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">{m.description}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setPromoteItem({
                      itemType: 'note',
                      id: m.id,
                      title: m.title,
                      description: m.description,
                      isFree: m.isFree,
                      price: m.price,
                      thumbnail: m.thumbnail,
                      subject: m.subject,
                      folderId: m.folderId,
                      extraLabel: m.topic ? `Topic: ${m.topic}` : undefined,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share / Promote
                </button>
                <button
                  type="button"
                  onClick={() => void openEdit(m)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void togglePublish(m)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    m.isVisible
                      ? 'bg-amber-50 border border-amber-200 text-amber-800'
                      : 'bg-emerald-700 text-white'
                  }`}
                >
                  {m.isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {m.isVisible ? 'Unpublish' : 'Publish'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteStudyMaterial(m.id);
                    await deleteMaterialSecret(m.id);
                    await onChanged();
                  }}
                  aria-label={`Delete ${m.title}`}
                  className="min-h-[38px] min-w-[38px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? 'Edit PDF Note' : 'Add New PDF Note'}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Google Drive / External PDF URL */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Google Drive PDF URL (or Direct PDF Link) *
                </label>
                {getDrivePdfViewUrl(pdfUrl) && (
                  <a
                    href={getDrivePdfViewUrl(pdfUrl) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-blue-900 hover:underline inline-flex items-center gap-1"
                  >
                    Test Link
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  required
                  maxLength={1200}
                  value={pdfUrl}
                  onChange={(e) => setPdfUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/…/view?usp=sharing"
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>
              {isGoogleDriveUrl(pdfUrl) ? (
                <p className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Google Drive PDF link recognized — preview &amp; download links generated automatically.
                </p>
              ) : (
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  1. Upload PDF to Google Drive. 2. Set access to <span className="font-semibold">Anyone with the link → Viewer</span>. 3. Paste the link above.
                </p>
              )}
              {fileName && (
                <p className="text-[11px] text-slate-500">
                  Existing file label: {fileName} {fileSize ? `(${formatFileSize(fileSize)})` : ''}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Title *</label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Indian Polity Handwritten Notes"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description</label>
              <textarea
                rows={2}
                maxLength={800}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Subject</label>
                <input
                  type="text"
                  maxLength={80}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Polity"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Topic</label>
                <input
                  type="text"
                  maxLength={120}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Fundamental Rights"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Folder</label>
                <select
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="">General</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {folderLabel(f)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFree}
                    onChange={(e) => setIsFree(e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                  Free Note (direct access)
                </label>
                <p className="text-[11px] text-slate-500">
                  Uncheck to lock behind UPI / QR payment verification.
                </p>
              </div>

              {!isFree && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Price (INR ₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100000"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm tabular-nums"
                  />
                </div>
              )}
            </div>

            <ImageUploadField
              label="Cover Thumbnail (Optional)"
              value={thumbnail}
              onChange={setThumbnail}
              folder="materials"
            />

            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                  className="w-4 h-4 rounded"
                />
                Published (visible to students)
              </label>

              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Order:</label>
                <input
                  type="number"
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                  className="w-20 h-9 px-2.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-6 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving…' : 'Save Note'}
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
