'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

export interface ActivityPost {
  id: string;
  caption: string;
  photos: string[];
  imageUrl?: string;
  author: string;
  createdAt: string;
  updatedAt?: string;
}

export interface IssueConcernItem {
  id: string;
  name?: string;
  email?: string;
  lguOrOffice?: string;
  lgu_or_office?: string;
  lgu?: string;
  category?: string;
  priority?: string;
  status?: string;
  message?: string;
  photos?: string[];
  photoUrls?: string[];
  photo_urls?: string[];
  attachments?: string[];
  createdAt?: string;
  created_at?: string;
  submittedAt?: string;
  submitted_at?: string;
}

const STORAGE_KEY = 'pdmu_recent_activities_v1';
const ADMIN_AVATAR_STORAGE_KEY = 'pdmu_admin_avatar_v1';
const DEFAULT_ADMIN_AVATAR = '/admin-profile.jpg';
const TARGET_MAX_BYTES = 350 * 1024;
const MIN_COMPRESS_BYTES = 150 * 1024;

function normalizePhotoUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  const match = trimmed.match(/https?:\/\/[^\s\]\)"'`]+/i);
  const cleaned = (match ? match[0] : trimmed)
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
  return cleaned;
}

function getPostPhotos(post: ActivityPost): string[] {
  const list =
    Array.isArray(post.photos) && post.photos.length > 0
      ? post.photos
      : post.imageUrl
        ? [post.imageUrl]
        : [];

  return list
    .map((url) => normalizePhotoUrl(url))
    .filter((url) => url.length > 0);
}

function getIssuePhotos(item: IssueConcernItem): string[] {
  const candidates = [
    item.photos,
    item.photo_urls,
    item.photoUrls,
    item.attachments,
  ];

  const merged: string[] = [];
  for (const list of candidates) {
    if (Array.isArray(list)) {
      for (const raw of list) {
        if (typeof raw === 'string') {
          const clean = normalizePhotoUrl(raw);
          if (clean && !merged.includes(clean)) {
            merged.push(clean);
          }
        } else if (raw && typeof raw === 'object') {
          const obj = raw as { url?: string; photo_url?: string; photoUrl?: string };
          const clean = normalizePhotoUrl(
            obj.photo_url || obj.photoUrl || obj.url || ''
          );
          if (clean && !merged.includes(clean)) {
            merged.push(clean);
          }
        }
      }
    }
  }

  return merged;
}

