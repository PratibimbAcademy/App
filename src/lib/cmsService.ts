import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_APP_SETTINGS, DEFAULT_HOME_SECTIONS } from './constants';
import { db, handleFirestoreError, OperationType } from './firebase';
import { safeHexColor, slugifyDocId } from './sanitize';
import type {
  AppSettings,
  CourseItem,
  FolderKind,
  HomeBanner,
  HomeSection,
  HomeSectionType,
  MaterialType,
  StudyFolder,
  StudyMaterial,
  VideoClass,
} from '../types';

const VALID_SECTION_TYPES: HomeSectionType[] = [
  'banners',
  'quick_actions',
  'courses',
  'test_series',
  'subjects',
  'materials',
  'videos',
  'community',
];

// ---------- Branding / App Settings ----------

export async function fetchAppSettings(): Promise<AppSettings> {
  try {
    const snap = await getDoc(doc(db, 'app_settings', 'branding'));
    if (!snap.exists()) return { ...DEFAULT_APP_SETTINGS };
    const d = snap.data() as Record<string, unknown>;
    return {
      academyName:
        typeof d.academyName === 'string' && d.academyName.trim()
          ? d.academyName
          : DEFAULT_APP_SETTINGS.academyName,
      tagline: typeof d.tagline === 'string' ? d.tagline : DEFAULT_APP_SETTINGS.tagline,
      logoUrl: typeof d.logoUrl === 'string' ? d.logoUrl : '',
      primaryColor: safeHexColor(typeof d.primaryColor === 'string' ? d.primaryColor : '', DEFAULT_APP_SETTINGS.primaryColor),
      accentColor: safeHexColor(typeof d.accentColor === 'string' ? d.accentColor : '', DEFAULT_APP_SETTINGS.accentColor),
      contactPhone: typeof d.contactPhone === 'string' ? d.contactPhone : '',
      contactEmail: typeof d.contactEmail === 'string' ? d.contactEmail : '',
      address: typeof d.address === 'string' ? d.address : '',
      telegramUrl: typeof d.telegramUrl === 'string' ? d.telegramUrl : '',
      youtubeChannelUrl: typeof d.youtubeChannelUrl === 'string' ? d.youtubeChannelUrl : '',
      whatsappUrl: typeof d.whatsappUrl === 'string' ? d.whatsappUrl : '',
      updatedAt: d.updatedAt,
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export async function saveAppSettings(input: Omit<AppSettings, 'updatedAt'>): Promise<void> {
  const path = 'app_settings/branding';
  try {
    await setDoc(doc(db, 'app_settings', 'branding'), {
      academyName: input.academyName.trim().slice(0, 120) || DEFAULT_APP_SETTINGS.academyName,
      tagline: input.tagline.trim().slice(0, 240),
      logoUrl: input.logoUrl.trim().slice(0, 1200),
      primaryColor: safeHexColor(input.primaryColor, DEFAULT_APP_SETTINGS.primaryColor),
      accentColor: safeHexColor(input.accentColor, DEFAULT_APP_SETTINGS.accentColor),
      contactPhone: input.contactPhone.trim().slice(0, 40),
      contactEmail: input.contactEmail.trim().slice(0, 180),
      address: input.address.trim().slice(0, 400),
      telegramUrl: input.telegramUrl.trim().slice(0, 600),
      youtubeChannelUrl: input.youtubeChannelUrl.trim().slice(0, 600),
      whatsappUrl: input.whatsappUrl.trim().slice(0, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Home Banners ----------

export async function fetchBanners(includeHidden = false): Promise<HomeBanner[]> {
  try {
    const colRef = collection(db, 'home_banners');
    const q = includeHidden
      ? query(colRef, limit(50))
      : query(colRef, where('isVisible', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          title: typeof data.title === 'string' ? data.title : '',
          subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
          imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
          linkUrl: typeof data.linkUrl === 'string' ? data.linkUrl : '',
          linkLabel: typeof data.linkLabel === 'string' ? data.linkLabel : '',
          order: typeof data.order === 'number' ? data.order : 0,
          isVisible: data.isVisible !== false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    if (!includeHidden) return [];
    handleFirestoreError(error, OperationType.LIST, 'home_banners');
  }
}

export async function saveBanner(
  input: Omit<HomeBanner, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  isNew: boolean,
): Promise<string> {
  const docId = input.id?.trim() ? slugifyDocId(input.id, 'banner') : slugifyDocId(input.title || 'banner', 'banner');
  const path = `home_banners/${docId}`;
  try {
    await setDoc(doc(db, 'home_banners', docId), {
      title: input.title.trim().slice(0, 140),
      subtitle: input.subtitle.trim().slice(0, 300),
      imageUrl: input.imageUrl.trim().slice(0, 1200),
      linkUrl: input.linkUrl.trim().slice(0, 600),
      linkLabel: input.linkLabel.trim().slice(0, 60),
      order: Number.isFinite(input.order) ? input.order : 0,
      isVisible: Boolean(input.isVisible),
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    }, { merge: !isNew });
    return docId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteBanner(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'home_banners', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `home_banners/${id}`);
  }
}

// ---------- Home Sections (Order & Visibility) ----------

export async function fetchHomeSections(includeHidden = false): Promise<HomeSection[]> {
  try {
    const colRef = collection(db, 'home_sections');
    const q = includeHidden
      ? query(colRef, limit(50))
      : query(colRef, where('isVisible', '==', true), limit(50));
    const snap = await getDocs(q);
    if (snap.empty && !includeHidden) {
      return DEFAULT_HOME_SECTIONS.map((s) => ({ ...s }));
    }
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const rawType = typeof data.type === 'string' ? data.type : 'test_series';
        const type: HomeSectionType = VALID_SECTION_TYPES.includes(rawType as HomeSectionType)
          ? (rawType as HomeSectionType)
          : 'test_series';
        return {
          id: d.id,
          type,
          title: typeof data.title === 'string' ? data.title : d.id,
          subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
          order: typeof data.order === 'number' ? data.order : 0,
          isVisible: data.isVisible !== false,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    if (!includeHidden) return DEFAULT_HOME_SECTIONS.map((s) => ({ ...s }));
    handleFirestoreError(error, OperationType.LIST, 'home_sections');
  }
}

export async function saveHomeSection(
  input: Omit<HomeSection, 'id' | 'updatedAt'> & { id?: string },
): Promise<string> {
  const docId = input.id?.trim() ? slugifyDocId(input.id, 'section') : slugifyDocId(input.title, 'section');
  const path = `home_sections/${docId}`;
  try {
    await setDoc(doc(db, 'home_sections', docId), {
      type: input.type,
      title: input.title.trim().slice(0, 120),
      subtitle: input.subtitle.trim().slice(0, 300),
      order: Number.isFinite(input.order) ? input.order : 0,
      isVisible: Boolean(input.isVisible),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function initializeDefaultHomeSections(): Promise<void> {
  try {
    const batch = writeBatch(db);
    DEFAULT_HOME_SECTIONS.forEach((s) => {
      batch.set(doc(db, 'home_sections', s.id), {
        type: s.type,
        title: s.title,
        subtitle: s.subtitle,
        order: s.order,
        isVisible: s.isVisible,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'home_sections');
  }
}

export async function deleteHomeSection(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'home_sections', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `home_sections/${id}`);
  }
}

export async function reorderCollectionBatch(
  collectionName: 'home_banners' | 'home_sections' | 'courses' | 'study_folders' | 'study_materials' | 'video_classes',
  items: Array<{ id: string; order: number }>,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    items.forEach((item) => {
      batch.update(doc(db, collectionName, item.id), {
        order: item.order,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, collectionName);
  }
}

// ---------- Courses ----------

export async function fetchCourses(includeHidden = false): Promise<CourseItem[]> {
  try {
    const colRef = collection(db, 'courses');
    const q = includeHidden
      ? query(colRef, limit(100))
      : query(colRef, where('isVisible', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          title: typeof data.title === 'string' ? data.title : d.id,
          description: typeof data.description === 'string' ? data.description : '',
          thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : '',
          category: typeof data.category === 'string' ? data.category : 'General',
          subject: typeof data.subject === 'string' ? data.subject : '',
          isFree: data.isFree !== false,
          price: typeof data.price === 'number' ? data.price : 0,
          durationLabel: typeof data.durationLabel === 'string' ? data.durationLabel : '',
          externalLink: typeof data.externalLink === 'string' ? data.externalLink : '',
          order: typeof data.order === 'number' ? data.order : 0,
          isVisible: data.isVisible !== false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    if (!includeHidden) return [];
    handleFirestoreError(error, OperationType.LIST, 'courses');
  }
}

export async function saveCourse(
  input: Omit<CourseItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  isNew: boolean,
): Promise<string> {
  const docId = input.id?.trim() ? slugifyDocId(input.id, 'course') : slugifyDocId(input.title, 'course');
  try {
    await setDoc(doc(db, 'courses', docId), {
      title: input.title.trim().slice(0, 140),
      description: input.description.trim().slice(0, 1200),
      thumbnail: input.thumbnail.trim().slice(0, 1200),
      category: input.category.trim().slice(0, 80) || 'General',
      subject: input.subject.trim().slice(0, 80),
      isFree: Boolean(input.isFree),
      price: input.isFree ? 0 : Math.max(0, Number(input.price) || 0),
      durationLabel: input.durationLabel.trim().slice(0, 60),
      externalLink: input.externalLink.trim().slice(0, 600),
      order: Number.isFinite(input.order) ? input.order : 0,
      isVisible: Boolean(input.isVisible),
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    }, { merge: !isNew });
    return docId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `courses/${docId}`);
  }
}

export async function deleteCourse(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'courses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courses/${id}`);
  }
}

// ---------- Study Folders (Subjects / Categories / Folders / Subfolders) ----------

export async function fetchStudyFolders(includeHidden = false): Promise<StudyFolder[]> {
  try {
    const colRef = collection(db, 'study_folders');
    const q = includeHidden
      ? query(colRef, limit(200))
      : query(colRef, where('isVisible', '==', true), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const rawKind = typeof data.kind === 'string' ? data.kind : 'subject';
        const kind: FolderKind =
          rawKind === 'category' || rawKind === 'folder' ? rawKind : 'subject';
        return {
          id: d.id,
          name: typeof data.name === 'string' ? data.name : d.id,
          description: typeof data.description === 'string' ? data.description : '',
          parentId: typeof data.parentId === 'string' ? data.parentId : '',
          kind,
          thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : '',
          order: typeof data.order === 'number' ? data.order : 0,
          isVisible: data.isVisible !== false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  } catch (error) {
    if (!includeHidden) return [];
    handleFirestoreError(error, OperationType.LIST, 'study_folders');
  }
}

export async function saveStudyFolder(
  input: Omit<StudyFolder, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  isNew: boolean,
): Promise<string> {
  const docId = input.id?.trim() ? slugifyDocId(input.id, 'folder') : slugifyDocId(input.name, 'folder');
  try {
    await setDoc(doc(db, 'study_folders', docId), {
      name: input.name.trim().slice(0, 120),
      description: input.description.trim().slice(0, 600),
      parentId: input.parentId.trim().slice(0, 128),
      kind: input.kind,
      thumbnail: input.thumbnail.trim().slice(0, 1200),
      order: Number.isFinite(input.order) ? input.order : 0,
      isVisible: Boolean(input.isVisible),
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    }, { merge: !isNew });
    return docId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `study_folders/${docId}`);
  }
}

export async function deleteStudyFolder(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'study_folders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `study_folders/${id}`);
  }
}

// ---------- Study Materials (PDFs, Notes, External Links) ----------

export async function fetchStudyMaterials(includeHidden = false): Promise<StudyMaterial[]> {
  try {
    const colRef = collection(db, 'study_materials');
    const q = includeHidden
      ? query(colRef, limit(250))
      : query(colRef, where('isVisible', '==', true), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const rawType = typeof data.type === 'string' ? data.type : 'pdf';
        const type: MaterialType = rawType === 'notes' || rawType === 'link' ? rawType : 'pdf';
        return {
          id: d.id,
          title: typeof data.title === 'string' ? data.title : d.id,
          description: typeof data.description === 'string' ? data.description : '',
          folderId: typeof data.folderId === 'string' ? data.folderId : '',
          subject: typeof data.subject === 'string' ? data.subject : '',
          topic: typeof data.topic === 'string' ? data.topic : '',
          type,
          url: typeof data.url === 'string' ? data.url : '',
          thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : '',
          isFree: data.isFree !== false,
          price: typeof data.price === 'number' ? data.price : 0,
          fileName: typeof data.fileName === 'string' ? data.fileName : '',
          fileSize: typeof data.fileSize === 'number' ? data.fileSize : 0,
          storagePath: typeof data.storagePath === 'string' ? data.storagePath : '',
          order: typeof data.order === 'number' ? data.order : 0,
          isVisible: data.isVisible !== false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    if (!includeHidden) return [];
    handleFirestoreError(error, OperationType.LIST, 'study_materials');
  }
}

export async function saveStudyMaterial(
  input: Omit<StudyMaterial, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  isNew: boolean,
): Promise<string> {
  const docId = input.id?.trim() ? slugifyDocId(input.id, 'mat') : slugifyDocId(input.title, 'mat');
  try {
    await setDoc(doc(db, 'study_materials', docId), {
      title: input.title.trim().slice(0, 160),
      description: input.description.trim().slice(0, 800),
      folderId: input.folderId.trim().slice(0, 128),
      subject: input.subject.trim().slice(0, 80),
      topic: (input.topic ?? '').trim().slice(0, 120),
      type: input.type,
      url: input.url.trim().slice(0, 1200),
      thumbnail: input.thumbnail.trim().slice(0, 1200),
      isFree: Boolean(input.isFree),
      price: input.isFree ? 0 : Math.max(0, Number(input.price) || 0),
      fileName: (input.fileName ?? '').trim().slice(0, 200),
      fileSize: Math.max(0, Number(input.fileSize) || 0),
      storagePath: (input.storagePath ?? '').trim().slice(0, 400),
      order: Number.isFinite(input.order) ? input.order : 0,
      isVisible: Boolean(input.isVisible),
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    }, { merge: !isNew });
    return docId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `study_materials/${docId}`);
  }
}

export async function deleteStudyMaterial(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'study_materials', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `study_materials/${id}`);
  }
}

// ---------- YouTube Video Classes ----------

export async function fetchVideoClasses(includeHidden = false): Promise<VideoClass[]> {
  try {
    const colRef = collection(db, 'video_classes');
    const q = includeHidden
      ? query(colRef, limit(150))
      : query(colRef, where('isVisible', '==', true), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          title: typeof data.title === 'string' ? data.title : d.id,
          description: typeof data.description === 'string' ? data.description : '',
          subject: typeof data.subject === 'string' ? data.subject : '',
          youtubeUrl: typeof data.youtubeUrl === 'string' ? data.youtubeUrl : '',
          thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : '',
          durationLabel: typeof data.durationLabel === 'string' ? data.durationLabel : '',
          isFree: data.isFree !== false,
          order: typeof data.order === 'number' ? data.order : 0,
          isVisible: data.isVisible !== false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    if (!includeHidden) return [];
    handleFirestoreError(error, OperationType.LIST, 'video_classes');
  }
}

export async function saveVideoClass(
  input: Omit<VideoClass, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  isNew: boolean,
): Promise<string> {
  const docId = input.id?.trim() ? slugifyDocId(input.id, 'video') : slugifyDocId(input.title, 'video');
  try {
    await setDoc(doc(db, 'video_classes', docId), {
      title: input.title.trim().slice(0, 160),
      description: input.description.trim().slice(0, 800),
      subject: input.subject.trim().slice(0, 80),
      youtubeUrl: input.youtubeUrl.trim().slice(0, 600),
      thumbnail: input.thumbnail.trim().slice(0, 1200),
      durationLabel: input.durationLabel.trim().slice(0, 60),
      isFree: Boolean(input.isFree),
      order: Number.isFinite(input.order) ? input.order : 0,
      isVisible: Boolean(input.isVisible),
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    }, { merge: !isNew });
    return docId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `video_classes/${docId}`);
  }
}

export async function deleteVideoClass(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'video_classes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `video_classes/${id}`);
  }
}
