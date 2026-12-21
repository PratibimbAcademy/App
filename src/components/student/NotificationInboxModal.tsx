import { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  IndianRupee,
  Smartphone,
  X,
} from 'lucide-react';
import {
  formatNotificationTime,
  isSafeActionUrl,
  registerFcmDeviceToken,
} from '../../lib/notificationService';
import type { AppNotification, NotificationCategory, StudentTab } from '../../types';

interface NotificationInboxModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  notifications: AppNotification[];
  readIds: string[];
  onMarkRead: (notifId: string) => void;
  onMarkAllRead: () => void;
  onNavigateTab: (tab: StudentTab) => void;
}

const CATEGORY_ICON: Record<NotificationCategory, typeof Bell> = {
  general: Bell,
  test: FileText,
  note: BookOpen,
  course: GraduationCap,
  payment: IndianRupee,
};

const CATEGORY_STYLE: Record<NotificationCategory, string> = {
  general: 'bg-slate-100 text-slate-700',
  test: 'bg-indigo-100 text-indigo-700',
  note: 'bg-emerald-100 text-emerald-700',
  course: 'bg-blue-100 text-blue-700',
  payment: 'bg-amber-100 text-amber-800',
};

export function NotificationInboxModal({
  open,
  onClose,
  userId,
  notifications,
  readIds,
  onMarkRead,
  onMarkAllRead,
  onNavigateTab,
}: NotificationInboxModalProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [pushLoading, setPushLoading] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [pushOk, setPushOk] = useState<boolean | null>(null);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).length,
    [notifications, readSet],
  );

  const visibleList = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n) => !readSet.has(n.id));
    }
    return notifications;
  }, [notifications, filter, readSet]);

  if (!open) return null;

  const handleEnablePush = async () => {
    setPushLoading(true);
    setPushMessage('');
    setPushOk(null);
    const res = await registerFcmDeviceToken(userId);
    setPushOk(res.ok);
    setPushMessage(res.message);
    setPushLoading(false);
  };

  const handleOpenItem = (item: AppNotification) => {
    if (!readSet.has(item.id)) {
      onMarkRead(item.id);
    }
    if (item.actionTab) {
      onNavigateTab(item.actionTab);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Notifications</h3>
              <p className="text-xs text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread message(s)` : 'Sabhi notifications padh liye gaye'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="px-5 py-3 border-b border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  filter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  filter === 'unread'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleEnablePush()}
            disabled={pushLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-xs font-semibold text-blue-800 transition cursor-pointer disabled:opacity-60"
          >
            <Smartphone className="w-3.5 h-3.5" />
            {pushLoading
              ? 'Connecting Push Notifications...'
              : 'Enable Mobile Push Notifications (FCM)'}
          </button>

          {pushMessage && (
            <p
              className={`text-[11px] rounded-lg px-2.5 py-1.5 border ${
                pushOk
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {pushMessage}
            </p>
          )}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
          {visibleList.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <Bell className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-medium">
                {filter === 'unread'
                  ? 'Koi unread notification nahi hai.'
                  : 'Abhi koi notification nahi aaya hai.'}
              </p>
            </div>
          ) : (
            visibleList.map((item) => {
              const isUnread = !readSet.has(item.id);
              const Icon = CATEGORY_ICON[item.category] || Bell;
              const style = CATEGORY_STYLE[item.category] || CATEGORY_STYLE.general;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (isUnread) onMarkRead(item.id);
                  }}
                  className={`rounded-xl border p-3.5 transition cursor-pointer ${
                    isUnread
                      ? 'border-blue-200 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${style}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4
                          className={`text-sm leading-snug break-words ${
                            isUnread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                          }`}
                        >
                          {item.title}
                        </h4>
                        {isUnread && (
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap break-words leading-relaxed">
                        {item.message}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
                        <span className="text-[11px] text-slate-400">
                          {formatNotificationTime(item.createdAt)}
                        </span>
                        <div className="flex items-center gap-2">
                          {item.actionTab && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenItem(item);
                              }}
                              className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                          {isSafeActionUrl(item.actionUrl) && (
                            <a
                              href={item.actionUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isUnread) onMarkRead(item.id);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                            >
                              Link
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
