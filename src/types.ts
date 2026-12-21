export interface QuestionItem {
  module: string;
  question: string;
  option: string[];
  /** 0-based index into option[] */
  answer: number;
  solution: string;
  language: string;
}

export interface TestSeries {
  id: string;
  name: string;
  description: string;
  thumbnail?: string;
  isFree: boolean;
  price?: number;
  category?: string;
  order?: number;
  isPublished?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TestType = 'live' | 'upcoming' | 'completed' | 'practice';

export interface TestDocument {
  id: string;
  testName: string;
  seriesId: string;
  duration: number;
  isPublished: boolean;
  questions: QuestionItem[];
  description?: string;
  isFree?: boolean;
  testType?: TestType;
  marksPerQuestion?: number;
  negativeMarks?: number;
  liveStartsAt?: string;
  liveEndsAt?: string;
  order?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  name: string;
  phone?: string;
  email?: string;
  examGoal?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AttemptStatus = 'in_progress' | 'submitted';
export type AttemptMode = 'live' | 'later';

export interface TestAttempt {
  id: string;
  userId: string;
  studentName: string;
  testId: string;
  seriesId: string;
  testName: string;
  status: AttemptStatus;
  attemptMode: AttemptMode;
  answers: Record<string, number>;
  markedForReview: number[];
  timeRemainingSec: number;
  totalQuestions: number;
  score?: number;
  maxScore?: number;
  correct?: number;
  wrong?: number;
  unanswered?: number;
  accuracy?: number;
  timeTakenSec?: number;
  startedAt?: unknown;
  updatedAt?: unknown;
  submittedAt?: unknown;
}

export interface RankingEntry {
  id: string;
  attemptId: string;
  userId: string;
  testId: string;
  seriesId: string;
  studentName: string;
  attemptMode: AttemptMode;
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  unanswered: number;
  accuracy: number;
  timeTakenSec: number;
  submittedAt?: unknown;
}

// ---------- CMS & Home Page Control Types ----------

export interface AppSettings {
  academyName: string;
  tagline: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  contactPhone: string;
  contactEmail: string;
  address: string;
  telegramUrl: string;
  youtubeChannelUrl: string;
  whatsappUrl: string;
  updatedAt?: unknown;
}

export interface HomeBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
  linkLabel: string;
  order: number;
  isVisible: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HomeSectionType =
  | 'banners'
  | 'quick_actions'
  | 'courses'
  | 'test_series'
  | 'subjects'
  | 'materials'
  | 'videos'
  | 'community';

export interface HomeSection {
  id: string;
  type: HomeSectionType;
  title: string;
  subtitle: string;
  order: number;
  isVisible: boolean;
  updatedAt?: unknown;
}

export interface CourseItem {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  category: string;
  subject: string;
  isFree: boolean;
  price: number;
  durationLabel: string;
  externalLink: string;
  order: number;
  isVisible: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FolderKind = 'subject' | 'category' | 'folder';

export interface StudyFolder {
  id: string;
  name: string;
  description: string;
  parentId: string;
  kind: FolderKind;
  thumbnail: string;
  order: number;
  isVisible: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MaterialType = 'pdf' | 'notes' | 'link';

export interface StudyMaterial {
  id: string;
  title: string;
  description: string;
  folderId: string;
  subject: string;
  topic?: string;
  type: MaterialType;
  url: string;
  thumbnail: string;
  isFree: boolean;
  price?: number;
  fileName?: string;
  fileSize?: number;
  storagePath?: string;
  order: number;
  isVisible: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VideoClass {
  id: string;
  title: string;
  description: string;
  subject: string;
  youtubeUrl: string;
  thumbnail: string;
  durationLabel: string;
  isFree: boolean;
  order: number;
  isVisible: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// ---------- Dual UPI Payment & Entitlement Types ----------

export type PaymentItemType = 'course' | 'series' | 'note';
export type PaymentMethod = 'upi_intent' | 'qr_code';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentSettings {
  upiId: string;
  payeeName: string;
  qrCodeUrl: string;
  instructions: string;
  supportPhone: string;
  isEnabled: boolean;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  studentName: string;
  studentPhone: string;
  studentEmail: string;
  itemType: PaymentItemType;
  itemId: string;
  itemTitle: string;
  amount: number;
  paymentMethod: PaymentMethod;
  utr: string;
  screenshotUrl: string;
  status: PaymentStatus;
  adminNote: string;
  reviewedBy: string;
  reviewedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EntitlementRecord {
  id: string;
  userId: string;
  itemType: PaymentItemType;
  itemId: string;
  itemTitle: string;
  paymentId: string;
  amount: number;
  grantedBy: string;
  grantedAt?: unknown;
}

export interface SheetsSyncSettings {
  webAppUrl: string;
  sheetUrl: string;
  isEnabled: boolean;
  updatedAt?: unknown;
}

export type NotificationCategory = 'general' | 'test' | 'note' | 'course' | 'payment';
export type NotificationTargetScope = 'broadcast' | 'personal';
export type NotificationTargetType = 'all' | 'course' | 'series' | 'student';
export type NotificationPushStatus = 'in_app_only' | 'queued_for_fcm';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  targetScope: NotificationTargetScope;
  targetType: NotificationTargetType;
  targetId?: string;
  targetLabel?: string;
  targetUserId?: string;
  actionTab?: StudentTab | '';
  actionUrl?: string;
  pushStatus: NotificationPushStatus;
  sentBy?: string;
  createdAt?: unknown;
}

export interface NotificationSettings {
  fcmEnabled: boolean;
  fcmVapidKey: string;
  autoNotifyTest: boolean;
  autoNotifyNote: boolean;
  autoNotifyCourse: boolean;
  autoNotifyPayment: boolean;
  whatsappEnabled: boolean;
  whatsappMode: 'manual_link' | 'cloud_api_future';
  whatsappNumber: string;
  whatsappTemplate: string;
  metaPhoneNumberId: string;
  updatedAt?: unknown;
}

export type StudentTab = 'home' | 'library' | 'my-tests' | 'profile';
export type AdminTab =
  | 'overview'
  | 'payments'
  | 'notifications'
  | 'branding'
  | 'banners'
  | 'layout'
  | 'courses'
  | 'series'
  | 'tests'
  | 'notes'
  | 'library'
  | 'students'
  | 'attempts'
  | 'rankings'
  | 'reports'
  | 'exports'
  | 'sheets';
