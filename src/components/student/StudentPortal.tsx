import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Folder,
  GraduationCap,
  Home,
  Library,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  PlayCircle,
  Search,
  Send,
  Trophy,
  User,
  Video,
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
  DEFAULT_APP_SETTINGS,
  DEFAULT_HOME_SECTIONS,
  DEFAULT_PAYMENT_SETTINGS,
} from '../../lib/constants';
import {
  createOrResumeAttempt,
  fetchTestSeries,
  fetchTests,
  fetchUserAttempts,
  formatReadableDate,
} from '../../lib/firestoreService';
import {
  getDrivePdfDownloadUrl,
  getDrivePdfPreviewUrl,
  getDrivePdfViewUrl,
  isGoogleDriveUrl,
} from '../../lib/driveLinks';
import {
  fetchMaterialSecretUrl,
  fetchMyEntitlements,
  fetchMyPayments,
  fetchPaymentSettings,
  subscribeMyEntitlements,
  subscribeMyPayments,
} from '../../lib/paymentService';
import {
  markAllNotificationsRead,
  markNotificationRead,
  sortNotificationsNewestFirst,
  subscribeBroadcastNotifications,
  subscribeForegroundPush,
  subscribeMyReadNotificationIds,
  subscribePersonalNotifications,
  type ForegroundPushPayload,
} from '../../lib/notificationService';
import {
  formatClock,
  formatDuration,
  getYouTubeThumbnailUrl,
  isSafeExternalUrl,
  safeHexColor,
} from '../../lib/sanitize';
import { SafeImage } from '../SafeImage';
import { BannerSlider } from './BannerSlider';
import { EmailVerificationGate } from './EmailVerificationGate';
import { LiveTestInterface } from './LiveTestInterface';
import { NotificationInboxModal } from './NotificationInboxModal';
import { PaymentCheckoutModal, type CheckoutTarget } from './PaymentCheckoutModal';
import { PhoneAuthModal } from './PhoneAuthModal';
import { ResultView } from './ResultView';
import { StudentLibraryView } from './StudentLibraryView';
import { StudentPerformanceView } from './StudentPerformanceView';
import { TestInstructions } from './TestInstructions';
import type {
  AppNotification,
  AppSettings,
  AttemptMode,
  CourseItem,
  EntitlementRecord,
  HomeBanner,
  HomeSection,
  PaymentRecord,
  PaymentSettings,
  StudentTab,
  StudyFolder,
  StudyMaterial,
  TestAttempt,
  TestDocument,
  TestSeries,
  VideoClass,
} from '../../types';

type StudentScreen =
  | { type: 'tabs' }
  | { type: 'series'; seriesId: string }
  | { type: 'instructions'; testId: string }
  | { type: 'exam'; testId: string; attempt: TestAttempt }
  | { type: 'result'; testId: string; attempt: TestAttempt };

