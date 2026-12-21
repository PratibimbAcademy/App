import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  IndianRupee,
  MessageCircle,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { fetchCourses } from '../../lib/cmsService';
import { fetchAllStudents, fetchTestSeries } from '../../lib/firestoreService';
import {
  buildWhatsAppShareUrl,
  DEFAULT_NOTIFICATION_SETTINGS,
  deleteNotification,
  fetchAllNotificationsForAdmin,
  fetchFcmTokenCountForAdmin,
  fetchNotificationSettings,
  formatNotificationTime,
  saveNotificationSettings,
  sendNotification,
} from '../../lib/notificationService';
import type {
  AppNotification,
  CourseItem,
  NotificationCategory,
  NotificationSettings,
  NotificationTargetType,
  StudentTab,
  TestSeries,
  UserProfile,
} from '../../types';

type SubTab = 'send' | 'fcm' | 'whatsapp';

const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; badgeClass: string; Icon: typeof Bell }
> = {
  general: {
    label: 'General',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    Icon: Bell,
  },
  test: {
    label: 'Test',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Icon: FileText,
  },
  note: {
    label: 'Notes',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: BookOpen,
  },
  course: {
    label: 'Course',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    Icon: GraduationCap,
  },
  payment: {
    label: 'Payment',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: IndianRupee,
  },
};

