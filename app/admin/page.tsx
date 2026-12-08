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
const ADMIN_TEMP_PASSCODE = 'PDMU-ADMIN-2026';
const TARGET_MAX_BYTES = 2.5 * 1024 * 1024;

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

function toJpegFileName(originalName: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '') || 'photo';
  return `${base}.jpg`;
}

async function prepareFileForUpload(file: File): Promise<File> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
    return file;
  }

  if (file.size <= TARGET_MAX_BYTES) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = async () => {
      try {
        const steps = [
          { maxDim: 1920, quality: 0.82 },
          { maxDim: 1600, quality: 0.74 },
          { maxDim: 1280, quality: 0.66 },
          { maxDim: 1024, quality: 0.58 },
        ];

        let bestBlob: Blob | null = null;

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
          const blob = await canvasToBlobAsync(canvas, 'image/jpeg', step.quality);
          if (blob) {
            if (!bestBlob || blob.size < bestBlob.size) {
              bestBlob = blob;
            }
            if (blob.size <= TARGET_MAX_BYTES) {
              bestBlob = blob;
              break;
            }
          }
        }

        URL.revokeObjectURL(objectUrl);

        if (bestBlob && bestBlob.size < file.size) {
          resolve(
            new File([bestBlob], toJpegFileName(file.name), {
              type: 'image/jpeg',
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
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'activities' | 'inbox'>('activities');
  const [searchQuery, setSearchQuery] = useState('');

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
    loadActivities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadIssuesInbox();
    }
  }, [isAuthenticated]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode.trim() !== ADMIN_TEMP_PASSCODE) {
      setAuthError('Invalid admin access code.');
      return;
    }
    setAuthError(null);
    setIsAuthenticated(true);
    setPasscode('');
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
      setStatusMsg(`Uploaded ${uploaded.length} photo(s) to Supabase Storage.`);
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
        {!isAuthenticated ? (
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
                    Manage recent activity posts on Supabase Storage and review incoming messages from the Issues &amp; Concerns inbox.
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-center">
                  <svg
                    viewBox="0 0 260 175"
                    className="h-40 w-full max-w-[240px]"
                    role="img"
                    aria-label="PDMU Admin Desk Illustration"
                  >
                    <ellipse
                      cx="130"
                      cy="158"
                      rx="88"
                      ry="8"
                      fill="rgba(2, 6, 23, 0.45)"
                    />
                    <rect
                      x="44"
                      y="42"
                      width="68"
                      height="46"
                      rx="6"
                      fill="#0f172a"
                      stroke="#fbbf24"
                      strokeWidth="2"
                    />
                    <rect x="49" y="47" width="58" height="34" rx="3" fill="#1e293b" />
                    <rect x="55" y="53" width="28" height="4" rx="2" fill="#fbbf24" />
                    <rect x="55" y="61" width="44" height="3" rx="1.5" fill="#94a3b8" />
                    <rect x="55" y="67" width="36" height="3" rx="1.5" fill="#94a3b8" />
                    <rect x="73" y="88" width="10" height="8" fill="#334155" />
                    <rect x="64" y="95" width="28" height="4" rx="2" fill="#475569" />

                    <rect
                      x="148"
                      y="64"
                      width="52"
                      height="32"
                      rx="4"
                      fill="#0f172a"
                      stroke="#60a5fa"
                      strokeWidth="2"
                    />
                    <rect x="152" y="68" width="44" height="22" rx="2" fill="#1e3a8a" />
                    <rect x="142" y="96" width="64" height="4" rx="2" fill="#cbd5e1" />

                    <circle cx="130" cy="54" r="14" fill="#fed7aa" />
                    <path d="M114 48 Q130 33 146 48 Z" fill="#f59e0b" />
                    <circle cx="125" cy="54" r="1.8" fill="#0f172a" />
                    <circle cx="135" cy="54" r="1.8" fill="#0f172a" />
                    <path
                      d="M126 60 Q130 64 134 60"
                      stroke="#9a3412"
                      strokeWidth="1.8"
                      fill="none"
                      strokeLinecap="round"
                    />
                    <path d="M112 72 Q130 66 148 72 L152 99 L108 99 Z" fill="#ffffff" />

                    <rect x="30" y="99" width="200" height="8" rx="4" fill="#020617" />
                    <rect x="46" y="107" width="7" height="48" rx="3" fill="#1e293b" />
                    <rect x="207" y="107" width="7" height="48" rx="3" fill="#1e293b" />
                  </svg>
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#061534] focus:bg-white focus:outline-none"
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
                    className="w-full cursor-pointer rounded-xl bg-[#061534] px-4 py-3 text-sm font-bold text-amber-300 shadow-md transition hover:bg-[#0c2456]"
                  >
                    Unlock Admin Portal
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
            {/* Left Sidebar */}
            <aside className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm lg:col-span-3">
              <div>
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#061534] text-sm font-black text-amber-400">
                    PD
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#061534]">PDMU Admin</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      DILG Caraga • Region XIII
                    </p>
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

              <div className="mt-8 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setIsAuthenticated(false);
                    setPasscode('');
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700"
                >
                  <span>Lock Admin Portal</span>
                </button>
              </div>
            </aside>

            {/* Center Main Workspace */}
            <div className="space-y-6 lg:col-span-6">
              {/* Top Search & Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-sm">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === 'activities'
                      ? 'Search activity caption or author...'
                      : 'Search sender, LGU, category, message...'
                  }
                  className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 focus:border-[#061534] focus:bg-white focus:outline-none"
                />

                <button
                  type="button"
                  onClick={() =>
                    setActiveTab((prev) =>
                      prev === 'activities' ? 'inbox' : 'activities'
                    )
                  }
                  className="cursor-pointer rounded-xl bg-[#061534] px-4 py-2 text-xs font-bold text-amber-300 transition hover:bg-[#0c2456]"
                >
                  {activeTab === 'activities'
                    ? `View Inbox (${issues.length})`
                    : `Manage Activities (${posts.length})`}
                </button>
              </div>

              {/* Welcome Banner */}
              <div className="rounded-3xl border border-amber-400/25 bg-gradient-to-r from-[#061534] via-[#0b1f4a] to-[#102c66] p-6 text-white shadow-md">
                <span className="inline-block rounded-full border border-amber-400/35 bg-white/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  DILG Caraga • PDMU Operations
                </span>
                <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Welcome back, PDMU Admin
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  You have <span className="font-bold text-amber-300">{posts.length}</span> published activity post(s) and{' '}
                  <span className="font-bold text-amber-300">{issues.length}</span> message(s) in the Issues &amp; Concerns inbox.
                </p>
              </div>

              {statusMsg && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-[#061534]">
                  {statusMsg}
                </div>
              )}

              {activeTab === 'activities' ? (
                <div className="space-y-6">
                  {/* Create New Activity Post */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="mb-4 text-base font-bold text-[#061534] sm:text-lg">
                      Create New Activity Post
                    </h2>
                    <form onSubmit={handleCreatePost} className="space-y-4">
                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Author
                        </label>
                        <input
                          type="text"
                          value={author}
                          onChange={(e) => setAuthor(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Caption / Title &amp; Details
                        </label>
                        <textarea
                          rows={4}
                          value={caption}
                          onChange={(e) => setCaption(e.target.value)}
                          placeholder="Write activity headline and summary..."
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Photos (Supabase Storage)
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#061534] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d2558]">
                          <span>{uploadingNew ? 'Uploading...' : '+ Choose Photos'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={uploadingNew || posting}
                            onChange={handleNewPhotosSelect}
                            className="hidden"
                          />
                        </label>

                        {fileNames.length > 0 && (
                          <p className="mt-2 text-xs text-slate-500">
                            Selected: {fileNames.join(', ')}
                          </p>
                        )}

                        {newPhotoUrls.length > 0 && (
                          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {newPhotoUrls.map((url, idx) => (
                              <div
                                key={`${url}-${idx}`}
                                className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                              >
                                <img
                                  src={url}
                                  alt={`New photo ${idx + 1}`}
                                  className="h-28 w-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeNewPhoto(idx)}
                                  aria-label={`Remove photo ${idx + 1}`}
                                  className="absolute right-2 top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white shadow hover:bg-rose-700"
                                >
                                  &times;
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={posting || uploadingNew}
                        className="cursor-pointer rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                      >
                        {posting ? 'Publishing...' : 'Publish Activity'}
                      </button>
                    </form>
                  </section>

                  {/* Published Activities List */}
                  <section className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-[#061534] sm:text-lg">
                        Published Activities ({filteredPosts.length})
                      </h2>
                      <button
                        type="button"
                        onClick={loadActivities}
                        className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Refresh
                      </button>
                    </div>

                    {loadingPosts ? (
                      <p className="text-sm text-slate-500">Loading activities...</p>
                    ) : filteredPosts.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                        No activity posts found.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {filteredPosts.map((post) => {
                          const isEditing = editingId === post.id;
                          const displayPhotos = getPostPhotos(post);
                          const fullCaption = post.caption || '';
                          const isLongCaption =
                            fullCaption.length > 180 ||
                            fullCaption.split('\n').length > 3;
                          const isExpanded = Boolean(expandedPostIds[post.id]);

                          return (
                            <article
                              key={post.id}
                              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                            >
                              {isEditing ? (
                                <div className="space-y-4">
                                  <div>
                                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                      Author
                                    </label>
                                    <input
                                      type="text"
                                      value={editAuthor}
                                      onChange={(e) => setEditAuthor(e.target.value)}
                                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                  </div>

                                  <div>
                                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                      Caption
                                    </label>
                                    <textarea
                                      rows={4}
                                      value={editCaption}
                                      onChange={(e) => setEditCaption(e.target.value)}
                                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                  </div>

                                  <div>
                                    <p className="mb-2 text-xs font-semibold uppercase text-slate-600">
                                      Photos ({editPhotos.length})
                                    </p>

                                    {editPhotos.length > 0 && (
                                      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                        {editPhotos.map((photoUrl, idx) => (
                                          <div
                                            key={`${photoUrl}-${idx}`}
                                            className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                                          >
                                            <img
                                              src={photoUrl}
                                              alt={`Post photo ${idx + 1}`}
                                              className="h-28 w-full object-cover"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => removeEditPhoto(idx)}
                                              aria-label={`Delete post photo ${idx + 1}`}
                                              className="absolute right-2 top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white shadow hover:bg-rose-700"
                                            >
                                              &times;
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#061534] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0d2558]">
                                      <span>
                                        {uploadingEdit ? 'Uploading...' : '+ Add More Photos'}
                                      </span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        disabled={uploadingEdit || savingEdit}
                                        onChange={handleEditPhotosAdd}
                                        className="hidden"
                                      />
                                    </label>
                                  </div>

                                  {editError && (
                                    <p className="text-xs font-medium text-rose-600">
                                      {editError}
                                    </p>
                                  )}

                                  <div className="flex flex-wrap gap-2 pt-1">
                                    <button
                                      type="button"
                                      disabled={savingEdit || uploadingEdit}
                                      onClick={() => handleSaveEdit(post.id)}
                                      className="cursor-pointer rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                                    >
                                      {savingEdit ? 'SAVING...' : 'SAVE CHANGES'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingEdit || uploadingEdit}
                                      onClick={cancelEditing}
                                      className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-3">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`whitespace-pre-line text-sm font-semibold text-slate-900 ${
                                          !isExpanded && isLongCaption ? 'line-clamp-3' : ''
                                        }`}
                                      >
                                        {fullCaption}
                                      </p>
                                      {isLongCaption && (
                                        <button
                                          type="button"
                                          onClick={() => toggleExpandPost(post.id)}
                                          className="mt-1 cursor-pointer text-xs font-bold text-amber-700 hover:underline"
                                        >
                                          {isExpanded ? 'Show less' : 'View more'}
                                        </button>
                                      )}
                                      <p className="mt-1.5 text-xs text-slate-500">
                                        {post.author} &bull;{' '}
                                        {formatDisplayDate(post.createdAt)}
                                        {post.updatedAt
                                          ? ` • Updated ${formatDisplayDate(post.updatedAt)}`
                                          : ''}
                                      </p>
                                    </div>
                                    <div className="flex shrink-0 gap-2">
                                      <button
                                        type="button"
                                        onClick={() => startEditing(post)}
                                        className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeletePost(post.id)}
                                        className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  </div>

                                  {displayPhotos.length > 0 && (
                                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                                      {displayPhotos.map((photoUrl, idx) => (
                                        <img
                                          key={`${photoUrl}-${idx}`}
                                          src={photoUrl}
                                          alt={`Activity photo ${idx + 1}`}
                                          className="h-28 w-full rounded-xl border border-slate-200 object-cover"
                                        />
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              ) : (
                /* Issues & Concerns Inbox */
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
                        Portal Submissions
                      </p>
                      <h2 className="text-lg font-bold text-[#061534]">
                        Issues &amp; Concerns Inbox ({filteredIssues.length})
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={loadIssuesInbox}
                      className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Refresh Inbox
                    </button>
                  </div>

                  {issuesError && (
                    <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                      {issuesError}
                    </div>
                  )}

                  {loadingIssues ? (
                    <p className="text-sm text-slate-500">Loading concerns inbox...</p>
                  ) : filteredIssues.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
                      No issues or concerns found in the inbox.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredIssues.map((item) => {
                        const lguLabel =
                          item.lguOrOffice ||
                          item.lgu_or_office ||
                          item.lgu ||
                          'DILG Caraga / LGU Stakeholder';
                        const submittedDate = formatDisplayDate(
                          item.submittedAt ||
                            item.submitted_at ||
                            item.createdAt ||
                            item.created_at
                        );
                        const issuePhotos = getIssuePhotos(item);

                        return (
                          <article
                            key={item.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:bg-white"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-[#061534]">
                                    {item.name || 'Stakeholder'}
                                  </span>
                                  {item.email && (
                                    <span className="text-xs text-slate-500">
                                      ({item.email})
                                    </span>
                                  )}
                                  <span className="rounded-full bg-[#061534]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#061534]">
                                    {lguLabel}
                                  </span>
                                  {item.category && (
                                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                                      {item.category}
                                    </span>
                                  )}
                                  {item.priority && (
                                    <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                      {item.priority}
                                    </span>
                                  )}
                                </div>
                                {submittedDate && (
                                  <p className="mt-1 text-xs text-slate-400">
                                    Submitted: {submittedDate}
                                  </p>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={deletingIssueId === item.id}
                                onClick={() => handleDeleteIssue(item.id)}
                                className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                {deletingIssueId === item.id ? 'Removing...' : 'Delete'}
                              </button>
                            </div>

                            {item.message && (
                              <p className="mt-3 whitespace-pre-line rounded-xl border border-slate-200/80 bg-white p-3.5 text-sm leading-relaxed text-slate-700">
                                {item.message}
                              </p>
                            )}

                            {issuePhotos.length > 0 && (
                              <div className="mt-3">
                                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  Attached Photos ({issuePhotos.length})
                                </p>
                                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                                  {issuePhotos.map((photoUrl, idx) => (
                                    <a
                                      key={`${photoUrl}-${idx}`}
                                      href={photoUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Click to view full photo"
                                      className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white"
                                    >
                                      <img
                                        src={photoUrl}
                                        alt={`Concern attachment ${idx + 1}`}
                                        className="h-28 w-full object-cover transition duration-200 group-hover:scale-105"
                                      />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Right Summary & Recent Concerns Column */}
            <aside className="space-y-5 lg:col-span-3">
              <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
                  Overview
                </p>
                <h3 className="mt-1 text-base font-extrabold text-[#061534]">
                  Portal Summary
                </h3>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#061534] p-3.5 text-white">
                    <p className="text-[11px] font-semibold text-amber-300">
                      Posts
                    </p>
                    <p className="mt-1 text-2xl font-black">{posts.length}</p>
                  </div>
                  <div className="rounded-2xl border border-amber-300/60 bg-amber-50 p-3.5 text-[#061534]">
                    <p className="text-[11px] font-bold text-amber-800">
                      Inbox
                    </p>
                    <p className="mt-1 text-2xl font-black">{issues.length}</p>
                  </div>
                </div>

                <div className="mt-3 rounded-2xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  <span className="font-bold text-[#061534]">Photos Hosted:</span>{' '}
                  {totalPhotosCount} via Supabase Storage
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#061534]">
                    Latest Concerns
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('inbox');
                      loadIssuesInbox();
                    }}
                    className="cursor-pointer text-[11px] font-bold text-amber-700 hover:underline"
                  >
                    Open Inbox
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  {issues.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No concern messages yet.
                    </p>
                  ) : (
                    issues.slice(0, 4).map((msgItem) => {
                      const itemPhotos = getIssuePhotos(msgItem);
                      return (
                        <div
                          key={msgItem.id}
                          onClick={() => setActiveTab('inbox')}
                          className="cursor-pointer rounded-2xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-amber-400/50 hover:bg-amber-50/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-bold text-[#061534]">
                              {msgItem.name || 'Stakeholder'}
                            </p>
                            {itemPhotos.length > 0 && (
                              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                {itemPhotos.length} photo(s)
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[11px] font-medium text-amber-700">
                            {msgItem.lguOrOffice ||
                              msgItem.lgu_or_office ||
                              msgItem.lgu ||
                              msgItem.category ||
                              'Concern'}
                          </p>
                          {msgItem.message && (
                            <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">
                              {msgItem.message}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