export function StudentPortal() {
  const { authReady, user, profile, needsEmailVerification, saveProfile, signOut } = useAuth();

  const [activeTab, setActiveTab] = useState<StudentTab>('home');
  const [libraryJump, setLibraryJump] = useState<{
    folderId: string;
    subTab: 'purchased' | 'folders' | 'videos';
    key: number;
  }>({
    folderId: '',
    subTab: 'purchased',
    key: 0,
  });
  const [screen, setScreen] = useState<StudentScreen>({ type: 'tabs' });

  // Notification Inbox & FCM foreground push
  const [broadcastNotifs, setBroadcastNotifs] = useState<AppNotification[]>([]);
  const [personalNotifs, setPersonalNotifs] = useState<AppNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [pushToast, setPushToast] = useState<ForegroundPushPayload | null>(null);

  // Existing test platform data
  const [seriesList, setSeriesList] = useState<TestSeries[]>([]);
  const [testsList, setTestsList] = useState<TestDocument[]>([]);
  const [myAttempts, setMyAttempts] = useState<TestAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Dynamic CMS data
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_APP_SETTINGS });
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [sections, setSections] = useState<HomeSection[]>(DEFAULT_HOME_SECTIONS.map((s) => ({ ...s })));
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [folders, setFolders] = useState<StudyFolder[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [videos, setVideos] = useState<VideoClass[]>([]);

  // Payment & entitlement data
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>({
    ...DEFAULT_PAYMENT_SETTINGS,
  });
  const [myPayments, setMyPayments] = useState<PaymentRecord[]>([]);
  const [myEntitlements, setMyEntitlements] = useState<EntitlementRecord[]>([]);
  const [checkoutTarget, setCheckoutTarget] = useState<CheckoutTarget | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<CheckoutTarget | null>(null);
  const [openedNote, setOpenedNote] = useState<{ title: string; url: string } | null>(null);
  const [noteLoadingError, setNoteLoadingError] = useState('');
  const [myTestsSubTab, setMyTestsSubTab] = useState<'attempts' | 'report'>('attempts');
  const [highlightedCourseId, setHighlightedCourseId] = useState<string | null>(null);
  const deepLinkHandledRef = useRef(false);

  const [seriesFilter, setSeriesFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [testTab, setTestTab] = useState<'live' | 'upcoming' | 'completed' | 'free'>('live');
  const [searchQuery, setSearchQuery] = useState('');

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingTestId, setPendingTestId] = useState<string | null>(null);
  const [startingTest, setStartingTest] = useState(false);

  // Profile form state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editGoal, setEditGoal] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [s, t, appSet, ban, sec, crs, fld, mat, vid, paySet] = await Promise.all([
        fetchTestSeries(false),
        fetchTests({ includeUnpublished: false }),
        fetchAppSettings(),
        fetchBanners(false),
        fetchHomeSections(false),
        fetchCourses(false),
        fetchStudyFolders(false),
        fetchStudyMaterials(false),
        fetchVideoClasses(false),
        fetchPaymentSettings(),
      ]);
      setSeriesList(s);
      setTestsList(t);
      setSettings(appSet);
      setBanners(ban);
      setSections(sec);
      setCourses(crs);
      setFolders(fld);
      setMaterials(mat);
      setVideos(vid);
      setPaymentSettings(paySet);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load academy data from Firestore right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMyAttempts = useCallback(async () => {
    if (!user) {
      setMyAttempts([]);
      return;
    }
    try {
      const rows = await fetchUserAttempts(user.uid);
      setMyAttempts(rows);
    } catch {
      setMyAttempts([]);
    }
  }, [user]);

  const loadMyPurchases = useCallback(async () => {
    if (!user) {
      setMyPayments([]);
      setMyEntitlements([]);
      return;
    }
    const [pays, ents] = await Promise.all([
      fetchMyPayments(user.uid).catch(() => []),
      fetchMyEntitlements(user.uid).catch(() => []),
    ]);
    setMyPayments(pays);
    setMyEntitlements(ents);
  }, [user]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (!authReady || needsEmailVerification || !user) {
      if (!user) {
        setMyPayments([]);
        setMyEntitlements([]);
        setBroadcastNotifs([]);
        setPersonalNotifs([]);
        setReadNotifIds([]);
      }
      return;
    }
    void loadMyAttempts();
    // Initial fetch + live Firestore listeners so Admin approvals appear immediately in Dashboard & My Library
    void loadMyPurchases();
    const unsubPays = subscribeMyPayments(user.uid, (rows) => {
      setMyPayments(rows);
    });
    const unsubEnts = subscribeMyEntitlements(user.uid, (rows) => {
      setMyEntitlements(rows);
    });
    const unsubBroadcast = subscribeBroadcastNotifications(setBroadcastNotifs);
    const unsubPersonal = subscribePersonalNotifications(user.uid, setPersonalNotifs);
    const unsubReads = subscribeMyReadNotificationIds(user.uid, setReadNotifIds);
    const unsubPush = subscribeForegroundPush((payload) => {
      setPushToast(payload);
      window.setTimeout(() => {
        setPushToast((prev) => (prev === payload ? null : prev));
      }, 6500);
    });
    return () => {
      unsubPays();
      unsubEnts();
      unsubBroadcast();
      unsubPersonal();
      unsubReads();
      unsubPush();
    };
  }, [authReady, needsEmailVerification, user, loadMyAttempts, loadMyPurchases]);

  useEffect(() => {
    setEditName(profile?.name || '');
    setEditPhone(profile?.phone || user?.phoneNumber || '');
    setEditGoal(profile?.examGoal || '');
  }, [profile, user]);

  // Open exact Course, Test Series, or Notes item when landing from a shared promotion link
  useEffect(() => {
    if (loading || deepLinkHandledRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const kind = params.get('promote');
    const itemId = params.get('id')?.trim();
    if (!kind || !itemId) {
      deepLinkHandledRef.current = true;
      return;
    }

    if (kind === 'series') {
      const target = seriesList.find((s) => s.id === itemId);
      if (target) {
        deepLinkHandledRef.current = true;
        setScreen({ type: 'series', seriesId: target.id });
      }
    } else if (kind === 'course') {
      const target = courses.find((c) => c.id === itemId);
      if (target) {
        deepLinkHandledRef.current = true;
        setScreen({ type: 'tabs' });
        setActiveTab('home');
        setHighlightedCourseId(target.id);
        window.setTimeout(() => {
          const el =
            document.getElementById(`course-${target.id}`) ||
            document.getElementById('courses-section');
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
        window.setTimeout(() => setHighlightedCourseId(null), 4000);
      }
    } else if (kind === 'note') {
      const target = materials.find((m) => m.id === itemId);
      if (target) {
        deepLinkHandledRef.current = true;
        setLibraryJump((prev) => ({
          folderId: target.folderId || '',
          subTab: 'folders',
          key: prev.key + 1,
        }));
        setScreen({ type: 'tabs' });
        setActiveTab('library');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else {
      deepLinkHandledRef.current = true;
    }
  }, [loading, seriesList, courses, materials]);

  const primaryColor = safeHexColor(settings.primaryColor, '#1e3a8a');
  const accentColor = safeHexColor(settings.accentColor, '#0f766e');
  const academyName = settings.academyName || DEFAULT_APP_SETTINGS.academyName;

  const seriesMap = useMemo(() => new Map(seriesList.map((s) => [s.id, s])), [seriesList]);
  const testMap = useMemo(() => new Map(testsList.map((t) => [t.id, t])), [testsList]);
  const topFolders = useMemo(() => folders.filter((f) => !f.parentId), [folders]);

  const filteredSeries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seriesList.filter((s) => {
      if (seriesFilter === 'free' && !s.isFree) return false;
      if (seriesFilter === 'paid' && s.isFree) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        (s.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [seriesList, seriesFilter, searchQuery]);

  const filteredStatusTests = useMemo(() => {
    return testsList.filter((t) => {
      if (testTab === 'free') {
        const parent = seriesMap.get(t.seriesId);
        return Boolean(t.isFree || parent?.isFree);
      }
      if (testTab === 'live') return t.testType === 'live' || t.testType === 'practice';
      if (testTab === 'upcoming') return t.testType === 'upcoming';
      return t.testType === 'completed';
    });
  }, [testsList, testTab, seriesMap]);

  const attemptCountsByTest = useMemo(() => {
    const inProg = new Map<string, TestAttempt>();
    const submitted = new Map<string, TestAttempt>();
    myAttempts.forEach((a) => {
      if (a.status === 'in_progress' && !inProg.has(a.testId)) inProg.set(a.testId, a);
      if (a.status === 'submitted' && !submitted.has(a.testId)) submitted.set(a.testId, a);
    });
    return { inProg, submitted };
  }, [myAttempts]);

  const studentStats = useMemo(() => {
    const completed = myAttempts.filter((a) => a.status === 'submitted');
    const avgAcc =
      completed.length > 0
        ? Math.round(completed.reduce((sum, a) => sum + (a.accuracy ?? 0), 0) / completed.length)
        : 0;
    const bestScore = completed.reduce((max, a) => Math.max(max, a.score ?? 0), 0);
    return {
      completedCount: completed.length,
      inProgressCount: myAttempts.filter((a) => a.status === 'in_progress').length,
      avgAccuracy: avgAcc,
      bestScore,
    };
  }, [myAttempts]);

  const openLibrary = (
    folderId = '',
    subTab: 'purchased' | 'folders' | 'videos' = 'purchased',
  ) => {
    setLibraryJump((prev) => ({ folderId, subTab, key: prev.key + 1 }));
    setScreen({ type: 'tabs' });
    setActiveTab('library');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToElement = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const unlockedCourseIds = useMemo(
    () => new Set(myEntitlements.filter((e) => e.itemType === 'course').map((e) => e.itemId)),
    [myEntitlements],
  );
  const unlockedSeriesIds = useMemo(
    () => new Set(myEntitlements.filter((e) => e.itemType === 'series').map((e) => e.itemId)),
    [myEntitlements],
  );
  const unlockedNoteIds = useMemo(
    () => new Set(myEntitlements.filter((e) => e.itemType === 'note').map((e) => e.itemId)),
    [myEntitlements],
  );

  const visibleNotifications = useMemo(() => {
    const mergedMap = new Map<string, AppNotification>();
    for (const item of [...personalNotifs, ...broadcastNotifs]) {
      if (item.targetScope === 'personal' || item.targetType === 'all') {
        mergedMap.set(item.id, item);
        continue;
      }
      if (item.targetType === 'course' && item.targetId) {
        const course = courses.find((c) => c.id === item.targetId);
        if (course?.isFree || unlockedCourseIds.has(item.targetId)) {
          mergedMap.set(item.id, item);
        }
        continue;
      }
      if (item.targetType === 'series' && item.targetId) {
        const series = seriesList.find((s) => s.id === item.targetId);
        if (series?.isFree || unlockedSeriesIds.has(item.targetId)) {
          mergedMap.set(item.id, item);
        }
      }
    }
    return sortNotificationsNewestFirst(Array.from(mergedMap.values()));
  }, [personalNotifs, broadcastNotifs, courses, seriesList, unlockedCourseIds, unlockedSeriesIds]);

  const unreadNotificationCount = useMemo(() => {
    const readSet = new Set(readNotifIds);
    return visibleNotifications.filter((n) => !readSet.has(n.id)).length;
  }, [visibleNotifications, readNotifIds]);

  const pendingCourseIds = useMemo(
    () => new Set(myPayments.filter((p) => p.status === 'pending' && p.itemType === 'course').map((p) => p.itemId)),
    [myPayments],
  );
  const pendingSeriesIds = useMemo(
    () => new Set(myPayments.filter((p) => p.status === 'pending' && p.itemType === 'series').map((p) => p.itemId)),
    [myPayments],
  );
  const pendingNoteIds = useMemo(
    () => new Set(myPayments.filter((p) => p.status === 'pending' && p.itemType === 'note').map((p) => p.itemId)),
    [myPayments],
  );

  const openCheckout = (target: CheckoutTarget) => {
    if (!user) {
      setPendingCheckout(target);
      setAuthModalOpen(true);
      return;
    }
    setCheckoutTarget(target);
  };

  const handleOpenFreeNote = (material: StudyMaterial) => {
    setNoteLoadingError('');
    const safeUrl = isSafeExternalUrl(material.url);
    if (!safeUrl) {
      setNoteLoadingError('This PDF link is not available right now.');
      return;
    }
    setOpenedNote({ title: material.title, url: safeUrl });
  };

  const handleOpenPaidNote = async (material: StudyMaterial) => {
    setNoteLoadingError('');
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const secretUrl = await fetchMaterialSecretUrl(material.id);
    const safeUrl = isSafeExternalUrl(secretUrl);
    if (!safeUrl) {
      setNoteLoadingError('This note file is not available right now. Please contact support.');
      return;
    }
    setOpenedNote({ title: material.title, url: safeUrl });
  };

  const isTestLocked = (t: TestDocument): boolean => {
    const parent = seriesMap.get(t.seriesId);
    if (t.isFree || !parent || parent.isFree) return false;
    return !unlockedSeriesIds.has(parent.id);
  };

  const openInstructionsForTest = (testId: string) => {
    const test = testMap.get(testId);
    if (test && isTestLocked(test)) {
      const parent = seriesMap.get(test.seriesId);
      if (parent) {
        openCheckout({
          itemType: 'series',
          itemId: parent.id,
          itemTitle: parent.name,
          amount: parent.price ?? 0,
        });
      }
      return;
    }
    if (!user) {
      setPendingTestId(testId);
      setAuthModalOpen(true);
      return;
    }
    setScreen({ type: 'instructions', testId });
  };

  const handleStartExam = async (test: TestDocument, mode: AttemptMode) => {
    if (!user) {
      setPendingTestId(test.id);
      setAuthModalOpen(true);
      return;
    }
    setStartingTest(true);
    try {
      const attempt = await createOrResumeAttempt({
        userId: user.uid,
        studentName: profile?.name || user.displayName || user.phoneNumber || 'Student',
        test,
        attemptMode: mode,
      });
      setScreen({ type: 'exam', testId: test.id, attempt });
    } finally {
      setStartingTest(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileNotice('');
    try {
      await saveProfile(
        editName.trim() || 'Student',
        editGoal.trim(),
        editPhone.trim(),
      );
      setProfileNotice('प्रोफाइल सफलतापूर्वक सेव हो गई।');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'प्रोफाइल सेव नहीं हो सकी।');
    } finally {
      setProfileSaving(false);
    }
  };

  // Block Student Dashboard, Tests, Notes & Paid Content until Email/Password account is verified
  if (authReady && needsEmailVerification) {
    return (
      <EmailVerificationGate
        academyName={academyName}
        primaryColor={primaryColor}
        onVerified={() => {
          void loadMyAttempts();
          void loadMyPurchases();
          if (pendingCheckout) {
            setCheckoutTarget(pendingCheckout);
            setPendingCheckout(null);
          } else if (pendingTestId) {
            setScreen({ type: 'instructions', testId: pendingTestId });
            setPendingTestId(null);
          }
        }}
      />
    );
  }

  // Dedicated full-screen exam interface
  if (screen.type === 'exam') {
    const test = testMap.get(screen.testId);
    if (!test) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <button
            type="button"
            onClick={() => setScreen({ type: 'tabs' })}
            className="px-5 py-2.5 rounded-xl text-white text-sm font-semibold"
            style={{ backgroundColor: primaryColor }}
          >
            Back to Home
          </button>
        </div>
      );
    }
    return (
      <LiveTestInterface
        test={test}
        attempt={screen.attempt}
        onSubmitted={(submittedAttempt) => {
          void loadMyAttempts();
          setScreen({ type: 'result', testId: test.id, attempt: submittedAttempt });
        }}
        onExit={() => {
          void loadMyAttempts();
          setScreen({ type: 'tabs' });
          setActiveTab('my-tests');
        }}
      />
    );
  }

  // Dedicated instructions view
  if (screen.type === 'instructions') {
    const test = testMap.get(screen.testId);
    if (!test) return null;
    return (
      <div className="min-h-screen bg-[#F6F8FB]">
        <TestInstructions
          test={test}
          series={seriesMap.get(test.seriesId)}
          hasInProgress={attemptCountsByTest.inProg.has(test.id)}
          onBack={() => setScreen({ type: 'series', seriesId: test.seriesId })}
          onStart={(mode) => void handleStartExam(test, mode)}
          starting={startingTest}
        />
      </div>
    );
  }

  // Dedicated result view
  if (screen.type === 'result') {
    const test = testMap.get(screen.testId);
    if (!test) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-4">
          <p className="text-sm text-slate-600">This test is no longer available.</p>
          <button
            type="button"
            onClick={() => setScreen({ type: 'tabs' })}
            className="px-5 py-2.5 rounded-xl text-white text-sm font-semibold"
            style={{ backgroundColor: primaryColor }}
          >
            Back Home
          </button>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#F6F8FB]">
        <ResultView
          test={test}
          attempt={screen.attempt}
          currentUserId={user?.uid}
          onBack={() => {
            setScreen({ type: 'tabs' });
            setActiveTab('my-tests');
          }}
        />
      </div>
    );
  }

  const activeSeries = screen.type === 'series' ? seriesMap.get(screen.seriesId) : undefined;
  const activeSeriesTests =
    screen.type === 'series' ? testsList.filter((t) => t.seriesId === screen.seriesId) : [];

  const telegramHref = isSafeExternalUrl(settings.telegramUrl);
  const youtubeHref = isSafeExternalUrl(settings.youtubeChannelUrl);
  const whatsappHref = isSafeExternalUrl(settings.whatsappUrl);

  const renderHomeSection = (section: HomeSection) => {
    if (!section.isVisible) return null;

    switch (section.type) {
      case 'banners':
        return (
          <div key={section.id}>
            <BannerSlider
              banners={banners}
              settings={settings}
              primaryColor={primaryColor}
              accentColor={accentColor}
              isSignedIn={Boolean(user)}
              onExploreTests={() => scrollToElement('series-catalog')}
              onSignIn={() => setAuthModalOpen(true)}
            />
          </div>
        );

      case 'quick_actions': {
        const tiles = [
          {
            label: 'Test Series',
            icon: BookOpen,
            onClick: () => scrollToElement('series-catalog'),
          },
          {
            label: 'Courses',
            icon: GraduationCap,
            onClick: () => (courses.length > 0 ? scrollToElement('courses-section') : scrollToElement('series-catalog')),
          },
          {
            label: 'Free PDFs',
            icon: FileText,
            onClick: () => openLibrary('', 'folders'),
          },
          {
            label: 'YouTube',
            icon: Video,
            onClick: () => {
              if (videos.length > 0) openLibrary('', 'videos');
              else if (youtubeHref) window.open(youtubeHref, '_blank', 'noopener,noreferrer');
              else openLibrary('', 'videos');
            },
          },
          {
            label: 'Telegram',
            icon: Send,
            onClick: () => {
              if (telegramHref) window.open(telegramHref, '_blank', 'noopener,noreferrer');
              else scrollToElement('community-section');
            },
          },
          {
            label: 'My Tests',
            icon: Trophy,
            onClick: () => setActiveTab('my-tests'),
          },
        ];

        return (
          <section key={section.id} aria-label="Quick access">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {tiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={tile.onClick}
                    className="bg-white border border-slate-200 hover:border-slate-400 rounded-2xl p-3.5 sm:p-4 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer min-h-[84px]"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {tile.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      }

      case 'courses':
        if (courses.length === 0) return null;
        return (
          <section key={section.id} id="courses-section" className="space-y-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {section.title || 'Courses & Batches'}
              </h2>
              {section.subtitle && (
                <p className="text-sm text-slate-600 mt-0.5">{section.subtitle}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {courses.map((c) => {
                const link = isSafeExternalUrl(c.externalLink);
                const isUnlocked = c.isFree || unlockedCourseIds.has(c.id);
                const isPending = !isUnlocked && pendingCourseIds.has(c.id);
                return (
                  <div
                    key={c.id}
                    id={`course-${c.id}`}
                    className={`bg-white border rounded-2xl overflow-hidden flex flex-col transition-shadow ${
                      highlightedCourseId === c.id
                        ? 'border-blue-900 ring-2 ring-blue-900/30 shadow-lg'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="h-44 w-full bg-slate-100">
                      <SafeImage
                        src={c.thumbnail}
                        alt={c.title}
                        fallbackTitle={c.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                        <span className={c.isFree || isUnlocked ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                          {c.isFree ? 'Free' : isUnlocked ? 'Purchased' : `₹${c.price}`}
                        </span>
                        {c.durationLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{c.durationLabel}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 line-clamp-2">{c.title}</h3>
                      <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 flex-1 leading-relaxed">
                        {c.description}
                      </p>
                      {isUnlocked ? (
                        link ? (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-4 min-h-[42px] rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                            style={{ backgroundColor: primaryColor }}
                          >
                            Open Course
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : (
                          <div className="mt-4 min-h-[40px] rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold inline-flex items-center justify-center">
                            Access Unlocked
                          </div>
                        )
                      ) : isPending ? (
                        <div className="mt-4 min-h-[42px] rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Pending Verification
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openCheckout({
                              itemType: 'course',
                              itemId: c.id,
                              itemTitle: c.title,
                              amount: c.price ?? 0,
                            })
                          }
                          className="mt-4 min-h-[42px] rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Pay via UPI / QR · ₹{c.price ?? 0}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );

      case 'test_series':
        return (
          <div key={section.id} className="space-y-10">
            {/* Test Series Cards */}
            <section id="series-catalog" className="space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    {section.title || 'Test Series'}
                  </h2>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {section.subtitle || 'Structured programs covering free demo and full paid test packs.'}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search series…"
                      className="w-full sm:w-56 h-10 pl-9 pr-3.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'free', label: 'Free' },
                        { id: 'paid', label: 'Paid' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSeriesFilter(f.id)}
                        className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          seriesFilter === f.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="bg-white border border-slate-200 rounded-2xl overflow-hidden animate-pulse">
                      <div className="h-44 bg-slate-200" />
                      <div className="p-5 space-y-3">
                        <div className="h-4 bg-slate-200 rounded w-1/3" />
                        <div className="h-5 bg-slate-200 rounded w-3/4" />
                        <div className="h-4 bg-slate-100 rounded w-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredSeries.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                  <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-900">No test series available yet</h3>
                  <p className="text-sm text-slate-500 mt-1">
                    {searchQuery || seriesFilter !== 'all'
                      ? 'Try clearing your search or filter.'
                      : 'Published series in your Firestore test_series collection will appear here automatically.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredSeries.map((series) => {
                    const count = testsList.filter((t) => t.seriesId === series.id).length;
                    return (
                      <button
                        key={series.id}
                        type="button"
                        onClick={() => setScreen({ type: 'series', seriesId: series.id })}
                        className="group text-left bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-slate-400 transition-colors flex flex-col cursor-pointer"
                      >
                        <div className="h-44 w-full overflow-hidden bg-slate-100">
                          <SafeImage
                            src={series.thumbnail}
                            alt={series.name}
                            fallbackTitle={series.name}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                            <span className={series.isFree ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                              {series.isFree ? 'Free' : `Paid${series.price ? ` · ₹${series.price}` : ''}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{count} tests</span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900 line-clamp-2">
                            {series.name}
                          </h3>
                          <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 flex-1 leading-relaxed">
                            {series.description}
                          </p>
                          <div
                            className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold"
                            style={{ color: primaryColor }}
                          >
                            <span>View Tests</span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Scheduled & Demo Tests */}
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                  Scheduled &amp; Demo Tests
                </h2>

                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
                  {(
                    [
                      { id: 'live', label: 'Live' },
                      { id: 'upcoming', label: 'Upcoming' },
                      { id: 'completed', label: 'Completed' },
                      { id: 'free', label: 'Free Demo' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTestTab(t.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        testTab === t.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredStatusTests.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                  No {testTab === 'free' ? 'free demo' : testTab} tests published yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredStatusTests.map((t) => {
                    const parent = seriesMap.get(t.seriesId);
                    const done = attemptCountsByTest.submitted.get(t.id);
                    const inProg = attemptCountsByTest.inProg.get(t.id);
                    return (
                      <div
                        key={t.id}
                        className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
                            <span>{parent?.name || 'Test Series'}</span>
                            <span aria-hidden="true">·</span>
                            <span className={t.isFree || parent?.isFree ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                              {t.isFree || parent?.isFree ? 'Free Demo' : 'Paid'}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900">{t.testName}</h3>
                          <div className="flex items-center gap-4 text-xs text-slate-600 mt-2.5 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5 text-slate-400" />
                              {t.questions.length} Qs
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {formatDuration(t.duration)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                          {done && (
                            <button
                              type="button"
                              onClick={() => setScreen({ type: 'result', testId: t.id, attempt: done })}
                              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Result &amp; Rank
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={t.testType === 'upcoming'}
                            onClick={() => openInstructionsForTest(t.id)}
                            className="flex-1 min-h-[42px] rounded-xl disabled:bg-slate-300 disabled:text-slate-600 text-white text-xs font-semibold cursor-pointer"
                            style={t.testType === 'upcoming' ? undefined : { backgroundColor: primaryColor }}
                          >
                            {t.testType === 'upcoming'
                              ? 'Upcoming'
                              : inProg
                                ? 'Resume'
                                : done
                                  ? 'Reattempt'
                                  : 'Attempt Now'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        );

      case 'subjects':
        if (topFolders.length === 0) return null;
        return (
          <section key={section.id} className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {section.title || 'Subjects & Categories'}
                </h2>
                {section.subtitle && <p className="text-sm text-slate-600 mt-0.5">{section.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => openLibrary('', 'folders')}
                className="text-xs font-semibold hover:underline whitespace-nowrap cursor-pointer"
                style={{ color: primaryColor }}
              >
                View All
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {topFolders.slice(0, 8).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => openLibrary(f.id, 'folders')}
                  className="text-left bg-white border border-slate-200 hover:border-slate-400 rounded-2xl overflow-hidden transition-colors cursor-pointer"
                >
                  {f.thumbnail ? (
                    <div className="h-28 w-full bg-slate-100">
                      <SafeImage src={f.thumbnail} alt={f.name} className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="h-20 w-full bg-slate-50 flex items-center justify-center border-b border-slate-100">
                      <Folder className="w-7 h-7" style={{ color: primaryColor }} />
                    </div>
                  )}
                  <div className="p-3.5">
                    <div className="text-[11px] text-slate-500 capitalize">{f.kind}</div>
                    <div className="text-sm font-bold text-slate-900 line-clamp-1">{f.name}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );

      case 'materials':
        if (materials.length === 0) return null;
        return (
          <section key={section.id} className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {section.title || 'Free Study Material & PDFs'}
                </h2>
                {section.subtitle && <p className="text-sm text-slate-600 mt-0.5">{section.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => openLibrary('', 'folders')}
                className="text-xs font-semibold hover:underline whitespace-nowrap cursor-pointer"
                style={{ color: primaryColor }}
              >
                Open Library
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {materials.slice(0, 6).map((m) => {
                const isUnlocked = m.isFree || unlockedNoteIds.has(m.id);
                const isPending = !isUnlocked && pendingNoteIds.has(m.id);
                const safeUrl = m.isFree ? isSafeExternalUrl(m.url) : null;
                return (
                  <div key={m.id} className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                        {isUnlocked ? (
                          <FileText className="w-5 h-5" style={{ color: primaryColor }} />
                        ) : (
                          <Lock className="w-5 h-5 text-amber-700" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-500 uppercase">
                          {m.type} ·{' '}
                          <span className={m.isFree || isUnlocked ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                            {m.isFree ? 'Free' : isUnlocked ? 'Purchased' : `₹${m.price ?? 0}`}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 truncate">{m.title}</div>
                      </div>
                    </div>
                    {m.isFree ? (
                      m.type === 'link' ? (
                        safeUrl && (
                          <a
                            href={getDrivePdfViewUrl(safeUrl) || safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[38px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                            style={{ backgroundColor: accentColor }}
                          >
                            Open
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )
                      ) : (
                        safeUrl && (
                          <button
                            type="button"
                            onClick={() => handleOpenFreeNote(m)}
                            className="min-h-[38px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            style={{ backgroundColor: accentColor }}
                          >
                            Open PDF
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )
                      )
                    ) : isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => void handleOpenPaidNote(m)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        Open
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    ) : isPending ? (
                      <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl shrink-0">
                        Pending
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openCheckout({
                            itemType: 'note',
                            itemId: m.id,
                            itemTitle: m.title,
                            amount: m.price ?? 0,
                          })
                        }
                        className="min-h-[38px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        style={{ backgroundColor: primaryColor }}
                      >
                        <Lock className="w-3 h-3" />
                        Unlock
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );

      case 'videos':
        if (videos.length === 0) return null;
        return (
          <section key={section.id} className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {section.title || 'YouTube Classes'}
                </h2>
                {section.subtitle && <p className="text-sm text-slate-600 mt-0.5">{section.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => openLibrary('', 'videos')}
                className="text-xs font-semibold hover:underline whitespace-nowrap cursor-pointer"
                style={{ color: primaryColor }}
              >
                All Classes
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {videos.slice(0, 6).map((v) => {
                const safeUrl = isSafeExternalUrl(v.youtubeUrl);
                const thumb = v.thumbnail || getYouTubeThumbnailUrl(v.youtubeUrl);
                return (
                  <a
                    key={v.id}
                    href={safeUrl || '#'}
                    target={safeUrl ? '_blank' : undefined}
                    rel={safeUrl ? 'noopener noreferrer' : undefined}
                    className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-slate-400 transition-colors"
                  >
                    <div className="relative h-40 bg-slate-900">
                      <SafeImage src={thumb} alt={v.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/25 flex items-center justify-center group-hover:bg-black/35 transition-colors">
                        <PlayCircle className="w-11 h-11 text-white" />
                      </div>
                    </div>
                    <div className="p-4">
                      <div className="text-xs text-slate-500 mb-1">
                        {v.subject || 'Class'}
                        {v.durationLabel ? ` · ${v.durationLabel}` : ''}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{v.title}</h3>
                    </div>
                  </a>
                );
              })}
            </div>
          </section>
        );

      case 'community': {
        const hasAny = Boolean(telegramHref || youtubeHref || whatsappHref || settings.contactPhone || settings.contactEmail);
        if (!hasAny) return null;
        return (
          <section key={section.id} id="community-section" className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                {section.title || 'Join Our Community'}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {section.subtitle || 'Get daily PDFs, test announcements, and YouTube class updates.'}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 mt-3">
                {settings.contactPhone && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {settings.contactPhone}
                  </span>
                )}
                {settings.contactEmail && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    {settings.contactEmail}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {telegramHref && (
                <a
                  href={telegramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2"
                  style={{ backgroundColor: '#0284c7' }}
                >
                  <Send className="w-4 h-4" />
                  Telegram
                </a>
              )}
              {youtubeHref && (
                <a
                  href={youtubeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Video className="w-4 h-4" />
                  YouTube
                </a>
              )}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp
                </a>
              )}
            </div>
          </section>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col">
      {/* Header with Academy Logo & Name */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={() => {
            setScreen({ type: 'tabs' });
            setActiveTab('home');
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {settings.logoUrl ? (
            <SafeImage
              src={settings.logoUrl}
              alt={academyName}
              className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-extrabold text-sm shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              {academyName.charAt(0).toUpperCase()}
            </div>
          )}
          <span className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
            {academyName}
          </span>
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'library', label: 'My Library' },
              { id: 'my-tests', label: 'My Tests' },
              { id: 'profile', label: 'Profile' },
            ] as const
          ).map((item) => {
            const active = activeTab === item.id && screen.type === 'tabs';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setScreen({ type: 'tabs' });
                  setActiveTab(item.id);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active ? 'font-semibold text-slate-900' : 'border-transparent hover:text-slate-900'
                }`}
                style={active ? { borderColor: primaryColor } : undefined}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {user && (
            <button
              type="button"
              onClick={() => setNotifModalOpen(true)}
              aria-label="Open notifications"
              className="relative w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-xs">
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              )}
            </button>
          )}
          {user ? (
            <button
              type="button"
              onClick={() => {
                setScreen({ type: 'tabs' });
                setActiveTab('profile');
              }}
              className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer max-w-[140px] truncate"
            >
              {profile?.name || user.phoneNumber || user.email || 'Account'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="min-h-[40px] px-5 rounded-xl text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              लॉगिन / रजिस्टर
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-12">
        {screen.type === 'series' && activeSeries ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <button
              type="button"
              onClick={() => setScreen({ type: 'tabs' })}
              className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-slate-600 hover:text-slate-900 mb-4 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              All Test Series
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch mb-8">
              <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-white">
                <SafeImage
                  src={activeSeries.thumbnail}
                  alt={activeSeries.name}
                  fallbackTitle={activeSeries.name}
                  className="w-full h-56 lg:h-full object-cover"
                />
              </div>
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                    <span>{activeSeries.category || 'Exam Prep'}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        activeSeries.isFree || unlockedSeriesIds.has(activeSeries.id)
                          ? 'text-emerald-700 font-semibold'
                          : 'text-amber-700 font-semibold'
                      }
                    >
                      {activeSeries.isFree
                        ? 'Free Series'
                        : unlockedSeriesIds.has(activeSeries.id)
                          ? 'Purchased & Unlocked'
                          : `Paid${activeSeries.price ? ` · ₹${activeSeries.price}` : ''}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{activeSeriesTests.length} published tests</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                    {activeSeries.name}
                  </h1>
                  <p className="text-sm sm:text-[15px] text-slate-600 mt-3 leading-relaxed">
                    {activeSeries.description || 'Structured mock tests with bilingual Hindi & English support and detailed solutions.'}
                  </p>
                </div>

                {!activeSeries.isFree && !unlockedSeriesIds.has(activeSeries.id) && (
                  <div className="pt-5 mt-5 border-t border-slate-100">
                    {pendingSeriesIds.has(activeSeries.id) ? (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-semibold text-amber-800 inline-flex items-center gap-2">
                        <Clock className="w-4 h-4" />
                        Payment submitted — awaiting admin verification to unlock full series.
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openCheckout({
                            itemType: 'series',
                            itemId: activeSeries.id,
                            itemTitle: activeSeries.name,
                            amount: activeSeries.price ?? 0,
                          })
                        }
                        className="min-h-[46px] px-6 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                        style={{ backgroundColor: primaryColor }}
                      >
                        <Lock className="w-4 h-4" />
                        Unlock Full Series · ₹{activeSeries.price ?? 0} (UPI / QR)
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <h2 className="text-lg font-bold text-slate-900 mb-4">Published Tests</h2>
            {activeSeriesTests.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                No published tests in this series yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                {activeSeriesTests.map((t) => {
                  const inProg = attemptCountsByTest.inProg.get(t.id);
                  const done = attemptCountsByTest.submitted.get(t.id);
                  const isFreeDemo = Boolean(t.isFree || activeSeries.isFree);
                  return (
                    <div
                      key={t.id}
                      className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                          <span className="capitalize">{t.testType || 'practice'}</span>
                          <span aria-hidden="true">·</span>
                          <span className={isFreeDemo ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                            {isFreeDemo ? 'Free Demo' : 'Paid'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{t.questions.length} Qs</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatDuration(t.duration)}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{t.testName}</h3>
                        {t.description && (
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">{t.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {done && (
                          <button
                            type="button"
                            onClick={() => setScreen({ type: 'result', testId: t.id, attempt: done })}
                            className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                          >
                            View Result
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openInstructionsForTest(t.id)}
                          className="min-h-[44px] px-5 rounded-xl text-white text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: primaryColor }}
                        >
                          {isTestLocked(t) ? (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              Unlock Series
                            </>
                          ) : inProg ? (
                            'Resume Test'
                          ) : done ? (
                            'Reattempt'
                          ) : (
                            'Start Test'
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'home' ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-9">
            {loadError && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <div className="font-semibold mb-1">Could not fetch Firestore data</div>
                <p className="text-xs leading-relaxed break-words">{loadError}</p>
              </div>
            )}

            {user && myEntitlements.length > 0 && (
              <section className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                      My Library — खरीदी गई सामग्री ({myEntitlements.length})
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Approved Courses, Test Series, और Paid Notes सीधे यहाँ से खोलें।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openLibrary('', 'purchased')}
                    className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View All →
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {myEntitlements.slice(0, 6).map((ent) => {
                    const course = ent.itemType === 'course' ? courses.find((c) => c.id === ent.itemId) : undefined;
                    const series = ent.itemType === 'series' ? seriesMap.get(ent.itemId) : undefined;
                    const note = ent.itemType === 'note' ? materials.find((m) => m.id === ent.itemId) : undefined;
                    const title = course?.title || series?.name || note?.title || ent.itemTitle;
                    const courseLink = course ? isSafeExternalUrl(course.externalLink) : null;
                    return (
                      <div
                        key={ent.id}
                        className="bg-white border border-emerald-200/90 rounded-xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[10px] font-semibold uppercase text-emerald-700">
                            {ent.itemType === 'course'
                              ? 'Course Unlocked'
                              : ent.itemType === 'series'
                                ? 'Test Series Unlocked'
                                : 'Paid Note Unlocked'}
                          </div>
                          <div className="text-sm font-bold text-slate-900 truncate">{title}</div>
                        </div>
                        {ent.itemType === 'series' && series ? (
                          <button
                            type="button"
                            onClick={() => setScreen({ type: 'series', seriesId: series.id })}
                            className="min-h-[36px] px-3 rounded-lg text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            style={{ backgroundColor: primaryColor }}
                          >
                            Open
                          </button>
                        ) : ent.itemType === 'note' && note ? (
                          <button
                            type="button"
                            onClick={() => void handleOpenPaidNote(note)}
                            className="min-h-[36px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Open
                          </button>
                        ) : ent.itemType === 'course' && courseLink ? (
                          <a
                            href={courseLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center whitespace-nowrap shrink-0"
                          >
                            Open
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openLibrary('', 'purchased')}
                            className="min-h-[36px] px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            View
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {sections.map((section) => renderHomeSection(section))}
          </div>
        ) : activeTab === 'library' ? (
          <StudentLibraryView
            key={libraryJump.key}
            folders={folders}
            materials={materials}
            videos={videos}
            courses={courses}
            series={seriesList}
            tests={testsList}
            entitlements={myEntitlements}
            unlockedNoteIds={unlockedNoteIds}
            pendingNoteIds={pendingNoteIds}
            onOpenSeries={(seriesId) => {
              setScreen({ type: 'series', seriesId });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenFreeNote={handleOpenFreeNote}
            onOpenPaidNote={(mat) => void handleOpenPaidNote(mat)}
            onBuyNote={(mat) =>
              openCheckout({
                itemType: 'note',
                itemId: mat.id,
                itemTitle: mat.title,
                amount: mat.price ?? 0,
              })
            }
            initialFolderId={libraryJump.folderId}
            initialSubTab={libraryJump.subTab}
            primaryColor={primaryColor}
          />
        ) : activeTab === 'my-tests' ? (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">My Tests &amp; Report</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Resume auto-saved attempts or analyze your subject-wise performance report.
                </p>
              </div>
              {user && (
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
                  <button
                    type="button"
                    onClick={() => setMyTestsSubTab('attempts')}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      myTestsSubTab === 'attempts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Attempts ({myAttempts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMyTestsSubTab('report')}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      myTestsSubTab === 'report' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Performance Report
                  </button>
                </div>
              )}
            </div>

            {!user ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <Trophy className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <h2 className="text-base font-bold text-slate-900">अपने टेस्ट देखने के लिए लॉगिन करें</h2>
                <p className="text-sm text-slate-500 mt-1 mb-5">
                  सत्यापित ईमेल या मोबाइल OTP से लॉगिन करके अपने टेस्ट और रैंक ट्रैक करें।
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="min-h-[44px] px-6 rounded-xl text-white text-sm font-semibold cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  लॉगिन / रजिस्टर करें
                </button>
              </div>
            ) : myTestsSubTab === 'report' ? (
              <StudentPerformanceView
                attempts={myAttempts}
                tests={testsList}
                series={seriesList}
                primaryColor={primaryColor}
              />
            ) : myAttempts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <h2 className="text-base font-bold text-slate-900">No attempts yet</h2>
                <p className="text-sm text-slate-500 mt-1 mb-5">
                  Start any free demo or paid test series to track your accuracy and rank.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="min-h-[44px] px-6 rounded-xl text-white text-sm font-semibold cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  Browse Test Series
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                {myAttempts.map((att) => {
                  const test = testMap.get(att.testId);
                  return (
                    <div
                      key={att.id}
                      className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                          <span className={att.status === 'submitted' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                            {att.status === 'submitted' ? 'Completed' : 'In Progress'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{att.attemptMode === 'live' ? 'Live Ranking' : 'Later Attempt'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatReadableDate(att.submittedAt || att.updatedAt)}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{att.testName}</h3>
                        {att.status === 'submitted' ? (
                          <p className="text-xs text-slate-600 mt-1 tabular-nums">
                            Score: <span className="font-semibold text-slate-900">{att.score}/{att.maxScore}</span> · Accuracy: {att.accuracy}% · Time: {formatClock(att.timeTakenSec ?? 0)}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-600 mt-1 tabular-nums">
                            {Object.keys(att.answers || {}).length} / {att.totalQuestions} answered · {formatClock(att.timeRemainingSec)} left
                          </p>
                        )}
                      </div>

                      <div className="shrink-0">
                        {att.status === 'submitted' ? (
                          <button
                            type="button"
                            disabled={!test}
                            onClick={() => setScreen({ type: 'result', testId: att.testId, attempt: att })}
                            className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                          >
                            View Result
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!test}
                            onClick={() => test && setScreen({ type: 'exam', testId: test.id, attempt: att })}
                            className="min-h-[44px] px-5 rounded-xl text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                            style={{ backgroundColor: primaryColor }}
                          >
                            Resume
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Profile Tab */
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Student Profile</h1>

            {!user ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <User className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <h2 className="text-base font-bold text-slate-900">अपना विद्यार्थी खाता बनाएँ या लॉगिन करें</h2>
                <p className="text-sm text-slate-500 mt-1 mb-5">
                  {academyName} पर ईमेल/पासवर्ड (Gmail सत्यापन के साथ) या मोबाइल OTP से लॉगिन करें।
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="min-h-[44px] px-6 rounded-xl text-white text-sm font-semibold cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  लॉगिन / रजिस्टर करें
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                    <div className="text-xs text-slate-500">Completed</div>
                    <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                      {studentStats.completedCount}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                    <div className="text-xs text-slate-500">Avg Accuracy</div>
                    <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                      {studentStats.avgAccuracy}%
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                    <div className="text-xs text-slate-500">Best Score</div>
                    <div className="text-2xl font-bold tabular-nums mt-1" style={{ color: primaryColor }}>
                      {studentStats.bestScore}
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleSaveProfile}
                  className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
                >
                  <div>
                    <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                      पूरा नाम (Full Name)
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      required
                      maxLength={100}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                      मोबाइल नंबर (Mobile Number)
                    </label>
                    <input
                      id="profile-phone"
                      type="tel"
                      maxLength={20}
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-sm font-medium text-slate-700">
                        पंजीकृत ईमेल (Email)
                      </label>
                      {user.email && user.emailVerified && (
                        <span className="text-[11px] font-semibold text-emerald-700">
                          सत्यापित ✓
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      disabled
                      value={user.email || profile?.email || '—'}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-goal" className="block text-sm font-medium text-slate-700 mb-1.5">
                      लक्ष्य परीक्षा (Target Exam)
                    </label>
                    <input
                      id="profile-goal"
                      type="text"
                      maxLength={120}
                      value={editGoal}
                      onChange={(e) => setEditGoal(e.target.value)}
                      placeholder="जैसे: BPSC / UPPSC / SSC CGL / Banking"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  {profileNotice && (
                    <p className="text-xs font-medium text-emerald-700">{profileNotice}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="min-h-[44px] px-6 rounded-xl text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                      style={{ backgroundColor: primaryColor }}
                    >
                      {profileSaving ? 'Saving…' : 'Save Profile'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void signOut()}
                      className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </form>

                {/* My Purchases & Payment History */}
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h2 className="text-base font-bold text-slate-900">My Payments &amp; Purchases</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Paid courses, test series, and notes unlock immediately after admin approval.
                    </p>
                  </div>
                  {myPayments.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      No payment submissions yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {myPayments.map((p) => (
                        <div key={p.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs text-slate-500 uppercase">
                              {p.itemType} · UTR: <span className="font-mono text-slate-700">{p.utr}</span> · {formatReadableDate(p.createdAt)}
                            </div>
                            <div className="text-sm font-bold text-slate-900 truncate">{p.itemTitle}</div>
                            {p.adminNote && (
                              <div className="text-xs text-slate-600 mt-0.5">Note: {p.adminNote}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-sm font-bold text-slate-900 tabular-nums">₹{p.amount}</span>
                            <span
                              className={`text-xs font-semibold capitalize px-2.5 py-1 rounded-full ${
                                p.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : p.status === 'rejected'
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {p.status}
                            </span>
                            {p.status === 'rejected' && (
                              <button
                                type="button"
                                onClick={() =>
                                  openCheckout({
                                    itemType: p.itemType,
                                    itemId: p.itemId,
                                    itemTitle: p.itemTitle,
                                    amount: p.amount,
                                  })
                                }
                                className="text-xs font-semibold underline cursor-pointer"
                                style={{ color: primaryColor }}
                              >
                                Resubmit
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </main>

      {/* Footer with Academy Details & Admin Login Button */}
      <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 py-5 mb-16 md:mb-0">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="text-center sm:text-left">
            <span>© {new Date().getFullYear()} {academyName}. All rights reserved.</span>
            {settings.address && <span className="ml-2 text-slate-400">· {settings.address}</span>}
          </div>
          <a
            href="#/admin"
            className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: primaryColor }} />
            Admin Login
          </a>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-16 pb-safe"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'library', label: 'My Library', icon: Library },
            { id: 'my-tests', label: 'My Tests', icon: FileText },
            { id: 'profile', label: 'Profile', icon: User },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id && screen.type === 'tabs';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setScreen({ type: 'tabs' });
                setActiveTab(item.id);
              }}
              className="flex flex-col items-center justify-center min-h-[44px] cursor-pointer transition-colors"
              style={{ color: active ? primaryColor : '#64748b' }}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold mt-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <PhoneAuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingTestId(null);
          setPendingCheckout(null);
        }}
        onSuccess={() => {
          void loadMyAttempts();
          void loadMyPurchases();
          if (pendingCheckout) {
            setCheckoutTarget(pendingCheckout);
            setPendingCheckout(null);
          } else if (pendingTestId) {
            setScreen({ type: 'instructions', testId: pendingTestId });
            setPendingTestId(null);
          }
        }}
      />

      {user && checkoutTarget && (
        <PaymentCheckoutModal
          target={checkoutTarget}
          settings={paymentSettings}
          userId={user.uid}
          studentName={profile?.name || user.displayName || 'Student'}
          studentPhone={user.phoneNumber || profile?.phone || ''}
          studentEmail={user.email || profile?.email || ''}
          primaryColor={primaryColor}
          onClose={() => setCheckoutTarget(null)}
          onSubmitted={async () => {
            await loadMyPurchases();
          }}
        />
      )}

      {user && (
        <NotificationInboxModal
          open={notifModalOpen}
          onClose={() => setNotifModalOpen(false)}
          userId={user.uid}
          notifications={visibleNotifications}
          readIds={readNotifIds}
          onMarkRead={(notifId) => {
            void markNotificationRead(user.uid, notifId, readNotifIds);
          }}
          onMarkAllRead={() => {
            void markAllNotificationsRead(
              user.uid,
              visibleNotifications.map((n) => n.id),
              readNotifIds,
            );
          }}
          onNavigateTab={(tab) => {
            setScreen({ type: 'tabs' });
            setActiveTab(tab);
          }}
        />
      )}

      {pushToast && (
        <div className="fixed top-20 right-4 left-4 sm:left-auto sm:max-w-sm z-50 rounded-2xl border border-blue-200 bg-white p-4 shadow-xl flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 truncate">{pushToast.title}</p>
            {pushToast.body && (
              <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{pushToast.body}</p>
            )}
            <button
              type="button"
              onClick={() => {
                setPushToast(null);
                setNotifModalOpen(true);
              }}
              className="mt-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              View in Inbox
            </button>
          </div>
          <button
            type="button"
            onClick={() => setPushToast(null)}
            aria-label="Dismiss notification"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {noteLoadingError && (
        <div className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 shadow-lg flex items-center justify-between gap-3">
          <span>{noteLoadingError}</span>
          <button
            type="button"
            onClick={() => setNoteLoadingError('')}
            className="font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      )}

      {openedNote && (() => {
        const previewUrl = getDrivePdfPreviewUrl(openedNote.url) || openedNote.url;
        const viewUrl = getDrivePdfViewUrl(openedNote.url) || openedNote.url;
        const downloadUrl = getDrivePdfDownloadUrl(openedNote.url);
        const isDrive = isGoogleDriveUrl(openedNote.url);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={openedNote.title}
          >
            <div className="w-full max-w-4xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                <div className="font-bold text-slate-900 truncate min-w-0 flex-1">{openedNote.title}</div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {isDrive ? 'Open in Drive' : 'Open PDF'}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  {isDrive && downloadUrl && (
                    <a
                      href={downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5"
                    >
                      Download
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpenedNote(null)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
              {isDrive && (
                <div className="px-4 sm:px-5 py-2 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                  If the PDF preview doesn&apos;t load on your phone, tap <span className="font-semibold">Open in Drive</span> or <span className="font-semibold">Download</span> above.
                </div>
              )}
              <iframe
                src={previewUrl}
                title={openedNote.title}
                allow="autoplay"
                className="w-full h-[68vh] sm:h-[72vh] bg-slate-100"
              />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
