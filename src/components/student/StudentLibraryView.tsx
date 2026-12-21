import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Folder,
  GraduationCap,
  Lock,
  PlayCircle,
  Video,
} from 'lucide-react';
import { getDrivePdfViewUrl } from '../../lib/driveLinks';
import { getYouTubeThumbnailUrl, isSafeExternalUrl } from '../../lib/sanitize';
import { SafeImage } from '../SafeImage';
import type {
  CourseItem,
  EntitlementRecord,
  StudyFolder,
  StudyMaterial,
  TestDocument,
  TestSeries,
  VideoClass,
} from '../../types';

interface StudentLibraryViewProps {
  folders: StudyFolder[];
  materials: StudyMaterial[];
  videos: VideoClass[];
  courses: CourseItem[];
  series: TestSeries[];
  tests: TestDocument[];
  entitlements: EntitlementRecord[];
  unlockedNoteIds: Set<string>;
  pendingNoteIds: Set<string>;
  onOpenSeries: (seriesId: string) => void;
  onOpenFreeNote: (material: StudyMaterial) => void;
  onOpenPaidNote: (material: StudyMaterial) => void;
  onBuyNote: (material: StudyMaterial) => void;
  initialFolderId?: string;
  initialSubTab?: 'purchased' | 'folders' | 'videos';
  primaryColor: string;
}

