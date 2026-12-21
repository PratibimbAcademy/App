import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Folder,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  deleteStudyFolder,
  deleteStudyMaterial,
  deleteVideoClass,
  saveStudyFolder,
  saveStudyMaterial,
  saveVideoClass,
} from '../../lib/cmsService';
import { ACADEMY_NAME } from '../../lib/constants';
import { getDrivePdfViewUrl, isGoogleDriveUrl } from '../../lib/driveLinks';
import type { PromotionItem } from '../../lib/promotionService';
import { getYouTubeThumbnailUrl } from '../../lib/sanitize';
import { SafeImage } from '../SafeImage';
import { ImageUploadField } from './ImageUploadField';
import { SharePromoteModal } from './SharePromoteModal';
import type {
  FolderKind,
  MaterialType,
  StudyFolder,
  StudyMaterial,
  VideoClass,
} from '../../types';

interface AdminLibraryTabProps {
  folders: StudyFolder[];
  materials: StudyMaterial[];
  videos: VideoClass[];
  academyName?: string;
  onChanged: () => Promise<void>;
}

export function AdminLibraryTab({
  folders,
  materials,
  videos,
  academyName = ACADEMY_NAME,
  onChanged,
}: AdminLibraryTabProps) {
  const [subTab, setSubTab] = useState<'folders' | 'materials' | 'videos'>('folders');
  const [error, setError] = useState('');
  const [promoteItem, setPromoteItem] = useState<PromotionItem | null>(null);

  // Folder modal
  const [fOpen, setFOpen] = useState(false);
  const [fEdit, setFEdit] = useState<StudyFolder | null>(null);
  const [fName, setFName] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fParent, setFParent] = useState('');
  const [fKind, setFKind] = useState<FolderKind>('subject');
  const [fThumb, setFThumb] = useState('');
  const [fOrder, setFOrder] = useState('0');
  const [fVis, setFVis] = useState(true);

  // Material modal
  const [mOpen, setMOpen] = useState(false);
  const [mEdit, setMEdit] = useState<StudyMaterial | null>(null);
  const [mTitle, setMTitle] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mFolder, setMFolder] = useState('');
  const [mSubject, setMSubject] = useState('');
  const [mType, setMType] = useState<MaterialType>('pdf');
  const [mUrl, setMUrl] = useState('');
  const [mThumb, setMThumb] = useState('');
  const [mFree, setMFree] = useState(true);
  const [mOrder, setMOrder] = useState('0');
  const [mVis, setMVis] = useState(true);

  // Video modal
  const [vOpen, setVOpen] = useState(false);
  const [vEdit, setVEdit] = useState<VideoClass | null>(null);
  const [vTitle, setVTitle] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vSubject, setVSubject] = useState('');
  const [vUrl, setVUrl] = useState('');
  const [vThumb, setVThumb] = useState('');
  const [vDur, setVDur] = useState('');
  const [vFree, setVFree] = useState(true);
  const [vOrder, setVOrder] = useState('0');
  const [vVis, setVVis] = useState(true);

  const [saving, setSaving] = useState(false);

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const folderLabel = (f: StudyFolder) => {
    const parent = f.parentId ? folderMap.get(f.parentId) : undefined;
    return parent ? `${parent.name} → ${f.name}` : f.name;
  };

  const openNewFolder = () => {
    setFEdit(null);
    setFName('');
    setFDesc('');
    setFParent('');
    setFKind('subject');
    setFThumb('');
    setFOrder(String(folders.length));
    setFVis(true);
    setError('');
    setFOpen(true);
  };

  const openEditFolder = (f: StudyFolder) => {
    setFEdit(f);
    setFName(f.name);
    setFDesc(f.description);
    setFParent(f.parentId);
    setFKind(f.kind);
    setFThumb(f.thumbnail);
    setFOrder(String(f.order));
    setFVis(f.isVisible);
    setError('');
    setFOpen(true);
  };

  const handleSaveFolder = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await saveStudyFolder(
        {
          id: fEdit?.id,
          name: fName,
          description: fDesc,
          parentId: fParent,
          kind: fKind,
          thumbnail: fThumb,
          order: Number(fOrder) || 0,
          isVisible: fVis,
        },
        !fEdit,
      );
      setFOpen(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save folder.');
    } finally {
      setSaving(false);
    }
  };

  const openNewMaterial = () => {
    setMEdit(null);
    setMTitle('');
    setMDesc('');
    setMFolder(folders[0]?.id || '');
    setMSubject('');
    setMType('pdf');
    setMUrl('');
    setMThumb('');
    setMFree(true);
    setMOrder(String(materials.length));
    setMVis(true);
    setError('');
    setMOpen(true);
  };

  const openEditMaterial = (m: StudyMaterial) => {
    setMEdit(m);
    setMTitle(m.title);
    setMDesc(m.description);
    setMFolder(m.folderId);
    setMSubject(m.subject);
    setMType(m.type);
    setMUrl(m.url);
    setMThumb(m.thumbnail);
    setMFree(m.isFree);
    setMOrder(String(m.order));
    setMVis(m.isVisible);
    setError('');
    setMOpen(true);
  };

  const handleSaveMaterial = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await saveStudyMaterial(
        {
          id: mEdit?.id,
          title: mTitle,
          description: mDesc,
          folderId: mFolder,
          subject: mSubject,
          topic: mEdit?.topic || '',
          type: mType,
          url: mFree ? mUrl : mEdit?.url || '',
          thumbnail: mThumb,
          isFree: mFree,
          price: mFree ? 0 : mEdit?.price || 0,
          fileName: mEdit?.fileName || '',
          fileSize: mEdit?.fileSize || 0,
          storagePath: mEdit?.storagePath || '',
          order: Number(mOrder) || 0,
          isVisible: mVis,
        },
        !mEdit,
      );
      setMOpen(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save material.');
    } finally {
      setSaving(false);
    }
  };

  const openNewVideo = () => {
    setVEdit(null);
    setVTitle('');
    setVDesc('');
    setVSubject('');
    setVUrl('');
    setVThumb('');
    setVDur('');
    setVFree(true);
    setVOrder(String(videos.length));
    setVVis(true);
    setError('');
    setVOpen(true);
  };

  const openEditVideo = (v: VideoClass) => {
    setVEdit(v);
    setVTitle(v.title);
    setVDesc(v.description);
    setVSubject(v.subject);
    setVUrl(v.youtubeUrl);
    setVThumb(v.thumbnail);
    setVDur(v.durationLabel);
    setVFree(v.isFree);
    setVOrder(String(v.order));
    setVVis(v.isVisible);
    setError('');
    setVOpen(true);
  };

  const handleSaveVideo = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await saveVideoClass(
        {
          id: vEdit?.id,
          title: vTitle,
          description: vDesc,
          subject: vSubject,
          youtubeUrl: vUrl,
          thumbnail: vThumb || getYouTubeThumbnailUrl(vUrl),
          durationLabel: vDur,
          isFree: vFree,
          order: Number(vOrder) || 0,
          isVisible: vVis,
        },
        !vEdit,
      );
      setVOpen(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save video class.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Library, PDFs &amp; YouTube</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Organize subjects, categories, folders, subfolders, PDFs, notes, external links, and YouTube classes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (subTab === 'folders') openNewFolder();
            else if (subTab === 'materials') openNewMaterial();
            else openNewVideo();
          }}
          className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {subTab === 'folders' ? 'Add Folder' : subTab === 'materials' ? 'Add PDF / Material' : 'Add YouTube Class'}
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit overflow-x-auto">
        {(
          [
            { id: 'folders', label: `Folders (${folders.length})`, icon: Folder },
            { id: 'materials', label: `PDFs & Links (${materials.length})`, icon: FileText },
            { id: 'videos', label: `YouTube (${videos.length})`, icon: Video },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                subTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">{error}</div>}

      {subTab === 'folders' ? (
        folders.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            No subjects, categories, or folders created yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {folders.map((f) => (
              <div key={f.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                    <SafeImage src={f.thumbnail} alt={f.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 capitalize">
                      {f.kind} · {f.parentId ? `Inside ${folderMap.get(f.parentId)?.name || f.parentId}` : 'Top Level'} ·{' '}
                      {f.isVisible ? 'Visible' : 'Hidden'}
                    </div>
                    <div className="text-base font-bold text-slate-900 truncate">{f.name}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => openEditFolder(f)} className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteStudyFolder(f.id);
                      await onChanged();
                    }}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                    aria-label={`Delete ${f.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : subTab === 'materials' ? (
        materials.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            No PDFs, notes, or external links added yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {materials.map((m) => (
              <div key={m.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 uppercase">
                    {m.type} · {m.isFree ? 'Free' : 'Paid'} ·{' '}
                    {m.folderId ? folderMap.get(m.folderId)?.name || m.folderId : m.subject || 'General'} ·{' '}
                    {m.isVisible ? 'Visible' : 'Hidden'}
                  </div>
                  <div className="text-base font-bold text-slate-900 truncate">{m.title}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{m.url}</div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {m.type !== 'link' && (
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
                  )}
                  <button type="button" onClick={() => openEditMaterial(m)} className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteStudyMaterial(m.id);
                      await onChanged();
                    }}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                    aria-label={`Delete ${m.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : videos.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          No YouTube classes added yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {videos.map((v) => (
            <div key={v.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
              <div className="h-40 w-full bg-slate-100">
                <SafeImage
                  src={v.thumbnail || getYouTubeThumbnailUrl(v.youtubeUrl)}
                  alt={v.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <div className="text-xs text-slate-500 mb-1">
                  {v.subject || 'Class'} · {v.durationLabel || 'Video'} · {v.isVisible ? 'Visible' : 'Hidden'}
                </div>
                <div className="text-sm font-bold text-slate-900 line-clamp-2 flex-1">{v.title}</div>
                <div className="flex items-center justify-end gap-1.5 pt-3 mt-3 border-t border-slate-100">
                  <button type="button" onClick={() => openEditVideo(v)} className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteVideoClass(v.id);
                      await onChanged();
                    }}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                    aria-label={`Delete ${v.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Folder Modal */}
      {fOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveFolder} className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{fEdit ? 'Edit Folder' : 'Add Subject / Folder'}</h2>
              <button type="button" onClick={() => setFOpen(false)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <ImageUploadField label="Folder Thumbnail (optional)" value={fThumb} onChange={setFThumb} folder="folders" />
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Name *</label>
              <input type="text" required maxLength={120} value={fName} onChange={(e) => setFName(e.target.value)} placeholder="e.g. Indian Polity" className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Type</label>
                <select value={fKind} onChange={(e) => setFKind(e.target.value as FolderKind)} className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm">
                  <option value="subject">Subject</option>
                  <option value="category">Category</option>
                  <option value="folder">Folder / Subfolder</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Parent Folder</label>
                <select value={fParent} onChange={(e) => setFParent(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm">
                  <option value="">None (Top Level)</option>
                  {folders.filter((f) => f.id !== fEdit?.id).map((f) => (
                    <option key={f.id} value={f.id}>{folderLabel(f)}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description</label>
              <input type="text" maxLength={600} value={fDesc} onChange={(e) => setFDesc(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Order</label>
                <input type="number" value={fOrder} onChange={(e) => setFOrder(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums" />
              </div>
              <label className="inline-flex items-center gap-2 text-sm font-medium mt-5 cursor-pointer">
                <input type="checkbox" checked={fVis} onChange={(e) => setFVis(e.target.checked)} className="w-4 h-4 rounded" />
                Visible
              </label>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setFOpen(false)} className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[44px] px-6 rounded-xl bg-blue-900 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Material Modal */}
      {mOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveMaterial} className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{mEdit ? 'Edit Material' : 'Add PDF / Notes / Link'}</h2>
              <button type="button" onClick={() => setMOpen(false)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <ImageUploadField label="Cover Thumbnail (optional)" value={mThumb} onChange={setMThumb} folder="materials" />
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Title *</label>
              <input type="text" required maxLength={160} value={mTitle} onChange={(e) => setMTitle(e.target.value)} placeholder="e.g. Modern History Revision PDF" className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">Google Drive PDF / Resource URL *</label>
                {getDrivePdfViewUrl(mUrl) && (
                  <a
                    href={getDrivePdfViewUrl(mUrl) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-blue-900 hover:underline inline-flex items-center gap-1"
                  >
                    Test Link
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <input type="url" required maxLength={1200} value={mUrl} onChange={(e) => setMUrl(e.target.value)} placeholder="https://drive.google.com/file/d/…/view?usp=sharing" className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm" />
              {isGoogleDriveUrl(mUrl) ? (
                <p className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Google Drive link detected — students can preview &amp; download safely.
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Set Google Drive sharing to &ldquo;Anyone with the link → Viewer&rdquo; before pasting.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Type</label>
                <select value={mType} onChange={(e) => setMType(e.target.value as MaterialType)} className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm">
                  <option value="pdf">PDF</option>
                  <option value="notes">Notes</option>
                  <option value="link">External Link</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Folder</label>
                <select value={mFolder} onChange={(e) => setMFolder(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm">
                  <option value="">General (Unfiled)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>{folderLabel(f)}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Subject</label>
                <input type="text" maxLength={80} value={mSubject} onChange={(e) => setMSubject(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Order</label>
                <input type="number" value={mOrder} onChange={(e) => setMOrder(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description</label>
              <input type="text" maxLength={800} value={mDesc} onChange={(e) => setMDesc(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="flex items-center gap-6">
              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer"><input type="checkbox" checked={mFree} onChange={(e) => setMFree(e.target.checked)} className="w-4 h-4 rounded" />Free Material</label>
              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer"><input type="checkbox" checked={mVis} onChange={(e) => setMVis(e.target.checked)} className="w-4 h-4 rounded" />Visible</label>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setMOpen(false)} className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[44px] px-6 rounded-xl bg-blue-900 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Video Modal */}
      {vOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveVideo} className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{vEdit ? 'Edit YouTube Class' : 'Add YouTube Class'}</h2>
              <button type="button" onClick={() => setVOpen(false)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">YouTube Video / Playlist URL *</label>
              <input type="url" required maxLength={600} value={vUrl} onChange={(e) => setVUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <ImageUploadField label="Custom Thumbnail (auto-filled from YouTube if blank)" value={vThumb} onChange={setVThumb} folder="videos" />
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Class Title *</label>
              <input type="text" required maxLength={160} value={vTitle} onChange={(e) => setVTitle(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Subject</label>
                <input type="text" maxLength={80} value={vSubject} onChange={(e) => setVSubject(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Duration</label>
                <input type="text" maxLength={60} value={vDur} onChange={(e) => setVDur(e.target.value)} placeholder="45 min" className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description</label>
              <input type="text" maxLength={800} value={vDesc} onChange={(e) => setVDesc(e.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="flex items-center gap-6">
              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer"><input type="checkbox" checked={vFree} onChange={(e) => setVFree(e.target.checked)} className="w-4 h-4 rounded" />Free Class</label>
              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer"><input type="checkbox" checked={vVis} onChange={(e) => setVVis(e.target.checked)} className="w-4 h-4 rounded" />Visible</label>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setVOpen(false)} className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="min-h-[44px] px-6 rounded-xl bg-blue-900 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">{saving ? 'Saving…' : 'Save Class'}</button>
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