export function AdminNotificationsTab() {
  const [subTab, setSubTab] = useState<SubTab>('send');
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Data
  const [history, setHistory] = useState<AppNotification[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [seriesList, setSeriesList] = useState<TestSeries[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [tokenCount, setTokenCount] = useState(0);
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);

  // Send Form
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<NotificationCategory>('general');
  const [targetType, setTargetType] = useState<NotificationTargetType>('all');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedSeriesId, setSelectedSeriesId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [actionTab, setActionTab] = useState<StudentTab | ''>('home');
  const [actionUrl, setActionUrl] = useState('');

  // History filter
  const [historyFilter, setHistoryFilter] = useState<'all' | NotificationCategory>('all');

  // WhatsApp manual preview
  const [waPreviewTitle, setWaPreviewTitle] = useState('Naya Mock Test Live Hai');
  const [waPreviewMessage, setWaPreviewMessage] = useState(
    'Pratibimb Academy par naya test publish ho gaya hai. App open karke attempt karein.',
  );

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [notifs, courseItems, seriesItems, studentItems, cfg, fcmCount] =
        await Promise.all([
          fetchAllNotificationsForAdmin(150),
          fetchCourses(true),
          fetchTestSeries(true),
          fetchAllStudents(),
          fetchNotificationSettings(),
          fetchFcmTokenCountForAdmin(),
        ]);
      setHistory(notifs);
      setCourses(courseItems);
      setSeriesList(seriesItems);
      setStudents(studentItems);
      setSettings(cfg);
      setTokenCount(fcmCount);
      if (courseItems.length > 0 && !selectedCourseId) setSelectedCourseId(courseItems[0].id);
      if (seriesItems.length > 0 && !selectedSeriesId) setSelectedSeriesId(seriesItems[0].id);
      if (studentItems.length > 0 && !selectedStudentId) setSelectedStudentId(studentItems[0].uid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notification data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return history;
    return history.filter((item) => item.category === historyFilter);
  }, [history, historyFilter]);

  const stats = useMemo(() => {
    const broadcastCount = history.filter((n) => n.targetScope === 'broadcast').length;
    const personalCount = history.filter((n) => n.targetScope === 'personal').length;
    const queuedCount = history.filter((n) => n.pushStatus === 'queued_for_fcm').length;
    return { total: history.length, broadcastCount, personalCount, queuedCount };
  }, [history]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!title.trim() || !message.trim()) {
      setError('Notification Title aur Message dono bharna zaroori hai.');
      return;
    }

    let targetId: string | undefined;
    let targetLabel = 'All Students';
    let targetUserId: string | undefined;

    if (targetType === 'course') {
      const course = courses.find((c) => c.id === selectedCourseId);
      if (!course) {
        setError('Kripya ek Course chunein.');
        return;
      }
      targetId = course.id;
      targetLabel = course.title;
    } else if (targetType === 'series') {
      const series = seriesList.find((s) => s.id === selectedSeriesId);
      if (!series) {
        setError('Kripya ek Test Series chunein.');
        return;
      }
      targetId = series.id;
      targetLabel = series.name;
    } else if (targetType === 'student') {
      const student = students.find((s) => s.uid === selectedStudentId);
      if (!student) {
        setError('Kripya ek Student chunein.');
        return;
      }
      targetUserId = student.uid;
      targetLabel = student.name || student.email || student.uid;
    }

    setSending(true);
    try {
      await sendNotification(
        {
          title: title.trim(),
          message: message.trim(),
          category,
          targetType,
          targetId,
          targetLabel,
          targetUserId,
          actionTab,
          actionUrl: actionUrl.trim() || undefined,
        },
        { fcmEnabledOverride: settings.fcmEnabled },
      );

      setTitle('');
      setMessage('');
      setActionUrl('');
      setNotice(
        settings.fcmEnabled
          ? 'Notification bhej diya gaya! Students ke In-App Inbox me live hai aur FCM Push queue me darj hai.'
          : 'Notification safaltapoorvak bhej diya gaya! Sabhi chune hue students ke In-App Inbox me turant dikh raha hai.',
      );
      const updated = await fetchAllNotificationsForAdmin(150);
      setHistory(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Notification bhejne me error aayi.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    setNotice('');
    try {
      await deleteNotification(id);
      setHistory((prev) => prev.filter((item) => item.id !== id));
      setNotice('Notification history se hata diya gaya.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete karne me error aayi.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSavingSettings(true);
    try {
      const saved = await saveNotificationSettings(settings);
      setSettings(saved);
      setNotice('Notification, FCM aur WhatsApp settings safaltapoorvak save ho gayi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Settings save karne me error aayi.');
    } finally {
      setSavingSettings(false);
    }
  };

  const composedWhatsAppText = useMemo(() => {
    return (settings.whatsappTemplate || DEFAULT_NOTIFICATION_SETTINGS.whatsappTemplate)
      .replace(/\{title\}/g, waPreviewTitle.trim())
      .replace(/\{message\}/g, waPreviewMessage.trim());
  }, [settings.whatsappTemplate, waPreviewTitle, waPreviewMessage]);

  const manualWhatsAppLink = useMemo(
    () => buildWhatsAppShareUrl(settings.whatsappNumber, composedWhatsAppText),
    [settings.whatsappNumber, composedWhatsAppText],
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Notification Management</h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Sabhi ya Course/Batch-wise students ko live In-App notifications bhejein, FCM push
                manage karein aur manual WhatsApp template taiyaar karein.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <p className="text-xs font-medium text-slate-500">Total Sent</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</p>
          </div>
          <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3.5">
            <p className="text-xs font-medium text-blue-700">Broadcast (All / Batch)</p>
            <p className="text-2xl font-bold text-blue-900 mt-1">{stats.broadcastCount}</p>
          </div>
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5">
            <p className="text-xs font-medium text-amber-800">Personal (Payments)</p>
            <p className="text-2xl font-bold text-amber-900 mt-1">{stats.personalCount}</p>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
            <p className="text-xs font-medium text-emerald-700">FCM Push Devices</p>
            <p className="text-2xl font-bold text-emerald-900 mt-1">{tokenCount}</p>
          </div>
        </div>

        {/* Sub Tabs */}
        <div className="flex flex-wrap gap-2 mt-5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setSubTab('send')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              subTab === 'send'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Send className="w-4 h-4" />
            Send & History
          </button>
          <button
            type="button"
            onClick={() => setSubTab('fcm')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              subTab === 'fcm'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            FCM & Auto-Alerts
          </button>
          <button
            type="button"
            onClick={() => setSubTab('whatsapp')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              subTab === 'whatsapp'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Integration
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {notice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: SEND & HISTORY */}
      {subTab === 'send' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Compose Form */}
          <form
            onSubmit={handleSend}
            className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4 h-fit"
          >
            <div>
              <h3 className="text-lg font-bold text-slate-900">Send New Notification</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ₹0 Spark Plan par turant sabhi ya selected batch ke In-App Inbox me dikhega.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Target Audience
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'all', label: 'All Students', Icon: Users },
                    { id: 'course', label: 'Course / Batch', Icon: GraduationCap },
                    { id: 'series', label: 'Test Series', Icon: FileText },
                    { id: 'student', label: 'Single Student', Icon: Smartphone },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTargetType(opt.id)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      targetType === opt.id
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <opt.Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {targetType === 'course' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Course / Batch
                </label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {courses.length === 0 && <option value="">Koi course uplabdh nahi</option>}
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} {c.isFree ? '(Free)' : `(Rs. ${c.price})`}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Sirf unhi students ko dikhega jinke paas is paid course ka access hai (free course sabko dikhega).
                </p>
              </div>
            )}

            {targetType === 'series' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Test Series
                </label>
                <select
                  value={selectedSeriesId}
                  onChange={(e) => setSelectedSeriesId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {seriesList.length === 0 && <option value="">Koi series uplabdh nahi</option>}
                  {seriesList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.isFree ? '(Free)' : `(Rs. ${s.price || 0})`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetType === 'student' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Student
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {students.length === 0 && <option value="">Koi student nahi mila</option>}
                  {students.map((st) => (
                    <option key={st.uid} value={st.uid}>
                      {st.name} {st.phone ? `(${st.phone})` : st.email ? `(${st.email})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as NotificationCategory)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="general">General Announcement</option>
                  <option value="test">New Test</option>
                  <option value="note">Study Notes</option>
                  <option value="course">Course / Batch</option>
                  <option value="payment">Payment Update</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Open Tab on Click
                </label>
                <select
                  value={actionTab}
                  onChange={(e) => setActionTab(e.target.value as StudentTab | '')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="home">Home Dashboard</option>
                  <option value="library">My Library / Notes</option>
                  <option value="my-tests">My Tests</option>
                  <option value="profile">Profile & Payments</option>
                  <option value="">No redirect</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Notification Title *
              </label>
              <input
                type="text"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Example: Aaj shaam 7 baje Live Mock Test!"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
              <textarea
                rows={4}
                maxLength={1200}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Students ke liye zaroori jaankari likhein..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Optional Link URL (https://...)
              </label>
              <input
                type="url"
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold py-3 text-sm transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : 'Send Notification Now'}
            </button>
          </form>

          {/* History List */}
          <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Notification History</h3>
                <p className="text-xs text-slate-500">
                  Manual aur automatic dono notifications ka poora record.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'test', 'note', 'course', 'payment', 'general'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setHistoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                      historyFilter === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {loading ? (
                <p className="text-sm text-slate-500 py-8 text-center">Loading history...</p>
              ) : filteredHistory.length === 0 ? (
                <div className="py-12 text-center text-slate-500">
                  <Bell className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                  <p className="text-sm font-medium">Abhi koi notification record nahi hai.</p>
                </div>
              ) : (
                filteredHistory.map((item) => {
                  const meta = CATEGORY_META[item.category] || CATEGORY_META.general;
                  const Icon = meta.Icon;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 p-4 hover:border-slate-300 transition bg-slate-50/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                            <Icon className="w-4 h-4 text-slate-700" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-semibold text-sm text-slate-900 break-words">
                              {item.title}
                            </h4>
                            <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap break-words">
                              {item.message}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 mt-2.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700">
                                {item.targetType === 'all'
                                  ? 'All Students'
                                  : `${item.targetType}: ${item.targetLabel || item.targetId || item.targetUserId || ''}`}
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                  item.pushStatus === 'queued_for_fcm'
                                    ? 'border-purple-200 bg-purple-50 text-purple-700'
                                    : 'border-slate-200 bg-slate-100 text-slate-600'
                                }`}
                              >
                                {item.pushStatus === 'queued_for_fcm'
                                  ? 'In-App + FCM Queued'
                                  : 'In-App Live'}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {formatNotificationTime(item.createdAt)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          title="Delete notification"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FCM & AUTO-ALERTS */}
      {subTab === 'fcm' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6"
        >
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-blue-900 space-y-1">
              <p className="font-bold">₹0 Firebase Spark Plan Architecture (Honest Summary)</p>
              <p>
                <strong>Abhi ₹0 par kya live chalta hai:</strong> Real-time In-App Notification Inbox,
                Unread Count badge, Read/Unread sync, Auto-alerts (Test / Notes / Course / Payment),
                aur browser/mobile FCM device token registration (`fcm_tokens`).
              </p>
              <p>
                <strong>Important Limit:</strong> App band hone par automatic background FCM push
                bhejne ke liye server-side sender (Firebase Blaze Cloud Function ya alag free/paid
                backend) zaroori hota hai. Security ke liye koi bhi FCM Server Key ya Service Account
                JSON frontend me nahi rakha jata. Spark Plan par aap Firebase Console &rarr;
                Messaging &rarr; Campaigns se bhi free manual push bhej sakte hain.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* FCM Settings */}
            <div className="space-y-4">
              <h3 className="text-base font-bold text-slate-900">
                Firebase Cloud Messaging (FCM)
              </h3>
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={settings.fcmEnabled}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, fcmEnabled: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <span className="text-sm font-semibold text-slate-900 block">
                    Enable FCM Push Token Collection
                  </span>
                  <span className="text-xs text-slate-500">
                    Students ke Inbox me "Enable Push Notifications" button active karega aur naye
                    messages ko `queued_for_fcm` mark karega.
                  </span>
                </div>
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  FCM Web Push Public VAPID Key
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={settings.fcmVapidKey}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, fcmVapidKey: e.target.value }))
                  }
                  placeholder="Firebase Console > Project Settings > Cloud Messaging > Web Push certificates"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Yeh public key hoti hai (private secret nahi). Registered devices abhi:{' '}
                  <strong>{tokenCount}</strong>
                </p>
              </div>
            </div>

            {/* Auto-Notification Toggles */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                Automatic In-App Notifications
              </h3>
              <p className="text-xs text-slate-500">
                Ye toggles on hone par naya content publish ya payment review hote hi notification
                apne-aap bhej diya jayega.
              </p>
              {(
                [
                  {
                    key: 'autoNotifyTest',
                    label: 'New Test Published',
                    desc: 'Naya test publish karte hi related series ke students ko alert',
                  },
                  {
                    key: 'autoNotifyNote',
                    label: 'New Notes / PDF Uploaded',
                    desc: 'Study Library me naye visible notes jodne par alert',
                  },
                  {
                    key: 'autoNotifyCourse',
                    label: 'New Course / Batch Added',
                    desc: 'Naya course publish karne par sabhi students ko alert',
                  },
                  {
                    key: 'autoNotifyPayment',
                    label: 'Payment Approved / Rejected',
                    desc: 'Payment review hote hi usi student ko personal alert',
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={settings[item.key]}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <span className="text-sm font-semibold text-slate-900 block">{item.label}</span>
                    <span className="text-xs text-slate-500">{item.desc}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-sm font-semibold transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Saving...' : 'Save FCM & Auto-Alert Settings'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: WHATSAPP (MANUAL ₹0 + FUTURE META CLOUD API) */}
      {subTab === 'whatsapp' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Active ₹0 Manual Share */}
          <form
            onSubmit={handleSaveSettings}
            className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 space-y-1">
              <p className="font-bold">Important Sach (No Fake Automation):</p>
              <p>
                Aam / regular WhatsApp number se bina user click ke automatic message bhejna WhatsApp
                rules me sambhav nahi hai. Isliye abhi <strong>₹0 Manual WhatsApp Share Link</strong>{' '}
                (<code>wa.me</code>) diya gaya hai jisme message template apne-aap ready rehta hai.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">WhatsApp Share Configuration</h3>
                <p className="text-xs text-slate-500">
                  Apna channel/broadcast update ek click me WhatsApp app par bhejne ke liye open karein.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.whatsappEnabled}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, whatsappEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Enabled
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Mode
              </label>
              <select
                value={settings.whatsappMode}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    whatsappMode: e.target.value as 'manual_link' | 'cloud_api_future',
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="manual_link">Manual WhatsApp Share Link (Active - ₹0 Free)</option>
                <option value="cloud_api_future">
                  Meta WhatsApp Cloud API (Future Integration Only)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Academy WhatsApp Number (optional, 10-digit ya country code sahit)
              </label>
              <input
                type="text"
                maxLength={32}
                value={settings.whatsappNumber}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                }
                placeholder="Example: 9198XXXXXXXX (khali chhodne par koi bhi contact/group chun sakte hain)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Message Template (use {'{title}'} and {'{message}'})
              </label>
              <textarea
                rows={4}
                maxLength={1000}
                value={settings.whatsappTemplate}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, whatsappTemplate: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y"
              />
            </div>

            {/* Future Meta WhatsApp Cloud API Placeholder */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  Future: Meta WhatsApp Cloud API
                </h4>
                <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[11px] font-semibold">
                  Coming Later
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Bhavishya me verified Meta Business account + server-side webhook backend jodne par
                official automated WhatsApp alerts bhej sakte hain. <strong>Access Token / Secret
                yahan kabhi na dalein</strong> — woh sirf backend server env me rakha jata hai.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Meta Phone Number ID (Non-secret placeholder)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={settings.metaPhoneNumberId}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, metaPhoneNumberId: e.target.value }))
                  }
                  placeholder="Optional: future Meta Phone Number ID"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white text-sm font-semibold transition cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingSettings ? 'Saving...' : 'Save WhatsApp Settings'}
              </button>
            </div>
          </form>

          {/* Live Manual Share Launcher */}
          <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4 h-fit">
            <h3 className="text-base font-bold text-slate-900">Quick Manual Share</h3>
            <p className="text-xs text-slate-500">
              Apna message likhein aur WhatsApp app me pre-filled draft kholkar apne Batch Group ya
              Channel me bhejein.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
              <input
                type="text"
                value={waPreviewTitle}
                onChange={(e) => setWaPreviewTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
              <textarea
                rows={3}
                value={waPreviewMessage}
                onChange={(e) => setWaPreviewMessage(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y"
              />
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
              <p className="text-[11px] font-semibold text-emerald-800 mb-1">Message Preview</p>
              <p className="text-xs text-slate-800 whitespace-pre-wrap break-words">
                {composedWhatsAppText}
              </p>
            </div>
            <a
              href={manualWhatsAppLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 text-sm transition"
            >
              <MessageCircle className="w-4 h-4" />
              Open in WhatsApp (Manual Share)
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
