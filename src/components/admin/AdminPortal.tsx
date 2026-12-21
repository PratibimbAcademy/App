import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bell,
  BookOpen,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Image as ImageIcon,
  IndianRupee,
  LayoutDashboard,
  LayoutList,
  LogOut,
  NotebookPen,
  Palette,
  Pencil,
  Plus,
  Share2,
  Table2,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  fetchAppSettings,
  fetchBanners,
  fetchCourses,
  fetchHomeSections,
  fetchStudyFolders,
  fetchStudyMaterials,
  fetchVideoClasses,
} from '../../lib/cmsService';
import {
  ACADEMY_NAME,
  DEFAULT_APP_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  SERIES_THUMBNAIL_PRESETS,
} from '../../lib/constants';
import {
  fetchAllPaymentsForAdmin,
  fetchPaymentSettings,
} from '../../lib/paymentService';
import {
  deleteTestDocument,
  deleteTestSeries,
  fetchAllAttemptsForAdmin,
  fetchAllStudents,
  fetchRankingsForTest,
  fetchTestSeries,
  fetchTests,
  formatReadableDate,
  reorderTestsBatch,
  saveTestDocument,
  saveTestSeries,
  toggleTestPublish,
} from '../../lib/firestoreService';
import { activeFirebaseProjectId, activeFirestoreDatabaseId } from '../../lib/firebase';
import { formatClock, formatDuration } from '../../lib/sanitize';
import { RichText } from '../RichText';
import { SafeImage } from '../SafeImage';
import { AdminBannersTab } from './AdminBannersTab';
import { AdminBrandingTab } from './AdminBrandingTab';
import { AdminCoursesTab } from './AdminCoursesTab';
import { AdminExportsTab } from './AdminExportsTab';
import { AdminLayoutTab } from './AdminLayoutTab';
import { AdminLibraryTab } from './AdminLibraryTab';
import { AdminLogin } from './AdminLogin';
import { AdminNotesTab } from './AdminNotesTab';
import { AdminNotificationsTab } from './AdminNotificationsTab';
import { AdminPaymentsTab } from './AdminPaymentsTab';
import { AdminReportsTab } from './AdminReportsTab';
import { AdminSheetsSyncTab } from './AdminSheetsSyncTab';
import { autoNotifyNewTest } from '../../lib/notificationService';
import { ImageUploadField } from './ImageUploadField';
import { SharePromoteModal } from './SharePromoteModal';
import { TestEditorModal } from './TestEditorModal';
import type { PromotionItem } from '../../lib/promotionService';
import type {
  AdminTab,
  AppSettings,
  AttemptMode,
  CourseItem,
  HomeBanner,
  HomeSection,
  PaymentRecord,
  PaymentSettings,
  RankingEntry,
  StudyFolder,
  StudyMaterial,
  TestAttempt,
  TestDocument,
  TestSeries,
  UserProfile,
  VideoClass,
} from '../../types';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function AdminPortal() {
  const { authReady, user, isAdmin, signOut } = useAuth();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [seriesList, setSeriesList] = useState<TestSeries[]>([]);
  const [testsList, setTestsList] = useState<TestDocument[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [attempts, setAttempts] = useState<TestAttempt[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_APP_SETTINGS });
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [sections, setSections] = useState<HomeSection[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [folders, setFolders] = useState<StudyFolder[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [videos, setVideos] = useState<VideoClass[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>({ ...DEFAULT_PAYMENT_SETTINGS });
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerError, setBannerError] = useState('');

  // Series modal state
  const [seriesModalOpen, setSeriesModalOpen] = useState(false);
  const [editingSeries, setEditingSeries] = useState<TestSeries | null>(null);
  const [sId, setSId] = useState('');
  const [sName, setSName] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sThumb, setSThumb] = useState<string>(SERIES_THUMBNAIL_PRESETS[0].url);
  const [sIsFree, setSIsFree] = useState(true);
  const [sPrice, setSPrice] = useState('0');
  const [sCategory, setSCategory] = useState('UPSC / State PCS');
  const [sOrder, setSOrder] = useState('0');
  const [sPublished, setSPublished] = useState(true);
  const [sSaving, setSSaving] = useState(false);

  // Tests filter & modal state
  const [selectedSeriesFilter, setSelectedSeriesFilter] = useState<string>('all');
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [editingTest, setEditingTest] = useState<TestDocument | null>(null);
  const [previewTest, setPreviewTest] = useState<TestDocument | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'series' | 'test'; id: string; label: string } | null>(null);
  const [promoteItem, setPromoteItem] = useState<PromotionItem | null>(null);

  // Rankings viewer state
  const [rankTestId, setRankTestId] = useState<string>('');
  const [rankMode, setRankMode] = useState<AttemptMode>('live');
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [loadingRankings, setLoadingRankings] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setBannerError('');
    try {
      const [s, t, u, a, appSet, ban, sec, crs, fld, mat, vid, paySet, payList] = await Promise.all([
        fetchTestSeries(true),
        fetchTests({ includeUnpublished: true }),
        fetchAllStudents(),
        fetchAllAttemptsForAdmin(),
        fetchAppSettings(),
        fetchBanners(true).catch(() => []),
        fetchHomeSections(true).catch(() => []),
        fetchCourses(true).catch(() => []),
        fetchStudyFolders(true).catch(() => []),
        fetchStudyMaterials(true).catch(() => []),
        fetchVideoClasses(true).catch(() => []),
        fetchPaymentSettings(),
        fetchAllPaymentsForAdmin().catch(() => []),
      ]);
      setSeriesList(s);
      setTestsList(t);
      setStudents(u);
      setAttempts(a);
      setSettings(appSet);
      setBanners(ban);
      setSections(sec);
      setCourses(crs);
      setFolders(fld);
      setMaterials(mat);
      setVideos(vid);
      setPaymentSettings(paySet);
      setPayments(payList);
      if (t.length > 0 && !rankTestId) {
        setRankTestId(t[0].id);
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [rankTestId]);

  useEffect(() => {
    if (!authReady || !isAdmin) return;
    void loadAll();
  }, [authReady, isAdmin, loadAll]);

  useEffect(() => {
    if (!authReady || !isAdmin || tab !== 'rankings' || !rankTestId) return;
    let cancelled = false;
    setLoadingRankings(true);
    fetchRankingsForTest(rankTestId, rankMode)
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
  }, [authReady, isAdmin, tab, rankTestId, rankMode]);

  const seriesMap = useMemo(() => new Map(seriesList.map((s) => [s.id, s])), [seriesList]);

  const filteredTests = useMemo(() => {
    if (selectedSeriesFilter === 'all') return testsList;
    return testsList.filter((t) => t.seriesId === selectedSeriesFilter);
  }, [testsList, selectedSeriesFilter]);

  const attemptCountsByUser = useMemo(() => {
    const map = new Map<string, number>();
    attempts.forEach((a) => {
      map.set(a.userId, (map.get(a.userId) ?? 0) + 1);
    });
    return map;
  }, [attempts]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center text-sm text-slate-600">
        Verifying session…
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <AdminLogin />;
  }

  const openCreateSeries = () => {
    setEditingSeries(null);
    setSId('');
    setSName('');
    setSDesc('');
    setSThumb(SERIES_THUMBNAIL_PRESETS[0].url);
    setSIsFree(true);
    setSPrice('0');
    setSCategory('UPSC / State PCS');
    setSOrder(String(seriesList.length));
    setSPublished(true);
    setSeriesModalOpen(true);
  };

  const openEditSeries = (s: TestSeries) => {
    setEditingSeries(s);
    setSId(s.id);
    setSName(s.name);
    setSDesc(s.description);
    setSThumb(s.thumbnail || SERIES_THUMBNAIL_PRESETS[0].url);
    setSIsFree(s.isFree);
    setSPrice(String(s.price ?? 0));
    setSCategory(s.category || 'General');
    setSOrder(String(s.order ?? 0));
    setSPublished(s.isPublished !== false);
    setSeriesModalOpen(true);
  };

  const handleSaveSeries = async (e: FormEvent) => {
    e.preventDefault();
    setSSaving(true);
    setBannerError('');
    try {
      await saveTestSeries(
        {
          id: editingSeries ? editingSeries.id : sId.trim() || undefined,
          name: sName,
          description: sDesc,
          thumbnail: sThumb,
          isFree: sIsFree,
          price: Number(sPrice) || 0,
          category: sCategory,
          order: Number(sOrder) || 0,
          isPublished: sPublished,
        },
        !editingSeries,
      );
      setSeriesModalOpen(false);
      await loadAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to save series.');
    } finally {
      setSSaving(false);
    }
  };

  const handleMoveTest = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= filteredTests.length) return;
    const swapped = [...filteredTests];
    const [moved] = swapped.splice(index, 1);
    swapped.splice(targetIdx, 0, moved);
    const updates = swapped.map((t, idx) => ({ id: t.id, order: idx }));
    try {
      await reorderTestsBatch(updates);
      await loadAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to reorder tests.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'series') {
        await deleteTestSeries(deleteTarget.id);
      } else {
        await deleteTestDocument(deleteTarget.id);
      }
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Delete failed.');
      setDeleteTarget(null);
    }
  };

  const exportRankingsCsv = () => {
    const header = ['Rank', 'Student', 'Mode', 'Score', 'Max Score', 'Correct', 'Wrong', 'Unanswered', 'Accuracy %', 'Time Taken (sec)'];
    const rows = rankings.map((r, i) => [
      i + 1,
      `"${r.studentName.replace(/"/g, '""')}"`,
      r.attemptMode,
      r.score,
      r.maxScore,
      r.correct,
      r.wrong,
      r.unanswered,
      r.accuracy,
      r.timeTakenSec,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rankings_${rankTestId}_${rankMode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'payments', label: pendingPaymentsCount > 0 ? `Payments (${pendingPaymentsCount})` : 'Payments', icon: IndianRupee },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'branding', label: 'Branding & Links', icon: Palette },
    { id: 'banners', label: 'Banners', icon: ImageIcon },
    { id: 'layout', label: 'Home Layout', icon: LayoutList },
    { id: 'courses', label: 'Courses', icon: GraduationCap },
    { id: 'series', label: 'Test Series', icon: BookOpen },
    { id: 'tests', label: 'Tests & JSON', icon: FileText },
    { id: 'notes', label: 'Notes (PDF)', icon: NotebookPen },
    { id: 'library', label: 'Library & Video', icon: FolderOpen },
    { id: 'students', label: 'Students', icon: Users },
    { id: 'attempts', label: 'Attempts', icon: ClipboardList },
    { id: 'rankings', label: 'Rankings', icon: Trophy },
    { id: 'reports', label: 'Performance', icon: BarChart3 },
    { id: 'exports', label: 'CSV / Excel', icon: FileSpreadsheet },
    { id: 'sheets', label: 'Google Sheets', icon: Table2 },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-blue-950 text-white min-h-screen sticky top-0 h-screen p-5">
        <div className="pb-5 mb-5 border-b border-white/10">
          <div className="text-lg font-extrabold tracking-tight">{ACADEMY_NAME}</div>
          <div className="text-xs text-indigo-200 mt-0.5">Admin Console</div>
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                  active ? 'bg-white text-blue-950 font-semibold' : 'text-indigo-100 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-white/10 space-y-2">
          <div className="text-xs text-indigo-200 truncate">{user.email || user.uid}</div>
          <a
            href="#/"
            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-medium text-indigo-100 hover:bg-white/10 flex items-center gap-2"
          >
            Open Student App
          </a>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/20 flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Top Bar */}
      <div className="lg:hidden sticky top-0 z-30 bg-blue-950 text-white px-4 h-14 flex items-center justify-between gap-3">
        <div className="text-base font-extrabold truncate">{ACADEMY_NAME} Admin</div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="min-h-[40px] px-3 rounded-lg bg-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {/* Mobile Nav Scroller */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-3 py-2 overflow-x-auto flex items-center gap-1">
        {navItems.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl w-full">
        {bannerError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 break-words">
            {bannerError}
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center text-sm text-slate-500">Loading academy data…</div>
        ) : tab === 'overview' ? (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dashboard Overview</h1>
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  Project: {activeFirebaseProjectId} · DB: {activeFirestoreDatabaseId}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openCreateSeries}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Series
                </button>
                <button
                  type="button"
                  disabled={seriesList.length === 0}
                  onClick={() => {
                    setEditingTest(null);
                    setTestModalOpen(true);
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Test &amp; JSON
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="text-xs text-slate-500">Test Series</div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{seriesList.length}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="text-xs text-slate-500">Total Tests</div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{testsList.length}</div>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {testsList.filter((t) => t.isPublished).length} published
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="text-xs text-slate-500">Students</div>
                <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{students.length}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="text-xs text-slate-500">Test Attempts</div>
                <div className="text-2xl font-bold text-blue-900 tabular-nums mt-1">{attempts.length}</div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Recent Student Attempts</h2>
                <button
                  type="button"
                  onClick={() => setTab('attempts')}
                  className="text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                >
                  View All
                </button>
              </div>
              {attempts.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No student attempts recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-6 py-3 font-semibold">Student</th>
                        <th className="text-left px-4 py-3 font-semibold">Test</th>
                        <th className="text-left px-4 py-3 font-semibold">Mode</th>
                        <th className="text-right px-4 py-3 font-semibold">Score</th>
                        <th className="text-right px-6 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {attempts.slice(0, 8).map((att) => (
                        <tr key={att.id}>
                          <td className="px-6 py-3.5 font-medium text-slate-900">{att.studentName}</td>
                          <td className="px-4 py-3.5 text-slate-700">{att.testName}</td>
                          <td className="px-4 py-3.5 text-slate-600 capitalize">{att.attemptMode}</td>
                          <td className="px-4 py-3.5 text-right font-semibold text-blue-900">
                            {att.status === 'submitted' ? `${att.score}/${att.maxScore}` : '—'}
                          </td>
                          <td className="px-6 py-3.5 text-right capitalize text-xs font-semibold text-slate-600">
                            {att.status.replace('_', ' ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : tab === 'series' ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Test Series</h1>
                <p className="text-sm text-slate-600 mt-0.5">Manage series stored in <span className="font-mono text-xs">test_series</span>.</p>
              </div>
              <button
                type="button"
                onClick={openCreateSeries}
                className="min-h-[44px] px-5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Series
              </button>
            </div>

            {seriesList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
                No test series yet. Create your first series to begin adding tests.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {seriesList.map((s) => {
                  const testCount = testsList.filter((t) => t.seriesId === s.id).length;
                  return (
                    <div key={s.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                      <div className="h-40 w-full bg-slate-100 overflow-hidden">
                        <SafeImage src={s.thumbnail} alt={s.name} fallbackTitle={s.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="p-5 flex-1 flex flex-col">
                        <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                          <span className="font-mono">{s.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className={s.isFree ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                            {s.isFree ? 'Free' : `Paid · ₹${s.price ?? 0}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{testCount} tests</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{s.name}</h3>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2 flex-1">{s.description}</p>
                        <div className="space-y-2 pt-4 mt-4 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() =>
                              setPromoteItem({
                                itemType: 'series',
                                id: s.id,
                                title: s.name,
                                description: s.description,
                                isFree: s.isFree,
                                price: s.price,
                                thumbnail: s.thumbnail,
                                subject: s.category,
                                extraLabel: `${testCount} test${testCount === 1 ? '' : 's'} included`,
                              })
                            }
                            className="w-full min-h-[40px] px-3.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            Share / Promote
                          </button>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openEditSeries(s)}
                              className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSeriesFilter(s.id);
                                setTab('tests');
                              }}
                              className="min-h-[40px] px-3.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-900 hover:bg-slate-200 cursor-pointer"
                            >
                              Manage Tests
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'series', id: s.id, label: s.name })}
                              aria-label={`Delete ${s.name}`}
                              className="min-h-[40px] min-w-[40px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : tab === 'tests' ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Tests &amp; Question Uploader</h1>
                <p className="text-sm text-slate-600 mt-0.5">Paste JSON question arrays directly inside each test document.</p>
              </div>
              <button
                type="button"
                disabled={seriesList.length === 0}
                onClick={() => {
                  setEditingTest(null);
                  setTestModalOpen(true);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Test
              </button>
            </div>

            <div className="flex items-center gap-3">
              <label htmlFor="series-filter" className="text-xs font-semibold text-slate-600">
                Filter by Series:
              </label>
              <select
                id="series-filter"
                value={selectedSeriesFilter}
                onChange={(e) => setSelectedSeriesFilter(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="all">All Series ({testsList.length})</option>
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
              </select>
            </div>

            {filteredTests.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
                No tests found. Click “Create Test” to add one and upload its JSON questions.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                {filteredTests.map((t, idx) => (
                  <div key={t.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                        <span className="font-mono">{t.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{seriesMap.get(t.seriesId)?.name || t.seriesId}</span>
                        <span aria-hidden="true">·</span>
                        <span className={t.isPublished ? 'text-emerald-700 font-semibold' : 'text-slate-600 font-semibold'}>
                          {t.isPublished ? 'Published' : 'Draft / Unpublished'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{t.testType || 'practice'}</span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">{t.testName}</h3>
                      <p className="text-xs text-slate-600 mt-1 tabular-nums">
                        {t.questions.length} questions · {formatDuration(t.duration)} · +{t.marksPerQuestion ?? 1} / -{t.negativeMarks ?? 0}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveTest(idx, -1)}
                        aria-label="Move test up"
                        className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === filteredTests.length - 1}
                        onClick={() => void handleMoveTest(idx, 1)}
                        aria-label="Move test down"
                        className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTest(t)}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTest(t);
                          setTestModalOpen(true);
                        }}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const nextPublished = !t.isPublished;
                          await toggleTestPublish(t.id, nextPublished);
                          if (nextPublished) {
                            const parentSeries = seriesList.find((s) => s.id === t.seriesId);
                            void autoNotifyNewTest(t.testName, t.seriesId, parentSeries?.name);
                          }
                          await loadAll();
                        }}
                        className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          t.isPublished
                            ? 'bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {t.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {t.isPublished ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'test', id: t.id, label: t.testName })}
                        aria-label={`Delete ${t.testName}`}
                        className="min-h-[40px] min-w-[40px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : tab === 'students' ? (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Registered Students</h1>
              <p className="text-sm text-slate-600 mt-0.5 tabular-nums">{students.length} total student profile(s).</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              {students.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">No students registered yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-6 py-3 font-semibold">Name</th>
                        <th className="text-left px-4 py-3 font-semibold">Phone / Email</th>
                        <th className="text-left px-4 py-3 font-semibold">Exam Goal</th>
                        <th className="text-right px-4 py-3 font-semibold">Attempts</th>
                        <th className="text-right px-6 py-3 font-semibold">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {students.map((st) => (
                        <tr key={st.uid}>
                          <td className="px-6 py-3.5 font-medium text-slate-900">{st.name}</td>
                          <td className="px-4 py-3.5 text-slate-700 font-mono text-xs">
                            {st.phone || st.email || '—'}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">{st.examGoal || '—'}</td>
                          <td className="px-4 py-3.5 text-right font-semibold text-blue-900">
                            {attemptCountsByUser.get(st.uid) ?? 0}
                          </td>
                          <td className="px-6 py-3.5 text-right text-slate-500 text-xs">
                            {formatReadableDate(st.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : tab === 'attempts' ? (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Student Attempts &amp; Results</h1>
              <p className="text-sm text-slate-600 mt-0.5 tabular-nums">{attempts.length} recorded attempt(s).</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              {attempts.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">No attempts yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-6 py-3 font-semibold">Student</th>
                        <th className="text-left px-4 py-3 font-semibold">Test</th>
                        <th className="text-left px-4 py-3 font-semibold">Mode</th>
                        <th className="text-right px-4 py-3 font-semibold">Score</th>
                        <th className="text-right px-4 py-3 font-semibold">C / W / U</th>
                        <th className="text-right px-4 py-3 font-semibold">Accuracy</th>
                        <th className="text-right px-6 py-3 font-semibold">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {attempts.map((a) => (
                        <tr key={a.id}>
                          <td className="px-6 py-3.5 font-medium text-slate-900">{a.studentName}</td>
                          <td className="px-4 py-3.5 text-slate-700">{a.testName}</td>
                          <td className="px-4 py-3.5 capitalize text-slate-600">{a.attemptMode}</td>
                          <td className="px-4 py-3.5 text-right font-semibold text-blue-900">
                            {a.status === 'submitted' ? `${a.score}/${a.maxScore}` : 'In progress'}
                          </td>
                          <td className="px-4 py-3.5 text-right text-xs text-slate-600">
                            {a.status === 'submitted'
                              ? `${a.correct ?? 0} / ${a.wrong ?? 0} / ${a.unanswered ?? 0}`
                              : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-right text-slate-700">
                            {a.status === 'submitted' ? `${a.accuracy ?? 0}%` : '—'}
                          </td>
                          <td className="px-6 py-3.5 text-right text-xs text-slate-500">
                            {formatReadableDate(a.submittedAt || a.updatedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : tab === 'branding' ? (
          <AdminBrandingTab settings={settings} onSaved={loadAll} />
        ) : tab === 'banners' ? (
          <AdminBannersTab banners={banners} onChanged={loadAll} />
        ) : tab === 'layout' ? (
          <AdminLayoutTab sections={sections} onChanged={loadAll} />
        ) : tab === 'courses' ? (
          <AdminCoursesTab courses={courses} academyName={settings.academyName} onChanged={loadAll} />
        ) : tab === 'notes' ? (
          <AdminNotesTab folders={folders} materials={materials} academyName={settings.academyName} onChanged={loadAll} />
        ) : tab === 'payments' ? (
          <AdminPaymentsTab
            paymentSettings={paymentSettings}
            payments={payments}
            reviewerEmail={user.email || user.uid}
            onChanged={loadAll}
          />
        ) : tab === 'reports' ? (
          <AdminReportsTab
            students={students}
            series={seriesList}
            tests={testsList}
            attempts={attempts}
            payments={payments}
          />
        ) : tab === 'exports' ? (
          <AdminExportsTab
            students={students}
            series={seriesList}
            tests={testsList}
            attempts={attempts}
            payments={payments}
          />
        ) : tab === 'notifications' ? (
          <AdminNotificationsTab />
        ) : tab === 'sheets' ? (
          <AdminSheetsSyncTab />
        ) : tab === 'library' ? (
          <AdminLibraryTab
            folders={folders}
            materials={materials}
            videos={videos}
            academyName={settings.academyName}
            onChanged={loadAll}
          />
        ) : (
          /* Rankings Tab */
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Rankings Leaderboard</h1>
                <p className="text-sm text-slate-600 mt-0.5">Inspect separate Live Test and Later Attempt leaderboards.</p>
              </div>
              {rankings.length > 0 && (
                <button
                  type="button"
                  onClick={exportRankingsCsv}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <select
                value={rankTestId}
                onChange={(e) => setRankTestId(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm sm:min-w-[260px]"
              >
                {testsList.length === 0 && <option value="">No tests</option>}
                {testsList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.testName}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setRankMode('live')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    rankMode === 'live' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Live Test Ranking
                </button>
                <button
                  type="button"
                  onClick={() => setRankMode('later')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    rankMode === 'later' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Later Attempt Ranking
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              {loadingRankings ? (
                <div className="p-10 text-center text-sm text-slate-500">Loading rankings…</div>
              ) : rankings.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No {rankMode} submissions yet for this test.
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
                        <th className="text-right px-6 py-3 font-semibold">Time Taken</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {rankings.map((r, idx) => (
                        <tr key={r.id}>
                          <td className="px-6 py-3.5 font-bold text-slate-900">#{idx + 1}</td>
                          <td className="px-4 py-3.5 font-medium text-slate-900">{r.studentName}</td>
                          <td className="px-4 py-3.5 text-right font-bold text-blue-900">
                            {r.score} <span className="font-normal text-slate-400">/ {r.maxScore}</span>
                          </td>
                          <td className="px-4 py-3.5 text-right text-slate-700">{r.accuracy}%</td>
                          <td className="px-6 py-3.5 text-right font-mono text-xs text-slate-600">
                            {formatClock(r.timeTakenSec)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Series Create/Edit Modal */}
      {seriesModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveSeries}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingSeries ? `Edit Series: ${editingSeries.id}` : 'Create Test Series'}
              </h2>
              <button
                type="button"
                onClick={() => setSeriesModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Series Name *</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  placeholder="e.g. BPSC 70th Prelims Test Series"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Document ID (optional)</label>
                <input
                  type="text"
                  disabled={Boolean(editingSeries)}
                  value={sId}
                  onChange={(e) => setSId(e.target.value)}
                  placeholder="e.g. series001"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm font-mono disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Category</label>
                <input
                  type="text"
                  maxLength={60}
                  value={sCategory}
                  onChange={(e) => setSCategory(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description *</label>
              <textarea
                rows={3}
                required
                maxLength={1200}
                value={sDesc}
                onChange={(e) => setSDesc(e.target.value)}
                placeholder="Explain coverage, test schedule, and language support…"
                className="w-full p-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <ImageUploadField
              label="Series Thumbnail (JPG / PNG / WEBP or URL)"
              value={sThumb}
              onChange={setSThumb}
              folder="series"
              presets={SERIES_THUMBNAIL_PRESETS}
              placeholder="https://… or upload from mobile gallery"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Access Type</label>
                <select
                  value={sIsFree ? 'free' : 'paid'}
                  onChange={(e) => setSIsFree(e.target.value === 'free')}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="free">Free</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  disabled={sIsFree}
                  value={sIsFree ? '0' : sPrice}
                  onChange={(e) => setSPrice(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Order</label>
                <input
                  type="number"
                  value={sOrder}
                  onChange={(e) => setSOrder(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={sPublished}
                onChange={(e) => setSPublished(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              Visible to students
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSeriesModalOpen(false)}
                className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sSaving}
                className="min-h-[44px] px-6 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {sSaving ? 'Saving…' : 'Save Series'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Test Create/Edit Modal with Bulk JSON */}
      <TestEditorModal
        key={editingTest?.id || (testModalOpen ? 'new-open' : 'closed')}
        open={testModalOpen}
        initialTest={editingTest}
        seriesList={seriesList}
        defaultSeriesId={selectedSeriesFilter !== 'all' ? selectedSeriesFilter : undefined}
        onClose={() => setTestModalOpen(false)}
        onSave={async (payload, isNew) => {
          await saveTestDocument(payload, isNew);
          if (isNew && payload.isPublished) {
            const parentSeries = seriesList.find((s) => s.id === payload.seriesId);
            void autoNotifyNewTest(payload.testName, payload.seriesId, parentSeries?.name);
          }
          await loadAll();
        }}
      />

      {/* Full Test Question Preview Modal */}
      {previewTest && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{previewTest.testName}</h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {previewTest.questions.length} questions · {formatDuration(previewTest.duration)} · {previewTest.isPublished ? 'Published' : 'Unpublished Draft'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTest(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50">
              {previewTest.questions.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-500">No questions uploaded yet.</div>
              ) : (
                previewTest.questions.map((q, idx) => (
                  <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-bold text-slate-900">Q{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.module}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{q.language}</span>
                    </div>
                    <RichText html={q.question} className="text-sm text-slate-900 leading-relaxed" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.option.map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                            oIdx === q.answer
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-950 font-medium'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          <span className="font-bold shrink-0">{OPTION_LETTERS[oIdx] ?? oIdx + 1}.</span>
                          <RichText html={opt} className="flex-1" />
                        </div>
                      ))}
                    </div>
                    {q.solution && (
                      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                        <div className="font-semibold mb-1">Solution</div>
                        <RichText html={q.solution} />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Delete {deleteTarget.kind}?</h3>
            <p className="text-sm text-slate-600 mt-1">
              Are you sure you want to permanently delete <span className="font-semibold">{deleteTarget.label}</span>?
            </p>
            <div className="flex items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <SharePromoteModal
        item={promoteItem}
        academyName={settings.academyName}
        onClose={() => setPromoteItem(null)}
      />
    </div>
  );
}