export function StudentLibraryView({
  folders,
  materials,
  videos,
  courses,
  series,
  tests,
  entitlements,
  unlockedNoteIds,
  pendingNoteIds,
  onOpenSeries,
  onOpenFreeNote,
  onOpenPaidNote,
  onBuyNote,
  initialFolderId = '',
  initialSubTab = 'purchased',
  primaryColor,
}: StudentLibraryViewProps) {
  const [subTab, setSubTab] = useState<'purchased' | 'folders' | 'videos'>(
    initialFolderId ? 'folders' : initialSubTab,
  );
  const [activeFolderId, setActiveFolderId] = useState(initialFolderId);

  useEffect(() => {
    if (initialFolderId) {
      setActiveFolderId(initialFolderId);
      setSubTab('folders');
    } else if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialFolderId, initialSubTab]);

  // Deduplicate strictly by itemType + itemId so duplicate rows can never appear
  const uniqueEntitlements = useMemo(() => {
    const map = new Map<string, EntitlementRecord>();
    entitlements.forEach((e) => {
      const key = `${e.itemType}__${e.itemId}`;
      if (!map.has(key)) map.set(key, e);
    });
    return Array.from(map.values());
  }, [entitlements]);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);
  const materialMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);

  const purchasedCourses = useMemo(
    () => uniqueEntitlements.filter((e) => e.itemType === 'course'),
    [uniqueEntitlements],
  );
  const purchasedSeries = useMemo(
    () => uniqueEntitlements.filter((e) => e.itemType === 'series'),
    [uniqueEntitlements],
  );
  const purchasedNotes = useMemo(
    () => uniqueEntitlements.filter((e) => e.itemType === 'note'),
    [uniqueEntitlements],
  );

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const breadcrumbs = useMemo(() => {
    const chain: StudyFolder[] = [];
    let current = activeFolderId ? folderMap.get(activeFolderId) : undefined;
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      chain.unshift(current);
      current = current.parentId ? folderMap.get(current.parentId) : undefined;
    }
    return chain;
  }, [activeFolderId, folderMap]);

  const childFolders = useMemo(
    () => folders.filter((f) => (f.parentId || '') === activeFolderId),
    [folders, activeFolderId],
  );

  const folderMaterials = useMemo(() => {
    if (!activeFolderId) {
      return materials.filter((m) => !m.folderId);
    }
    return materials.filter((m) => m.folderId === activeFolderId);
  }, [materials, activeFolderId]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">My Library &amp; Study Material</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            आपके खरीदे गए Courses, Test Series, Paid Notes, और Free Study Material एक जगह।
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab('purchased')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              subTab === 'purchased' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
            My Purchases ({uniqueEntitlements.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('folders')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              subTab === 'folders' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Folder className="w-3.5 h-3.5" />
            PDFs &amp; Notes
          </button>
          <button
            type="button"
            onClick={() => setSubTab('videos')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              subTab === 'videos' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            YouTube Classes
          </button>
        </div>
      </div>

      {subTab === 'purchased' ? (
        uniqueEntitlements.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
            <BookOpen className="w-9 h-9 text-slate-400 mx-auto" />
            <h2 className="text-base font-bold text-slate-900">अभी कोई खरीदा हुआ Course या Test Series नहीं है</h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              केवल Admin द्वारा Approved किए गए Payments ही आपकी My Library में स्वतः जुड़ते हैं। Pending या Rejected payments पर एक्सेस नहीं मिलता।
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Purchased Courses */}
            {purchasedCourses.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5" style={{ color: primaryColor }} />
                  <h2 className="text-lg font-bold text-slate-900">
                    My Courses ({purchasedCourses.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {purchasedCourses.map((ent) => {
                    const course = courseMap.get(ent.itemId);
                    const courseLink = course ? isSafeExternalUrl(course.externalLink) : null;
                    const title = course?.title || ent.itemTitle || 'Course';
                    return (
                      <div
                        key={ent.id}
                        className="bg-white border border-emerald-200 rounded-2xl overflow-hidden flex flex-col shadow-xs"
                      >
                        <div className="h-40 w-full bg-slate-100">
                          <SafeImage
                            src={course?.thumbnail}
                            alt={title}
                            fallbackTitle={title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approved · Course Unlocked
                          </div>
                          <h3 className="text-base font-bold text-slate-900">{title}</h3>
                          {course?.description && (
                            <p className="text-xs text-slate-600 mt-1 line-clamp-2 flex-1">
                              {course.description}
                            </p>
                          )}
                          <div className="pt-4 mt-auto">
                            {courseLink ? (
                              <a
                                href={courseLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                Open Course
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            ) : (
                              <div className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Enrolled &amp; Active
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Purchased Test Series */}
            {purchasedSeries.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5" style={{ color: primaryColor }} />
                  <h2 className="text-lg font-bold text-slate-900">
                    My Test Series ({purchasedSeries.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {purchasedSeries.map((ent) => {
                    const s = seriesMap.get(ent.itemId);
                    const title = s?.name || ent.itemTitle || 'Test Series';
                    const testCount = tests.filter((t) => t.seriesId === ent.itemId).length;
                    return (
                      <div
                        key={ent.id}
                        className="bg-white border border-emerald-200 rounded-2xl overflow-hidden flex flex-col shadow-xs"
                      >
                        <div className="h-40 w-full bg-slate-100">
                          <SafeImage
                            src={s?.thumbnail}
                            alt={title}
                            fallbackTitle={title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approved · {testCount} Test{testCount === 1 ? '' : 's'}
                          </div>
                          <h3 className="text-base font-bold text-slate-900">{title}</h3>
                          {s?.description && (
                            <p className="text-xs text-slate-600 mt-1 line-clamp-2 flex-1">
                              {s.description}
                            </p>
                          )}
                          <div className="pt-4 mt-auto">
                            <button
                              type="button"
                              onClick={() => onOpenSeries(ent.itemId)}
                              disabled={!s}
                              className="w-full min-h-[42px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                              style={{ backgroundColor: primaryColor }}
                            >
                              Open Test Series
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Purchased Paid Notes */}
            {purchasedNotes.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-700" />
                  <h2 className="text-lg font-bold text-slate-900">
                    My Paid Notes ({purchasedNotes.length})
                  </h2>
                </div>
                <div className="divide-y divide-slate-200 bg-white border border-emerald-200 rounded-2xl overflow-hidden">
                  {purchasedNotes.map((ent) => {
                    const note = materialMap.get(ent.itemId);
                    const title = note?.title || ent.itemTitle || 'Study Note';
                    return (
                      <div
                        key={ent.id}
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5 text-emerald-700" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approved · PDF Note
                              {note?.subject ? ` · ${note.subject}` : ''}
                            </div>
                            <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                              {title}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!note}
                          onClick={() => note && onOpenPaidNote(note)}
                          className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                        >
                          Open Note
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )
      ) : subTab === 'folders' ? (
        <div className="space-y-6">
          {/* Breadcrumb navigation */}
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <button
              type="button"
              onClick={() => setActiveFolderId('')}
              className={`font-semibold cursor-pointer ${
                activeFolderId === '' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              All Subjects
            </button>
            {breadcrumbs.map((crumb) => (
              <div key={crumb.id} className="flex items-center gap-1.5">
                <ChevronRight className="w-4 h-4 text-slate-400" />
                <button
                  type="button"
                  onClick={() => setActiveFolderId(crumb.id)}
                  className={`font-semibold cursor-pointer ${
                    crumb.id === activeFolderId ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {crumb.name}
                </button>
              </div>
            ))}
          </div>

          {childFolders.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {childFolders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFolderId(f.id)}
                  className="text-left bg-white border border-slate-200 hover:border-slate-400 rounded-2xl overflow-hidden transition-colors cursor-pointer group flex flex-col"
                >
                  {f.thumbnail ? (
                    <div className="h-28 w-full bg-slate-100">
                      <SafeImage src={f.thumbnail} alt={f.name} className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="h-24 w-full bg-slate-50 flex items-center justify-center border-b border-slate-100">
                      <Folder className="w-8 h-8" style={{ color: primaryColor }} />
                    </div>
                  )}
                  <div className="p-4">
                    <div className="text-[11px] text-slate-500 capitalize mb-0.5">{f.kind}</div>
                    <div className="text-sm font-bold text-slate-900 line-clamp-2">{f.name}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {folderMaterials.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-base font-bold text-slate-900">PDFs, Notes &amp; Links</h2>
              <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                {folderMaterials.map((m) => {
                  const isUnlocked = m.isFree || unlockedNoteIds.has(m.id);
                  const isPending = !isUnlocked && pendingNoteIds.has(m.id);
                  const safeUrl = m.isFree ? isSafeExternalUrl(m.url) : null;

                  return (
                    <div
                      key={m.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                          {isUnlocked ? (
                            <FileText className="w-5 h-5" style={{ color: primaryColor }} />
                          ) : (
                            <Lock className="w-5 h-5 text-amber-700" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs text-slate-500 uppercase">
                            {m.type} ·{' '}
                            <span className={m.isFree ? 'text-emerald-700 font-semibold' : isUnlocked ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                              {m.isFree
                                ? 'Free'
                                : isUnlocked
                                  ? 'Purchased'
                                  : `Paid · ₹${m.price ?? 0}`}
                            </span>
                            {m.subject ? ` · ${m.subject}` : ''}
                            {m.topic ? ` · ${m.topic}` : ''}
                          </div>
                          <div className="text-sm sm:text-base font-bold text-slate-900">{m.title}</div>
                          {m.description && (
                            <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{m.description}</p>
                          )}
                        </div>
                      </div>

                      {m.isFree ? (
                        m.type === 'link' ? (
                          safeUrl && (
                            <a
                              href={getDrivePdfViewUrl(safeUrl) || safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[42px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                              style={{ backgroundColor: primaryColor }}
                            >
                              Open Link
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )
                        ) : (
                          safeUrl && (
                            <button
                              type="button"
                              onClick={() => onOpenFreeNote(m)}
                              className="min-h-[42px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                              style={{ backgroundColor: primaryColor }}
                            >
                              Open PDF
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )
                        )
                      ) : isUnlocked ? (
                        <button
                          type="button"
                          onClick={() => onOpenPaidNote(m)}
                          className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Open Note
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      ) : isPending ? (
                        <span className="min-h-[40px] px-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0">
                          <Clock className="w-3.5 h-3.5" />
                          Pending Verification
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onBuyNote(m)}
                          className="min-h-[42px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Unlock · ₹{m.price ?? 0}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {childFolders.length === 0 && folderMaterials.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
              No folders or study materials published in this section yet.
            </div>
          )}
        </div>
      ) : videos.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          No YouTube classes published yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {videos.map((v) => {
            const safeUrl = isSafeExternalUrl(v.youtubeUrl);
            const thumb = v.thumbnail || getYouTubeThumbnailUrl(v.youtubeUrl);
            return (
              <div
                key={v.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative h-44 bg-slate-900">
                  <SafeImage src={thumb} alt={v.title} fallbackTitle={v.title} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                    <PlayCircle className="w-12 h-12 text-white drop-shadow" />
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <div className="text-xs text-slate-500 mb-1">
                    {v.subject || 'Class'}
                    {v.durationLabel ? ` · ${v.durationLabel}` : ''}
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 line-clamp-2 flex-1">
                    {v.title}
                  </h3>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 min-h-[40px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      style={{ backgroundColor: primaryColor }}
                    >
                      Watch on YouTube
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