function formatDisplayDate(rawDate?: string): string {
  if (!rawDate) return '';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  return parsed.toLocaleString('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function validateImageFiles(
  files: FileList | null,
  onError: (msg: string) => void
): File[] {
  if (!files || files.length === 0) return [];
  const validFiles: File[] = [];

  for (const file of Array.from(files)) {
    if (!file.type.startsWith('image/')) {
      onError(`"${file.name}" is not a valid image file (JPG, PNG, WEBP).`);
      return [];
    }
    validFiles.push(file);
  }

  return validFiles;
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function toOptimizedFileName(originalName: string, ext: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '') || 'photo';
  return `${base}.${ext}`;
}

async function prepareFileForUpload(file: File): Promise<File> {
  if (
    typeof window === 'undefined' ||
    !file.type.startsWith('image/') ||
    file.type === 'image/gif'
  ) {
    return file;
  }

  // Skip compression if already small and not PNG
  if (file.type !== 'image/png' && file.size <= MIN_COMPRESS_BYTES) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = async () => {
      try {
        const steps = [
          { maxDim: 1600, quality: 0.8 },
          { maxDim: 1400, quality: 0.74 },
          { maxDim: 1200, quality: 0.68 },
          { maxDim: 1024, quality: 0.6 },
        ];

        let bestBlob: Blob | null = null;
        let bestMime = 'image/webp';
        let bestExt = 'webp';

        for (const step of steps) {
          let { width, height } = img;
          if (width > step.maxDim || height > step.maxDim) {
            if (width >= height) {
              height = Math.max(1, Math.round((height * step.maxDim) / width));
              width = step.maxDim;
            } else {
              width = Math.max(1, Math.round((width * step.maxDim) / height));
              height = step.maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) break;

          ctx.drawImage(img, 0, 0, width, height);

          let blob = await canvasToBlobAsync(canvas, 'image/webp', step.quality);
          let outputMime = 'image/webp';
          let outputExt = 'webp';

          // Fallback to JPEG if browser does not support WebP canvas encoding
          if (!blob || blob.type !== 'image/webp') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            blob = await canvasToBlobAsync(canvas, 'image/jpeg', step.quality);
            outputMime = 'image/jpeg';
            outputExt = 'jpg';
          }

          if (blob) {
            if (!bestBlob || blob.size < bestBlob.size) {
              bestBlob = blob;
              bestMime = outputMime;
              bestExt = outputExt;
            }
            if (blob.size <= TARGET_MAX_BYTES) {
              bestBlob = blob;
              bestMime = outputMime;
              bestExt = outputExt;
              break;
            }
          }
        }

        URL.revokeObjectURL(objectUrl);

        if (bestBlob && bestBlob.size < file.size) {
          resolve(
            new File([bestBlob], toOptimizedFileName(file.name, bestExt), {
              type: bestMime,
              lastModified: Date.now(),
            })
          );
          return;
        }

        resolve(file);
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

function createLocalPreviews(files: File[]): string[] {
  return files.map((file) => URL.createObjectURL(file));
}

async function uploadFilesToStorage(files: File[]): Promise<string[]> {
  const uploadedUrls: string[] = [];

  for (const originalFile of files) {
    const file = await prepareFileForUpload(originalFile);
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });

    const rawText = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }

    if (!res.ok) {
      const serverError =
        typeof data?.error === 'string' && data.error.trim().length > 0
          ? data.error
          : res.status === 413
            ? `"${originalFile.name}" exceeded server upload limit (413).`
            : rawText.trim() || `HTTP ${res.status} from /api/upload`;
      throw new Error(serverError);
    }

    if (Array.isArray(data.urls) && data.urls.length > 0) {
      const cleanedBatch = (data.urls as unknown[])
        .map((u) => (typeof u === 'string' ? normalizePhotoUrl(u) : ''))
        .filter((u) => u.length > 0);
      uploadedUrls.push(...cleanedBatch);
    } else if (typeof data.url === 'string' && data.url.trim().length > 0) {
      const cleanedUrl = normalizePhotoUrl(data.url);
      if (cleanedUrl) {
        uploadedUrls.push(cleanedUrl);
      }
    } else {
      throw new Error(
        `Upload succeeded for "${originalFile.name}" but no URL was returned.`
      );
    }
  }

  if (uploadedUrls.length === 0) {
    throw new Error('Upload completed but returned empty photo URLs.');
  }

  return uploadedUrls;
}

export default function AdminPortalPage() {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'activities' | 'inbox'>('activities');
  const [searchQuery, setSearchQuery] = useState('');

  // Admin Profile Avatar State
  const [adminAvatar, setAdminAvatar] = useState<string>(DEFAULT_ADMIN_AVATAR);
  const [adminAvatarFailed, setAdminAvatarFailed] = useState<boolean>(false);
  const [uploadingAvatar, setUploadingAvatar] = useState<boolean>(false);

  // New Activity Post State
  const [author, setAuthor] = useState('PDMU Caraga Admin');
  const [caption, setCaption] = useState('');
  const [newPhotoUrls, setNewPhotoUrls] = useState<string[]>([]);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [uploadingNew, setUploadingNew] = useState(false);
  const [posting, setPosting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Edit Activity Post State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAuthor, setEditAuthor] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editPhotos, setEditPhotos] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [uploadingEdit, setUploadingEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // View more / Show less state for long captions
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});

  const [posts, setPosts] = useState<ActivityPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

  // Issues & Concerns Inbox State
  const [issues, setIssues] = useState<IssueConcernItem[]>([]);
  const [loadingIssues, setLoadingIssues] = useState(false);
  const [issuesError, setIssuesError] = useState<string | null>(null);
  const [deletingIssueId, setDeletingIssueId] = useState<string | null>(null);

  const toggleExpandPost = (postId: string) => {
    setExpandedPostIds((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  };

  const saveLocalCache = (updated: ActivityPost[]) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }
  };

  const loadLocalCache = (): ActivityPost[] => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item) => ({
        ...item,
        photos: getPostPhotos(item),
      }));
    } catch {
      return [];
    }
  };

  const loadActivities = async () => {
    setLoadingPosts(true);
    try {
      const res = await fetch('/api/activities', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Failed to fetch activities (${res.status})`);
      }
      const data = await res.json();
      const rawList = Array.isArray(data?.activities)
        ? data.activities
        : Array.isArray(data)
          ? data
          : [];

      const normalized: ActivityPost[] = rawList.map((item: ActivityPost) => {
        const cleanPhotos = getPostPhotos(item);
        return {
          ...item,
          photos: cleanPhotos,
          imageUrl: cleanPhotos[0],
        };
      });

      setPosts(normalized);
      saveLocalCache(normalized);
    } catch {
      const cached = loadLocalCache();
      setPosts(cached);
    } finally {
      setLoadingPosts(false);
    }
  };

  const loadIssuesInbox = async () => {
    setLoadingIssues(true);
    setIssuesError(null);
    try {
      const res = await fetch('/api/issues', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Failed to load issues inbox (${res.status})`);
      }
      const data = await res.json();
      const rawList = Array.isArray(data?.issues)
        ? data.issues
        : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data)
            ? data
            : [];

      setIssues(rawList);
    } catch (err) {
      setIssuesError(
        err instanceof Error ? err.message : 'Unable to load issues & concerns.'
      );
    } finally {
      setLoadingIssues(false);
    }
  };

  useEffect(() => {
    let active = true;

    const checkSession = async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (active && res.ok && data?.authenticated && data?.user?.role === 'admin') {
          setIsAuthenticated(true);
        }
      } catch {
        // Ignore session check failure and stay logged out
      } finally {
        if (active) setCheckingAuth(false);
      }
    };

    checkSession();
    loadActivities();

    try {
      const savedAvatar = window.localStorage.getItem(ADMIN_AVATAR_STORAGE_KEY);
      if (savedAvatar && savedAvatar.trim()) {
        setAdminAvatar(savedAvatar.trim());
        setAdminAvatarFailed(false);
      }
    } catch {
      // Ignore localStorage read errors
    }

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadIssuesInbox();
    }
  }, [isAuthenticated]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPass = passcode.trim();
    if (!trimmedPass) {
      setAuthError('Please enter your admin passcode.');
      return;
    }

    setLoggingIn(true);
    setAuthError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'pdmu.admin',
          password: trimmedPass,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || data?.user?.role !== 'admin') {
        setAuthError(data?.error || 'Invalid admin access code.');
        return;
      }

      setIsAuthenticated(true);
      setPasscode('');
    } catch {
      setAuthError('Unable to reach authentication server. Please try again.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless of network response
    } finally {
      setIsAuthenticated(false);
      setIssues([]);
      setStatusMsg(null);
    }
  };

  const handleAdminAvatarChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const validFiles = validateImageFiles(e.target.files, (msg) =>
      setStatusMsg(msg)
    );
    e.target.value = '';
    if (validFiles.length === 0) return;

    const file = validFiles[0];
    const localPreview = URL.createObjectURL(file);
    setAdminAvatar(localPreview);
    setAdminAvatarFailed(false);
    setUploadingAvatar(true);

    try {
      const uploadedUrls = await uploadFilesToStorage([file]);
      const finalUrl = uploadedUrls[0];
      setAdminAvatar(finalUrl);
      try {
        window.localStorage.setItem(ADMIN_AVATAR_STORAGE_KEY, finalUrl);
      } catch {
        // Ignore storage quota errors
      }
      URL.revokeObjectURL(localPreview);
      setStatusMsg('Admin profile photo updated!');
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? `Profile preview shown, upload note: ${err.message}`
          : 'Unable to upload profile photo.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleNewPhotosSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setStatusMsg(null);
    const validFiles = validateImageFiles(e.target.files, (msg) => setStatusMsg(msg));
    e.target.value = '';
    if (validFiles.length === 0) return;

    const previews = createLocalPreviews(validFiles);
    setNewPhotoUrls((prev) => [...prev, ...previews]);
    setFileNames((prev) => [...prev, ...validFiles.map((f) => f.name)]);
    setUploadingNew(true);

    try {
      const uploaded = await uploadFilesToStorage(validFiles);
      setNewPhotoUrls((prev) => {
        const withoutPreviews = prev.filter((u) => !previews.includes(u));
        return [...withoutPreviews, ...uploaded];
      });
      previews.forEach((u) => URL.revokeObjectURL(u));
      setStatusMsg(`Uploaded ${uploaded.length} photo(s) to storage.`);
    } catch (err) {
      setNewPhotoUrls((prev) => prev.filter((u) => !previews.includes(u)));
      previews.forEach((u) => URL.revokeObjectURL(u));
      setStatusMsg(err instanceof Error ? err.message : 'Failed to upload photo(s).');
    } finally {
      setUploadingNew(false);
    }
  };

  const removeNewPhoto = (indexToRemove: number) => {
    const target = newPhotoUrls[indexToRemove];
    if (target && target.startsWith('blob:')) {
      URL.revokeObjectURL(target);
    }
    setNewPhotoUrls((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    setFileNames((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (uploadingNew) {
      setStatusMsg('Please wait for photo upload to finish before publishing.');
      return;
    }

    const cleanPhotos = newPhotoUrls
      .filter((u) => !u.startsWith('blob:'))
      .map((u) => normalizePhotoUrl(u))
      .filter((u) => u.length > 0);

    const trimmedCaption = caption.trim();
    if (!trimmedCaption && cleanPhotos.length === 0) {
      setStatusMsg('Please enter a caption or upload at least one photo.');
      return;
    }

    setPosting(true);
    try {
      const payload = {
        author: author.trim() || 'PDMU Caraga Admin',
        caption: trimmedCaption,
        photos: cleanPhotos,
        imageUrl: cleanPhotos[0] || '',
        createdAt: new Date().toISOString(),
      };

      const res = await fetch('/api/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to publish activity post.');
      }

      const createdRaw: ActivityPost = data?.activity || {
        id: data?.id || `act_${Date.now()}`,
        ...payload,
      };

      const createdClean: ActivityPost = {
        ...createdRaw,
        photos: getPostPhotos(createdRaw),
        imageUrl: getPostPhotos(createdRaw)[0],
      };

      const nextPosts = [createdClean, ...posts];
      setPosts(nextPosts);
      saveLocalCache(nextPosts);

      setCaption('');
      setNewPhotoUrls([]);
      setFileNames([]);
      setStatusMsg('Activity post published successfully!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error publishing post.');
    } finally {
      setPosting(false);
    }
  };

  const startEditing = (post: ActivityPost) => {
    setEditingId(post.id);
    setEditAuthor(post.author || 'PDMU Caraga Admin');
    setEditCaption(post.caption || '');
    setEditPhotos(getPostPhotos(post));
    setEditError(null);
  };

  const cancelEditing = () => {
    editPhotos.forEach((u) => {
      if (u.startsWith('blob:')) URL.revokeObjectURL(u);
    });
    setEditingId(null);
    setEditAuthor('');
    setEditCaption('');
    setEditPhotos([]);
    setEditError(null);
  };

  const removeEditPhoto = (indexToRemove: number) => {
    const target = editPhotos[indexToRemove];
    if (target && target.startsWith('blob:')) {
      URL.revokeObjectURL(target);
    }
    setEditPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleEditPhotosAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditError(null);
    const validFiles = validateImageFiles(e.target.files, (msg) => setEditError(msg));
    e.target.value = '';
    if (validFiles.length === 0) return;

    const previews = createLocalPreviews(validFiles);
    setEditPhotos((prev) => [...prev, ...previews]);
    setUploadingEdit(true);

    try {
      const uploaded = await uploadFilesToStorage(validFiles);
      setEditPhotos((prev) => {
        const withoutPreviews = prev.filter((u) => !previews.includes(u));
        return [...withoutPreviews, ...uploaded];
      });
      previews.forEach((u) => URL.revokeObjectURL(u));
    } catch (err) {
      setEditPhotos((prev) => prev.filter((u) => !previews.includes(u)));
      previews.forEach((u) => URL.revokeObjectURL(u));
      setEditError(err instanceof Error ? err.message : 'Unable to upload photo(s).');
    } finally {
      setUploadingEdit(false);
    }
  };

  const handleSaveEdit = async (postId: string) => {
    setEditError(null);

    if (uploadingEdit) {
      setEditError('Please wait for photo upload to finish before saving.');
      return;
    }

    const cleanPhotos = editPhotos
      .filter((u) => !u.startsWith('blob:'))
      .map((u) => normalizePhotoUrl(u))
      .filter((u) => u.length > 0);

    const trimmedCaption = editCaption.trim();
    if (!trimmedCaption && cleanPhotos.length === 0) {
      setEditError('Please enter a caption or keep at least one photo.');
      return;
    }

    setSavingEdit(true);
    try {
      const updates = {
        author: editAuthor.trim() || 'PDMU Caraga Admin',
        caption: trimmedCaption,
        photos: cleanPhotos,
        imageUrl: cleanPhotos[0] || '',
        updatedAt: new Date().toISOString(),
      };

      const res = await fetch(`/api/activities/${encodeURIComponent(postId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to save changes.');
      }

      const serverRow: ActivityPost | undefined = data?.activity;
      const mergedPost: ActivityPost = serverRow
        ? {
            ...serverRow,
            photos: getPostPhotos(serverRow),
            imageUrl: getPostPhotos(serverRow)[0],
          }
        : {
            ...(posts.find((p) => p.id === postId) || {
              id: postId,
              createdAt: new Date().toISOString(),
            }),
            ...updates,
          };

      const nextPosts = posts.map((p) => (p.id === postId ? mergedPost : p));
      setPosts(nextPosts);
      saveLocalCache(nextPosts);
      setEditingId(null);
      setStatusMsg('Post changes saved!');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Error saving changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/activities/${encodeURIComponent(postId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Failed to delete post.');
      }

      const nextPosts = posts.filter((p) => p.id !== postId);
      setPosts(nextPosts);
      saveLocalCache(nextPosts);
      if (editingId === postId) {
        cancelEditing();
      }
      setStatusMsg('Activity post deleted.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error deleting post.');
    }
  };

  const handleDeleteIssue = async (issueId: string) => {
    setDeletingIssueId(issueId);
    setIssuesError(null);
    try {
      const res = await fetch(`/api/issues/${encodeURIComponent(issueId)}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const fallbackRes = await fetch(
          `/api/issues?id=${encodeURIComponent(issueId)}`,
          { method: 'DELETE' }
        );
        if (!fallbackRes.ok) {
          throw new Error('Failed to delete concern message.');
        }
      }

      setIssues((prev) => prev.filter((item) => item.id !== issueId));
      setStatusMsg('Concern message removed from inbox.');
    } catch (err) {
      setIssuesError(
        err instanceof Error ? err.message : 'Unable to delete concern message.'
      );
    } finally {
      setDeletingIssueId(null);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredPosts = posts.filter((post) => {
    if (!normalizedQuery) return true;
    return [post.caption, post.author]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
  });

  const filteredIssues = issues.filter((item) => {
    if (!normalizedQuery) return true;
    return [
      item.name,
      item.email,
      item.lguOrOffice,
      item.lgu_or_office,
      item.lgu,
      item.category,
      item.priority,
      item.message,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
  });

  const totalIssuePhotosCount = issues.reduce(
    (sum, item) => sum + getIssuePhotos(item).length,
    0
  );
  const totalPhotosCount =
    posts.reduce((sum, p) => sum + getPostPhotos(p).length, 0) +
    totalIssuePhotosCount;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <Navbar />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {checkingAuth ? (
          <section className="mx-auto max-w-md rounded-3xl border border-slate-200/90 bg-white p-8 text-center shadow-sm">
            <p className="text-sm font-bold text-[#061534]">Verifying Admin Session...</p>
            <p className="mt-1 text-xs text-slate-500">
              Please wait while we check your credentials.
            </p>
          </section>
        ) : !isAuthenticated ? (
          <section className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-3 shadow-xl sm:p-4">
            <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-12 md:gap-8">
              {/* Left Dark Navy + Amber Feature Panel */}
              <div className="flex flex-col justify-between rounded-2xl border border-amber-400/25 bg-gradient-to-br from-[#061534] via-[#0b1f4a] to-[#040e24] p-6 text-white sm:p-8 md:col-span-5">
                <div>
                  <span className="inline-block rounded-full border border-amber-400/35 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    DILG Caraga • Region XIII
                  </span>
                  <h2 className="mt-4 text-2xl font-extrabold leading-snug sm:text-3xl">
                    PDMU Admin Workspace
                  </h2>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                    Manage recent activity posts and review incoming messages from the Issues &amp; Concerns inbox.
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-center">
                  <div className="h-32 w-32 overflow-hidden rounded-2xl bg-slate-900 shadow-lg">
                    {!adminAvatarFailed && adminAvatar ? (
                      <img
                        src={adminAvatar}
                        alt="PDMU Admin Profile"
                        onError={() => setAdminAvatarFailed(true)}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-2xl font-black text-amber-300">
                        PD
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Login / Passcode Form Panel */}
              <div className="flex flex-col justify-center px-2 py-4 sm:px-6 md:col-span-7">
                <div className="mb-6">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#061534]" />
                    <span>PDMU Web Portal</span>
                  </div>
                  <h2 className="mt-2 text-2xl font-extrabold text-[#061534] sm:text-3xl">
                    Admin Access
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Enter your admin passcode to manage activities and view the concerns inbox.
                  </p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Admin Passcode
                    </label>
                    <div className="flex gap-2">
                      <input
                        type={showPasscode ? 'text' : 'password'}
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Enter admin passcode"
                        disabled={loggingIn}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#061534] focus:bg-white focus:outline-none disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((s) => !s)}
                        className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {showPasscode ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </div>

                  {authError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loggingIn}
                    className="w-full cursor-pointer rounded-xl bg-[#061534] px-4 py-3 text-sm font-bold text-amber-300 shadow-md transition hover:bg-[#0c2456] disabled:opacity-60"
                  >
                    {loggingIn ? 'Verifying...' : 'Unlock Admin Portal'}
                  </button>
                </form>

                <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-400">
                  <span>Authorized PDMU Caraga Personnel Only</span>
                  <Link href="/" className="font-semibold text-[#061534] hover:underline">
                    ← Back to Home
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Sidebar with Big Box-Type Centered Profile Avatar */}
            <aside className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm lg:col-span-3">
              <div>
                <div className="flex flex-col items-center border-b border-slate-100 pb-5 text-center">
                  <div className="relative flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#061534] text-2xl font-black text-amber-400 shadow-md">
                    {!adminAvatarFailed && adminAvatar ? (
                      <img
                        src={adminAvatar}
                        alt="PDMU Admin Profile"
                        onError={() => setAdminAvatarFailed(true)}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <span>PD</span>
                    )}
                  </div>

                  <div className="mt-3.5 min-w-0 w-full">
                    <h3 className="truncate text-base font-extrabold text-[#061534]">
                      PDMU ADMIN
                    </h3>
                    <p className="truncate text-xs font-semibold text-slate-500">
                      DILG Caraga • Region XIII
                    </p>

                    <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-bold text-blue-700 transition hover:bg-slate-100">
                      <span>✏️</span>
                      <span>{uploadingAvatar ? 'Uploading...' : 'Edit Profile'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAdminAvatarChange}
                        disabled={uploadingAvatar}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <nav className="mt-5 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('activities')}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                      activeTab === 'activities'
                        ? 'border-l-4 border-amber-400 bg-[#061534] text-amber-300'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-[#061534]'
                    }`}
                  >
                    <span>Recent Activities</span>
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px]">
                      {posts.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('inbox');
                      loadIssuesInbox();
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                      activeTab === 'inbox'
                        ? 'border-l-4 border-amber-400 bg-[#061534] text-amber-300'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-[#061534]'
                    }`}
                  >
                    <span>Issues &amp; Concerns Inbox</span>
                    <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] text-amber-700">
                      {issues.length}
                    </span>
                  </button>

                  <Link
                    href="/"
                    className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-[#061534]"
                  >
                    <span>← Back to Portal Home</span>
                  </Link>
                </nav>
              </div>

              <div className="mt-6 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full cursor-pointer rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-rose-600"
                >
                  Lock Admin Session
                </button>
              </div>
            </aside>

            {/* Right Main Content */}
            <div className="space-y-6 lg:col-span-9">
              {/* Top Stats & Search Bar */}
              <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-extrabold text-[#061534] sm:text-2xl">
                      {activeTab === 'activities'
                        ? 'Recent Activities Manager'
                        : 'Issues & Concerns Inbox'}
                    </h1>
                    <p className="text-xs text-slate-500">
                      DILG Caraga Region XIII • PDMU Web Portal
                    </p>
                  </div>

                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      activeTab === 'activities'
                        ? 'Search activities...'
                        : 'Search concerns, LGU, email...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 focus:border-[#061534] focus:bg-white focus:outline-none sm:w-64"
                  />
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Published Activities
                    </p>
                    <p className="mt-1 text-xl font-black text-[#061534]">
                      {posts.length}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Inbox Concerns
                    </p>
                    <p className="mt-1 text-xl font-black text-[#061534]">
                      {issues.length}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Total Attached Photos
                    </p>
                    <p className="mt-1 text-xl font-black text-amber-600">
                      {totalPhotosCount}
                    </p>
                  </div>
                </div>

                {statusMsg && (
                  <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950">
                    {statusMsg}
                  </div>
                )}
              </div>

              {activeTab === 'activities' ? (
                <>
                  {/* Create New Activity Post Form */}
                  <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="text-base font-extrabold text-[#061534]">
                      Publish New Activity Post
                    </h2>

                    <form onSubmit={handleCreatePost} className="mt-4 space-y-4">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Author / Unit
                        </label>
                        <input
                          type="text"
                          value={author}
                          onChange={(e) => setAuthor(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-[#061534] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Caption / Activity Details
                        </label>
                        <textarea
                          rows={4}
                          value={caption}
                          onChange={(e) => setCaption(e.target.value)}
                          placeholder="Write activity highlights, venue, LGU, or accomplishment details..."
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#061534] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                          Attach Photos (JPG, PNG, WEBP)
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleNewPhotosSelect}
                          disabled={uploadingNew || posting}
                          className="block w-full text-xs text-slate-600 file:mr-3 file:cursor-pointer file:rounded-xl file:border-0 file:bg-[#061534] file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-amber-300 hover:file:bg-[#0c2456]"
                        />
                        {uploadingNew && (
                          <p className="mt-1.5 text-xs font-semibold text-blue-700">
                            Uploading photo(s)...
                          </p>
                        )}
                        {fileNames.length > 0 && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            Selected: {fileNames.join(', ')}
                          </p>
                        )}
                      </div>

                      {newPhotoUrls.length > 0 && (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {newPhotoUrls.map((url, idx) => (
                            <div
                              key={`${url}-${idx}`}
                              className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                            >
                              <img
                                src={url}
                                alt={`New activity photo ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => removeNewPhoto(idx)}
                                className="absolute right-1.5 top-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white shadow"
                                aria-label="Remove photo"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={posting || uploadingNew}
                          className="cursor-pointer rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 shadow transition hover:bg-amber-400 disabled:opacity-50"
                        >
                          {posting ? 'Publishing...' : 'Publish Activity Post'}
                        </button>
                      </div>
                    </form>
                  </section>

                  {/* Existing Activity Posts List */}
                  <section className="space-y-4">
                    <h2 className="text-base font-extrabold text-[#061534]">
                      Published Activity Posts ({filteredPosts.length})
                    </h2>

                    {loadingPosts ? (
                      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                        Loading activity posts...
                      </div>
                    ) : filteredPosts.length === 0 ? (
                      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                        No activity posts found.
                      </div>
                    ) : (
                      filteredPosts.map((post) => {
                        const postPhotos = getPostPhotos(post);
                        const isEditing = editingId === post.id;
                        const isExpanded = !!expandedPostIds[post.id];
                        const isLongCaption = (post.caption || '').length > 220;

                        return (
                          <article
                            key={post.id}
                            className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm"
                          >
                            {isEditing ? (
                              <div className="space-y-3">
                                <input
                                  type="text"
                                  value={editAuthor}
                                  onChange={(e) => setEditAuthor(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                                />
                                <textarea
                                  rows={4}
                                  value={editCaption}
                                  onChange={(e) => setEditCaption(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                                />

                                <div>
                                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                                    Add More Photos
                                  </label>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    onChange={handleEditPhotosAdd}
                                    disabled={uploadingEdit || savingEdit}
                                    className="block w-full text-xs text-slate-600"
                                  />
                                </div>

                                {editPhotos.length > 0 && (
                                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    {editPhotos.map((url, idx) => (
                                      <div
                                        key={`${url}-${idx}`}
                                        className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                                      >
                                        <img
                                          src={url}
                                          alt={`Edit photo ${idx + 1}`}
                                          className="h-full w-full object-cover"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => removeEditPhoto(idx)}
                                          className="absolute right-1.5 top-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white"
                                        >
                                          ×
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {editError && (
                                  <p className="text-xs font-semibold text-rose-600">
                                    {editError}
                                  </p>
                                )}

                                <div className="flex justify-end gap-2 pt-2">
                                  <button
                                    type="button"
                                    onClick={cancelEditing}
                                    className="cursor-pointer rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEdit(post.id)}
                                    disabled={savingEdit || uploadingEdit}
                                    className="cursor-pointer rounded-xl bg-[#061534] px-4 py-2 text-xs font-bold text-amber-300 hover:bg-[#0c2456] disabled:opacity-50"
                                  >
                                    {savingEdit ? 'Saving...' : 'Save Changes'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <p className="text-xs font-bold text-[#061534]">
                                      {post.author || 'PDMU Caraga Admin'}
                                    </p>
                                    <p className="text-[11px] text-slate-400">
                                      {formatDisplayDate(post.updatedAt || post.createdAt)}
                                    </p>
                                  </div>

                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => startEditing(post)}
                                      className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePost(post.id)}
                                      className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>

                                {post.caption && (
                                  <div className="mt-3">
                                    <p
                                      className={`whitespace-pre-line text-sm text-slate-700 ${
                                        !isExpanded && isLongCaption ? 'line-clamp-3' : ''
                                      }`}
                                    >
                                      {post.caption}
                                    </p>
                                    {isLongCaption && (
                                      <button
                                        type="button"
                                        onClick={() => toggleExpandPost(post.id)}
                                        className="mt-1 cursor-pointer text-xs font-bold text-blue-700 hover:underline"
                                      >
                                        {isExpanded ? 'Show less' : 'Read more'}
                                      </button>
                                    )}
                                  </div>
                                )}

                                {postPhotos.length > 0 && (
                                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                                    {postPhotos.map((src, idx) => (
                                      <div
                                        key={`${src}-${idx}`}
                                        className="aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                                      >
                                        <img
                                          src={src}
                                          alt={`Activity photo ${idx + 1}`}
                                          className="h-full w-full object-cover"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </>
                            )}
                          </article>
                        );
                      })
                    )}
                  </section>
                </>
              ) : (
                /* Issues & Concerns Inbox Tab */
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-extrabold text-[#061534]">
                      Submitted Issues &amp; Concerns ({filteredIssues.length})
                    </h2>
                    <button
                      type="button"
                      onClick={loadIssuesInbox}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Refresh Inbox
                    </button>
                  </div>

                  {issuesError && (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700">
                      {issuesError}
                    </div>
                  )}

                  {loadingIssues ? (
                    <div className="rounded-3xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                      Loading submitted concerns...
                    </div>
                  ) : filteredIssues.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                      No submitted issues or concerns found.
                    </div>
                  ) : (
                    filteredIssues.map((item) => {
                      const lguLabel =
                        item.lguOrOffice || item.lgu_or_office || item.lgu || 'N/A';
                      const dateLabel = formatDisplayDate(
                        item.createdAt ||
                          item.created_at ||
                          item.submittedAt ||
                          item.submitted_at
                      );
                      const attachedPhotos = getIssuePhotos(item);

                      return (
                        <article
                          key={item.id}
                          className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold text-[#061534]">
                                  {item.name || 'Anonymous Sender'}
                                </span>
                                {item.email && (
                                  <span className="text-xs text-slate-500">
                                    ({item.email})
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs font-semibold text-amber-700">
                                {lguLabel}
                                {item.category ? ` • ${item.category}` : ''}
                                {item.priority ? ` • Priority: ${item.priority}` : ''}
                              </p>
                              {dateLabel && (
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {dateLabel}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteIssue(item.id)}
                              disabled={deletingIssueId === item.id}
                              className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              {deletingIssueId === item.id ? 'Deleting...' : 'Delete'}
                            </button>
                          </div>

                          {item.message && (
                            <p className="mt-3 whitespace-pre-line rounded-2xl bg-slate-50 p-3.5 text-sm text-slate-700">
                              {item.message}
                            </p>
                          )}

                          {attachedPhotos.length > 0 && (
                            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                              {attachedPhotos.map((src, idx) => (
                                <a
                                  key={`${src}-${idx}`}
                                  href={src}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                                >
                                  <img
                                    src={src}
                                    alt={`Concern attachment ${idx + 1}`}
                                    className="h-full w-full object-cover"
                                  />
                                </a>
                              ))}
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
