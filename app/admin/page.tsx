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
  lgu?: string;
  category?: string;
  priority?: string;
  status?: string;
  message?: string;
  createdAt?: string;
  submittedAt?: string;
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
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }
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

  const [posts, setPosts] = useState<ActivityPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

  // Issues & Concerns Inbox State
  const [issues, setIssues] = useState<IssueConcernItem[]>([]);
  const [loadingIssues, setLoadingIssues] = useState(false);
  const [issuesError, setIssuesError] = useState<string | null>(null);
  const [issueSearch, setIssueSearch] = useState('');
  const [deletingIssueId, setDeletingIssueId] = useState<string | null>(null);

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
        // Fallback query delete if route uses /api/issues?id=...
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

  const filteredIssues = issues.filter((item) => {
    const q = issueSearch.trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      item.name,
      item.email,
      item.lguOrOffice,
      item.lgu,
      item.category,
      item.priority,
      item.message,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#061534]">
              Admin Portal — Activities &amp; Concerns Inbox
            </h1>
            <p className="text-sm text-slate-600">
              Manage recent activity posts on Supabase Storage and review submitted issues &amp; concerns.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            &larr; Back to Home
          </Link>
        </div>

        {!isAuthenticated ? (
          <section className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-3 shadow-xl sm:p-4">
            <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-12 md:gap-8">
              {/* Left Blue Feature & Illustration Panel */}
              <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-blue-800 p-6 text-white sm:p-8 md:col-span-5">
                <div>
                  <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
                    DILG Caraga • Region XIII
                  </span>
                  <h2 className="mt-4 text-2xl font-extrabold leading-snug sm:text-3xl">
                    Simplify management with PDMU Admin
                  </h2>
                  <p className="mt-2.5 text-xs leading-relaxed text-blue-100/90 sm:text-sm">
                    Publish activity updates and check incoming messages from the Issues &amp; Concerns inbox.
                  </p>
                </div>

                {/* Clean Desk & Admin Illustration */}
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
                      fill="rgba(15, 23, 42, 0.25)"
                    />
                    <rect
                      x="44"
                      y="42"
                      width="68"
                      height="46"
                      rx="6"
                      fill="#1e293b"
                      stroke="#93c5fd"
                      strokeWidth="2"
                    />
                    <rect
                      x="49"
                      y="47"
                      width="58"
                      height="34"
                      rx="3"
                      fill="#dbeafe"
                    />
                    <rect x="55" y="53" width="28" height="4" rx="2" fill="#3b82f6" />
                    <rect x="55" y="61" width="44" height="3" rx="1.5" fill="#93c5fd" />
                    <rect x="55" y="67" width="36" height="3" rx="1.5" fill="#93c5fd" />
                    <rect x="73" y="88" width="10" height="8" fill="#475569" />
                    <rect x="64" y="95" width="28" height="4" rx="2" fill="#64748b" />

                    <rect
                      x="148"
                      y="64"
                      width="52"
                      height="32"
                      rx="4"
                      fill="#1e293b"
                      stroke="#fde68a"
                      strokeWidth="2"
                    />
                    <rect x="152" y="68" width="44" height="22" rx="2" fill="#fef3c7" />
                    <rect x="142" y="96" width="64" height="4" rx="2" fill="#e2e8f0" />

                    <circle cx="130" cy="54" r="14" fill="#fed7aa" />
                    <path d="M114 48 Q130 33 146 48 Z" fill="#fbbf24" />
                    <circle cx="125" cy="54" r="1.8" fill="#1e293b" />
                    <circle cx="135" cy="54" r="1.8" fill="#1e293b" />
                    <path
                      d="M126 60 Q130 64 134 60"
                      stroke="#9a3412"
                      strokeWidth="1.8"
                      fill="none"
                      strokeLinecap="round"
                    />
                    <path d="M112 72 Q130 66 148 72 L152 99 L108 99 Z" fill="#ffffff" />

                    <rect x="30" y="99" width="200" height="8" rx="4" fill="#0f172a" />
                    <rect x="46" y="107" width="7" height="48" rx="3" fill="#1e293b" />
                    <rect x="207" y="107" width="7" height="48" rx="3" fill="#1e293b" />

                    <rect x="206" y="83" width="14" height="16" rx="3" fill="#f59e0b" />
                    <circle cx="210" cy="77" r="6" fill="#4ade80" />
                    <circle cx="217" cy="79" r="5" fill="#22c55e" />
                  </svg>
                </div>
              </div>

              {/* Right Login / Passcode Form Panel */}
              <div className="flex flex-col justify-center px-2 py-4 sm:px-6 md:col-span-7">
                <div className="mb-6">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
                    <span>PDMU Web Portal</span>
                  </div>
                  <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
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
                    className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md transition hover:from-blue-700 hover:to-indigo-700"
                  >
                    Unlock Admin Portal
                  </button>
                </form>

                <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-400">
                  Authorized PDMU Caraga Personnel Only
                </div>
              </div>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            {statusMsg && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900">
                {statusMsg}
              </div>
            )}

            {/* Admin Workspace Switcher Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('activities')}
                  className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    activeTab === 'activities'
                      ? 'bg-[#061534] text-amber-300 shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Recent Activities ({posts.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('inbox');
                    loadIssuesInbox();
                  }}
                  className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    activeTab === 'inbox'
                      ? 'bg-[#061534] text-amber-300 shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Issues &amp; Concerns Inbox ({issues.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsAuthenticated(false);
                  setPasscode('');
                }}
                className="cursor-pointer rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Lock Portal
              </button>
            </div>

            {activeTab === 'activities' ? (
              <div className="space-y-8">
                {/* Create New Activity Post */}
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="mb-4 text-lg font-bold text-[#061534]">
                    Create New Activity Post
                  </h2>
                  <form onSubmit={handleCreatePost} className="space-y-4">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        Author
                      </label>
                      <input
                        type="text"
                        value={author}
                        onChange={(e) => setAuthor(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        Caption / Title &amp; Details
                      </label>
                      <textarea
                        rows={4}
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        placeholder="Write activity headline and summary..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Photos
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#061534] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d2558]">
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
                        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {newPhotoUrls.map((url, idx) => (
                            <div
                              key={`${url}-${idx}`}
                              className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                            >
                              <img
                                src={url}
                                alt={`New photo ${idx + 1}`}
                                className="h-32 w-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => removeNewPhoto(idx)}
                                aria-label={`Remove photo ${idx + 1}`}
                                className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white shadow hover:bg-rose-700"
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
                      className="cursor-pointer rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                    >
                      {posting ? 'Publishing...' : 'Publish Activity'}
                    </button>
                  </form>
                </section>

                {/* Existing Activity Posts */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#061534]">
                      Published Activities ({posts.length})
                    </h2>
                    <button
                      type="button"
                      onClick={loadActivities}
                      className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Refresh List
                    </button>
                  </div>

                  {loadingPosts ? (
                    <p className="text-sm text-slate-500">Loading activities...</p>
                  ) : posts.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                      No activity posts found.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {posts.map((post) => {
                        const isEditing = editingId === post.id;
                        const displayPhotos = getPostPhotos(post);

                        return (
                          <article
                            key={post.id}
                            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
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
                                    rows={5}
                                    value={editCaption}
                                    onChange={(e) => setEditCaption(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>

                                <div>
                                  <p className="mb-2 text-sm font-medium text-slate-700">
                                    Photos in this Post ({editPhotos.length})
                                  </p>

                                  {editPhotos.length > 0 && (
                                    <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                      {editPhotos.map((photoUrl, idx) => (
                                        <div
                                          key={`${photoUrl}-${idx}`}
                                          className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                                        >
                                          <img
                                            src={photoUrl}
                                            alt={`Post photo ${idx + 1}`}
                                            className="h-32 w-full object-cover"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => removeEditPhoto(idx)}
                                            aria-label={`Delete post photo ${idx + 1}`}
                                            className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white shadow hover:bg-rose-700"
                                          >
                                            &times;
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#061534] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d2558]">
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
                                  <p className="text-sm text-red-600">{editError}</p>
                                )}

                                <div className="flex flex-wrap gap-2 pt-2">
                                  <button
                                    type="button"
                                    disabled={savingEdit || uploadingEdit}
                                    onClick={() => handleSaveEdit(post.id)}
                                    className="cursor-pointer rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                                  >
                                    {savingEdit ? 'SAVING...' : 'SAVE CHANGES'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingEdit || uploadingEdit}
                                    onClick={cancelEditing}
                                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-3">
                                <div className="flex items-start justify-between gap-4">
                                  <div>
                                    <p className="whitespace-pre-line text-sm font-medium text-slate-900">
                                      {post.caption}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-500">
                                      {post.author} &bull; Created{' '}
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
                                      className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePost(post.id)}
                                      className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>

                                {displayPhotos.length > 0 && (
                                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    {displayPhotos.map((photoUrl, idx) => (
                                      <img
                                        key={`${photoUrl}-${idx}`}
                                        src={photoUrl}
                                        alt={`Activity photo ${idx + 1}`}
                                        className="h-32 w-full rounded-lg border border-slate-200 object-cover"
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
              /* Issues & Concerns Inbox Section */
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
                      Portal Submissions
                    </p>
                    <h2 className="mt-0.5 text-xl font-bold text-[#061534]">
                      Issues &amp; Concerns Inbox ({filteredIssues.length})
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={issueSearch}
                      onChange={(e) => setIssueSearch(e.target.value)}
                      placeholder="Search sender, LGU, category..."
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-[#061534] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={loadIssuesInbox}
                      className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Refresh Inbox
                    </button>
                  </div>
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
                        item.lguOrOffice || item.lgu || 'DILG Caraga / LGU Stakeholder';
                      const submittedDate = formatDisplayDate(
                        item.submittedAt || item.createdAt
                      );

                      return (
                        <article
                          key={item.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition hover:bg-white hover:shadow-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#061534]">
                                  {item.name || 'Anonymous / Stakeholder'}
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
                            <p className="mt-3 whitespace-pre-line rounded-lg border border-slate-200/80 bg-white p-3.5 text-sm leading-relaxed text-slate-700">
                              {item.message}
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
