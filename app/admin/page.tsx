'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

type PortalRole = 'Admin' | 'Region (View Only)';
type AdminSection = 'inbox' | 'activities' | 'roles';
type IssueStatus = 'Open' | 'In Review' | 'Resolved';

export interface ActivityPost {
  id: string;
  caption: string;
  photos: string[];
  imageUrl?: string;
  author: string;
  createdAt: string;
  updatedAt?: string;
}

export interface IssueRecord {
  id: string;
  name: string;
  email: string;
  lgu_or_office: string;
  category: string;
  priority: string;
  message: string;
  submitted_at: string;
  created_at?: string;
}

interface RoleConfigItem {
  role: PortalRole;
  code: string;
  description: string;
  canViewInbox: boolean;
  canUpdateOrDeleteInbox: boolean;
  canManageActivities: boolean;
  canManageRoles: boolean;
}

const STORAGE_KEY = 'pdmu_recent_activities_v1';
const ISSUE_STATUS_KEY = 'pdmu_issue_statuses_v1';
const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB per photo

const ROLE_CONFIGS: RoleConfigItem[] = [
  {
    role: 'Admin',
    code: 'PDMU-ADMIN-2026',
    description:
      'Full access: maka-review/delete sa concerns inbox, maka-post/edit sa Home Page recent activities, ug maka-manage sa roles.',
    canViewInbox: true,
    canUpdateOrDeleteInbox: true,
    canManageActivities: true,
    canManageRoles: true,
  },
  {
    role: 'Region (View Only)',
    code: 'PDMU-REGION-2026',
    description:
      'View-only access para sa regional stakeholders: makabasa sa concerns inbox ug recent activities, pero dili maka-edit, delete, o mag-post.',
    canViewInbox: true,
    canUpdateOrDeleteInbox: false,
    canManageActivities: false,
    canManageRoles: false,
  },
];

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
    if (file.size > MAX_PHOTO_SIZE) {
      onError(`"${file.name}" exceeds 5 MB. Please choose a smaller image.`);
      return [];
    }
    validFiles.push(file);
  }
  return validFiles;
}

function createLocalPreviews(files: File[]): string[] {
  return files.map((file) => URL.createObjectURL(file));
}

function getPostPhotos(post: ActivityPost): string[] {
  if (Array.isArray(post.photos) && post.photos.length > 0) {
    return post.photos.filter(
      (src): src is string => typeof src === 'string' && src.trim().length > 0
    );
  }
  return post.imageUrl && post.imageUrl.trim().length > 0 ? [post.imageUrl.trim()] : [];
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

function priorityBadgeClass(priority: string) {
  switch (priority.toLowerCase()) {
    case 'urgent':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'high':
      return 'bg-amber-100 text-amber-900 border-amber-200';
    case 'low':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-blue-50 text-blue-900 border-blue-200';
  }
}

async function uploadFilesToR2(files: File[]): Promise<string[]> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }

  const res = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to upload photo(s).');
  }

  if (Array.isArray(data.urls) && data.urls.length > 0) {
    return data.urls;
  }
  if (typeof data.url === 'string' && data.url.length > 0) {
    return [data.url];
  }
  throw new Error('Upload succeeded but no public photo URLs were returned.');
}

export default function AdminPortalPage() {
  // Auth & Role State
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentRole, setCurrentRole] = useState<PortalRole>('Admin');
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<AdminSection>('activities');

  // Inbox State
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [loadingIssues, setLoadingIssues] = useState(false);
  const [issuesError, setIssuesError] = useState<string | null>(null);
  const [issuesNotice, setIssuesNotice] = useState<string | null>(null);
  const [issueSearch, setIssueSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [confirmDeleteIssueId, setConfirmDeleteIssueId] = useState<string | null>(null);
  const [deletingIssueId, setDeletingIssueId] = useState<string | null>(null);
  const [issueStatuses, setIssueStatuses] = useState<Record<string, IssueStatus>>({});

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

  const activePermissions = useMemo(
    () => ROLE_CONFIGS.find((r) => r.role === currentRole) || ROLE_CONFIGS[1],
    [currentRole]
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ISSUE_STATUS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setIssueStatuses(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updateIssueStatus = (issueId: string, status: IssueStatus) => {
    if (!activePermissions.canUpdateOrDeleteInbox) return;
    setIssueStatuses((prev) => {
      const next = { ...prev, [issueId]: status };
      try {
        window.localStorage.setItem(ISSUE_STATUS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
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

  const fetchIssues = async (preferredId?: string | null) => {
    setLoadingIssues(true);
    setIssuesError(null);
    try {
      const res = await fetch('/api/issues', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Failed to load issues inbox.');
      }
      const list: IssueRecord[] = Array.isArray(data.issues) ? data.issues : [];
      setIssues(list);
      if (list.length === 0) {
        setSelectedIssueId(null);
      } else if (preferredId && list.some((i) => i.id === preferredId)) {
        setSelectedIssueId(preferredId);
      } else if (!selectedIssueId || !list.some((i) => i.id === selectedIssueId)) {
        setSelectedIssueId(list[0].id);
      }
    } catch (err) {
      setIssuesError(err instanceof Error ? err.message : 'Unable to fetch issues.');
    } finally {
      setLoadingIssues(false);
    }
  };

  const fetchActivities = async () => {
    setLoadingPosts(true);
    try {
      const res = await fetch('/api/activities', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Failed to load activities from server');
      }
      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data.activities)
          ? data.activities
          : [];
      const normalized: ActivityPost[] = list.map((item: ActivityPost) => ({
        ...item,
        photos: getPostPhotos(item),
      }));
      setPosts(normalized);
      saveLocalCache(normalized);
    } catch {
      setPosts(loadLocalCache());
    } finally {
      setLoadingPosts(false);
    }
  };

  useEffect(() => {
    fetchActivities();
    fetchIssues(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = passcode.trim();
    const matchedRole = ROLE_CONFIGS.find((r) => r.code === cleanCode);

    if (!matchedRole) {
      setAuthError('Invalid access code.');
      return;
    }

    setAuthError(null);
    setCurrentRole(matchedRole.role);
    setIsAuthenticated(true);
    setPasscode('');
    setActiveSection('activities');
  };

  const filteredIssues = useMemo(() => {
    const q = issueSearch.trim().toLowerCase();
    return issues.filter((item) => {
      const matchesPriority =
        priorityFilter === 'All' ||
        String(item.priority || '').toLowerCase() === priorityFilter.toLowerCase();
      if (!matchesPriority) return false;
      if (!q) return true;
      return (
        String(item.id || '').toLowerCase().includes(q) ||
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.email || '').toLowerCase().includes(q) ||
        String(item.lgu_or_office || '').toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q) ||
        String(item.message || '').toLowerCase().includes(q)
      );
    });
  }, [issues, issueSearch, priorityFilter]);

  const selectedIssue = useMemo(() => {
    if (!filteredIssues.length) return null;
    return filteredIssues.find((i) => i.id === selectedIssueId) || filteredIssues[0];
  }, [filteredIssues, selectedIssueId]);

  const handleDeleteIssue = async (issueId: string) => {
    if (!activePermissions.canUpdateOrDeleteInbox) {
      setIssuesError('View-only ra ang Region account ug dili maka-delete og issues.');
      return;
    }

    setDeletingIssueId(issueId);
    setIssuesError(null);
    setIssuesNotice(null);

    try {
      const res = await fetch(`/api/issues?id=${encodeURIComponent(issueId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Failed to delete issue.');
      }

      const remaining = issues.filter((item) => item.id !== issueId);
      setIssues(remaining);
      setConfirmDeleteIssueId(null);
      if (selectedIssueId === issueId) {
        setSelectedIssueId(remaining.length > 0 ? remaining[0].id : null);
      }
      setIssuesNotice(`Na-delete na ang concern (${issueId}).`);
    } catch (err) {
      setIssuesError(err instanceof Error ? err.message : 'Unable to delete issue.');
    } finally {
      setDeletingIssueId(null);
    }
  };

  const handleNewPhotosSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setStatusMsg(null);
    const validFiles = validateImageFiles(e.target.files, (errMsg) => setStatusMsg(errMsg));
    e.target.value = '';
    if (validFiles.length === 0) return;

    const localPreviews = createLocalPreviews(validFiles);
    setNewPhotoUrls((prev) => [...prev, ...localPreviews]);
    setFileNames((prev) => [...prev, ...validFiles.map((f) => f.name)]);
    setUploadingNew(true);

    try {
      const uploadedUrls = await uploadFilesToR2(validFiles);
      setNewPhotoUrls((prev) => {
        const withoutTemp = prev.filter((url) => !localPreviews.includes(url));
        return [...withoutTemp, ...uploadedUrls];
      });
      localPreviews.forEach((u) => URL.revokeObjectURL(u));
      setStatusMsg(`Uploaded ${uploadedUrls.length} photo(s).`);
    } catch (err) {
      setNewPhotoUrls((prev) => prev.filter((url) => !localPreviews.includes(url)));
      setFileNames((prev) => prev.slice(0, prev.length - validFiles.length));
      localPreviews.forEach((u) => URL.revokeObjectURL(u));
      setStatusMsg(err instanceof Error ? err.message : 'Photo upload failed.');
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

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePermissions.canManageActivities) {
      setStatusMsg('View-only ra ang Region account ug dili maka-post og activities.');
      return;
    }
    if (uploadingNew) {
      setStatusMsg('Please wait for photo upload to finish.');
      return;
    }
    if (newPhotoUrls.length === 0) {
      setStatusMsg('Please upload at least one photo before publishing.');
      return;
    }

    setPosting(true);
    setStatusMsg(null);

    const newPost: ActivityPost = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      caption: caption.trim(),
      photos: newPhotoUrls,
      imageUrl: newPhotoUrls[0],
      author: author.trim() || 'PDMU Caraga Admin',
      createdAt: new Date().toISOString(),
    };

    try {
      const res = await fetch('/api/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newPost),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to publish activity.');
      }

      const savedPost: ActivityPost = {
        ...(data.activity || data.post || newPost),
        photos: getPostPhotos(data.activity || data.post || newPost),
      };

      const updated = [savedPost, ...posts];
      setPosts(updated);
      saveLocalCache(updated);

      setCaption('');
      setNewPhotoUrls([]);
      setFileNames([]);
      setStatusMsg('Activity published! Makita na kini sa Home Page.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to publish post.');
    } finally {
      setPosting(false);
    }
  };

  const startEditing = (post: ActivityPost) => {
    if (!activePermissions.canManageActivities) return;
    setEditingId(post.id);
    setEditAuthor(post.author || 'PDMU Caraga Admin');
    setEditCaption(post.caption || '');
    setEditPhotos(getPostPhotos(post));
    setEditError(null);
  };

  const cancelEditing = () => {
    editPhotos.forEach((url) => {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    });
    setEditingId(null);
    setEditAuthor('');
    setEditCaption('');
    setEditPhotos([]);
    setEditError(null);
  };

  const handleEditPhotosAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditError(null);
    const validFiles = validateImageFiles(e.target.files, (errMsg) => setEditError(errMsg));
    e.target.value = '';
    if (validFiles.length === 0) return;

    const localPreviews = createLocalPreviews(validFiles);
    setEditPhotos((prev) => [...prev, ...localPreviews]);
    setUploadingEdit(true);

    try {
      const uploadedUrls = await uploadFilesToR2(validFiles);
      setEditPhotos((prev) => {
        const withoutTemp = prev.filter((url) => !localPreviews.includes(url));
        return [...withoutTemp, ...uploadedUrls];
      });
      localPreviews.forEach((u) => URL.revokeObjectURL(u));
    } catch (err) {
      setEditPhotos((prev) => prev.filter((url) => !localPreviews.includes(url)));
      localPreviews.forEach((u) => URL.revokeObjectURL(u));
      setEditError(err instanceof Error ? err.message : 'Unable to upload photo(s).');
    } finally {
      setUploadingEdit(false);
    }
  };

  const removeEditPhoto = (indexToRemove: number) => {
    const target = editPhotos[indexToRemove];
    if (target && target.startsWith('blob:')) {
      URL.revokeObjectURL(target);
    }
    setEditPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSaveEdit = async (postId: string) => {
    if (!activePermissions.canManageActivities) return;
    if (uploadingEdit) {
      setEditError('Please wait for photo upload to finish.');
      return;
    }
    if (editPhotos.length === 0) {
      setEditError('A post must have at least one photo.');
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    const payload: Partial<ActivityPost> = {
      id: postId,
      author: editAuthor.trim() || 'PDMU Caraga Admin',
      caption: editCaption.trim(),
      photos: editPhotos,
      imageUrl: editPhotos[0],
      updatedAt: new Date().toISOString(),
    };

    try {
      const res = await fetch(`/api/activities/${encodeURIComponent(postId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to update activity post.');
      }

      const updated = posts.map((p) => {
        if (p.id !== postId) return p;
        const merged = data.activity ? { ...p, ...data.activity } : { ...p, ...payload };
        return { ...merged, photos: getPostPhotos(merged) };
      });

      setPosts(updated);
      saveLocalCache(updated);
      setStatusMsg('Activity post updated!');
      cancelEditing();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickAddPhotos = async (postId: string, files: FileList | null) => {
    if (!activePermissions.canManageActivities) return;
    setStatusMsg(null);
    const validFiles = validateImageFiles(files, (errMsg) => setStatusMsg(errMsg));
    if (validFiles.length === 0) return;

    setUploadingEdit(true);
    try {
      const uploadedUrls = await uploadFilesToR2(validFiles);
      const targetPost = posts.find((p) => p.id === postId);
      if (!targetPost) return;

      const mergedPhotos = [...getPostPhotos(targetPost), ...uploadedUrls];
      const updatedFields = {
        photos: mergedPhotos,
        imageUrl: mergedPhotos[0],
        updatedAt: new Date().toISOString(),
      };

      const res = await fetch(`/api/activities/${encodeURIComponent(postId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedFields),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to add photo(s).');
      }

      const updated = posts.map((p) => {
        if (p.id !== postId) return p;
        const merged = data.activity ? { ...p, ...data.activity } : { ...p, ...updatedFields };
        return { ...merged, photos: getPostPhotos(merged) };
      });

      setPosts(updated);
      saveLocalCache(updated);
      setStatusMsg(`Added ${uploadedUrls.length} photo(s) to the post.`);

      if (editingId === postId) {
        setEditPhotos(mergedPhotos);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to add photo(s).');
    } finally {
      setUploadingEdit(false);
    }
  };

  const handleDeleteActivity = async (id: string) => {
    if (!activePermissions.canManageActivities) return;
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/activities/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'Failed to delete post.');
      }

      const updated = posts.filter((p) => p.id !== id);
      setPosts(updated);
      saveLocalCache(updated);
      setStatusMsg('Activity post deleted.');
      if (editingId === id) {
        cancelEditing();
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to delete post.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <div className="bg-[#061534] text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.2 • DILG Caraga Region XIII
      </div>
      <Navbar />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="text-xs font-semibold text-blue-800 hover:underline">
            ← Back to Home
          </Link>
          {isAuthenticated && (
            <div className="flex items-center gap-3">
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                  currentRole === 'Admin'
                    ? 'bg-amber-100 text-amber-950'
                    : 'bg-slate-200 text-slate-800'
                }`}
              >
                {currentRole}
              </span>
              <button
                type="button"
                onClick={() => setIsAuthenticated(false)}
                className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>

        <div className="w-full bg-[#061534] text-white rounded-2xl p-6 sm:p-7 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-2">
            PDMU Caraga Admin Workspace
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Admin Control Center
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 mt-1">
            Concerns Inbox, Home Page Recent Activities, ug Team Roles sa usa ka lugar.
          </p>
        </div>

        {!isAuthenticated ? (
          <div className="bg-white border-2 border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm max-w-md mx-auto">
            <h2 className="text-lg font-black text-[#061534]">Portal Sign-In</h2>
            <p className="text-xs text-slate-500 mt-1">
              Isulod ang access code para sa Admin o Region (View Only).
            </p>

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Access Code
                </label>
                <div className="relative">
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    required
                    placeholder="Enter access code"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 pr-12 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-[#061534] cursor-pointer"
                  >
                    {showPasscode ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              {authError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                className="w-full bg-[#061534] hover:bg-[#0d2558] text-white text-xs font-extrabold uppercase tracking-wider py-3 rounded-xl shadow-sm transition cursor-pointer"
              >
                Continue →
              </button>
            </form>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Sidebar */}
            <aside className="lg:col-span-3 space-y-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-1">
                <button
                  type="button"
                  onClick={() => setActiveSection('activities')}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition cursor-pointer ${
                    activeSection === 'activities'
                      ? 'bg-[#061534] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>Recent Activities</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${
                      activeSection === 'activities'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {posts.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('inbox')}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition cursor-pointer ${
                    activeSection === 'inbox'
                      ? 'bg-[#061534] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>Concerns Inbox</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${
                      activeSection === 'inbox'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {issues.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('roles')}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition cursor-pointer ${
                    activeSection === 'roles'
                      ? 'bg-[#061534] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>Roles</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-700">
                    {ROLE_CONFIGS.length}
                  </span>
                </button>
              </div>

              {!activePermissions.canUpdateOrDeleteInbox && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <div className="font-bold">Region (View Only)</div>
                  <p className="mt-1 text-[11px] leading-relaxed">
                    Makatan-aw ka sa concerns inbox ug recent activities, pero naka-disable ang pag-edit, pag-post, ug pag-delete.
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm text-xs space-y-1.5">
                <div className="font-bold text-[#061534]">Quick Links</div>
                <div>
                  <Link href="/" className="text-blue-800 hover:underline">
                    → View Home Page
                  </Link>
                </div>
                <div>
                  <Link href="/issues-and-concerns" className="text-blue-800 hover:underline">
                    → Public Concern Form
                  </Link>
                </div>
              </div>
            </aside>

            {/* Right Main Workspace */}
            <div className="lg:col-span-9 space-y-6">
              {activeSection === 'activities' && (
                <>
                  {/* Create New Activity Post */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 mb-5">
                      <div>
                        <h2 className="text-lg font-black text-[#061534]">
                          Publish Recent Activity
                        </h2>
                        <p className="text-xs text-slate-500">
                          Mag-upload og photo(s) sa Cloudflare R2 ug i-save sa Supabase para makita sa tanang devices.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={fetchActivities}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {loadingPosts ? 'Refreshing...' : 'Refresh Posts'}
                      </button>
                    </div>

                    {statusMsg && (
                      <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-950">
                        {statusMsg}
                      </div>
                    )}

                    <form onSubmit={handlePublish} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Posted By
                        </label>
                        <input
                          type="text"
                          value={author}
                          onChange={(e) => setAuthor(e.target.value)}
                          disabled={!activePermissions.canManageActivities}
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Caption
                        </label>
                        <textarea
                          rows={3}
                          value={caption}
                          onChange={(e) => setCaption(e.target.value)}
                          disabled={!activePermissions.canManageActivities}
                          placeholder="Write activity details or update caption..."
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Upload Photos (Max 5 MB each)
                        </label>
                        <label className="inline-flex items-center gap-2 rounded-xl bg-[#061534] hover:bg-[#0d2558] text-white text-xs font-bold px-4 py-2.5 cursor-pointer transition">
                          <span>{uploadingNew ? 'Uploading...' : '+ Choose Photos'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={!activePermissions.canManageActivities || uploadingNew}
                            onChange={handleNewPhotosSelect}
                            className="hidden"
                          />
                        </label>

                        {newPhotoUrls.length > 0 && (
                          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {newPhotoUrls.map((src, idx) => (
                              <div
                                key={`${src}-${idx}`}
                                className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                              >
                                <img
                                  src={src}
                                  alt={fileNames[idx] || `New photo ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeNewPhoto(idx)}
                                  aria-label="Remove photo"
                                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center justify-center shadow cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={!activePermissions.canManageActivities || uploadingNew || posting}
                        className="rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black uppercase tracking-wider px-5 py-3 shadow-sm transition cursor-pointer"
                      >
                        {posting ? 'Publishing...' : 'Publish Activity Post'}
                      </button>
                    </form>
                  </section>

                  {/* Existing Activity Posts */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="text-lg font-black text-[#061534] mb-4">
                      Recent Activities ({posts.length})
                    </h2>

                    {loadingPosts ? (
                      <div className="text-xs text-slate-500">Nag-load sa activities...</div>
                    ) : posts.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 p-5 text-xs text-slate-500 text-center">
                        Walay posts pa.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {posts.map((post) => {
                          const isEditing = editingId === post.id;
                          const postPhotos = getPostPhotos(post);

                          return (
                            <div
                              key={post.id}
                              className="rounded-2xl border border-slate-200 p-4 sm:p-5 bg-slate-50/40"
                            >
                              {isEditing ? (
                                <div className="space-y-4 bg-amber-50/40 border border-amber-300 rounded-xl p-4">
                                  <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-black text-[#061534]">
                                      Edit Activity Post
                                    </h3>
                                    <button
                                      type="button"
                                      onClick={cancelEditing}
                                      className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>

                                  <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                      Posted By
                                    </label>
                                    <input
                                      type="text"
                                      value={editAuthor}
                                      onChange={(e) => setEditAuthor(e.target.value)}
                                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                      Caption
                                    </label>
                                    <textarea
                                      rows={4}
                                      value={editCaption}
                                      onChange={(e) => setEditCaption(e.target.value)}
                                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                                    />
                                  </div>

                                  <div>
                                    <div className="text-xs font-bold text-slate-700 mb-2">
                                      Photos in this Post ({editPhotos.length})
                                    </div>

                                    {editPhotos.length > 0 && (
                                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                                        {editPhotos.map((src, idx) => (
                                          <div
                                            key={`${src}-${idx}`}
                                            className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                                          >
                                            <img
                                              src={src}
                                              alt={`Post photo ${idx + 1}`}
                                              className="w-full h-full object-cover"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => removeEditPhoto(idx)}
                                              aria-label="Remove photo"
                                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center justify-center shadow cursor-pointer"
                                            >
                                              ×
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    <label className="inline-flex items-center gap-2 rounded-xl bg-[#061534] hover:bg-[#0d2558] text-white text-xs font-bold px-4 py-2.5 cursor-pointer transition">
                                      <span>{uploadingEdit ? 'Uploading...' : '+ Add More Photos'}</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        disabled={uploadingEdit}
                                        onChange={handleEditPhotosAdd}
                                        className="hidden"
                                      />
                                    </label>
                                  </div>

                                  {editError && (
                                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
                                      {editError}
                                    </div>
                                  )}

                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      disabled={uploadingEdit || savingEdit}
                                      onClick={() => handleSaveEdit(post.id)}
                                      className="rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black uppercase tracking-wider px-5 py-2.5 cursor-pointer"
                                    >
                                      {savingEdit ? 'Saving...' : 'SAVE CHANGES'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={cancelEditing}
                                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                      <div className="text-xs font-bold text-slate-700">
                                        {post.author || 'PDMU Caraga Admin'} •{' '}
                                        <span className="font-normal text-slate-500">
                                          {formatDisplayDate(post.updatedAt || post.createdAt)}
                                        </span>
                                      </div>
                                      <p className="mt-1.5 text-sm text-slate-800 whitespace-pre-line">
                                        {post.caption}
                                      </p>
                                    </div>

                                    {activePermissions.canManageActivities && (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <label className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
                                          <span>+ Add Photos</span>
                                          <input
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            disabled={uploadingEdit}
                                            onChange={(e) => {
                                              handleQuickAddPhotos(post.id, e.target.files);
                                              e.target.value = '';
                                            }}
                                            className="hidden"
                                          />
                                        </label>

                                        <button
                                          type="button"
                                          onClick={() => startEditing(post)}
                                          className="rounded-lg bg-blue-900 hover:bg-blue-800 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                                        >
                                          Edit Post
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleDeleteActivity(post.id)}
                                          className="rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-1.5 text-xs font-bold cursor-pointer"
                                        >
                                          Delete
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {postPhotos.length > 0 && (
                                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                      {postPhotos.map((src, idx) => (
                                        <div
                                          key={`${src}-${idx}`}
                                          className="aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                                        >
                                          <img
                                            src={src}
                                            alt={`Activity photo ${idx + 1}`}
                                            className="w-full h-full object-cover"
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              )}

              {activeSection === 'inbox' && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-lg font-black text-[#061534]">
                        Concerns Inbox ({filteredIssues.length})
                      </h2>
                      <p className="text-xs text-slate-500">
                        {activePermissions.canUpdateOrDeleteInbox
                          ? 'Pilia ang item sa wala aron ma-review, ma-update status, o ma-delete.'
                          : 'View-only mode para sa Region account.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fetchIssues(selectedIssueId)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {loadingIssues ? 'Refreshing...' : 'Refresh'}
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <input
                      type="text"
                      value={issueSearch}
                      onChange={(e) => setIssueSearch(e.target.value)}
                      placeholder="Search ID, sender, LGU, or message..."
                      className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-[#061534] focus:outline-none"
                    />
                    <select
                      value={priorityFilter}
                      onChange={(e) => setPriorityFilter(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-[#061534] focus:outline-none"
                    >
                      <option value="All">All Priorities</option>
                      <option value="Urgent">Urgent</option>
                      <option value="High">High</option>
                      <option value="Normal">Normal</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>

                  {issuesError && (
                    <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
                      {issuesError}
                    </div>
                  )}

                  {issuesNotice && (
                    <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                      {issuesNotice}
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="lg:col-span-5 max-h-[520px] overflow-y-auto pr-1 space-y-2">
                      {loadingIssues && issues.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 p-4 text-xs text-slate-500">
                          Nag-load sa concerns...
                        </div>
                      ) : filteredIssues.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 p-4 text-xs text-slate-500">
                          Walay nakit-an nga concerns.
                        </div>
                      ) : (
                        filteredIssues.map((item) => {
                          const isSelected = selectedIssue?.id === item.id;
                          const itemStatus: IssueStatus = issueStatuses[item.id] || 'Open';
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSelectedIssueId(item.id);
                                setConfirmDeleteIssueId(null);
                              }}
                              className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                                isSelected
                                  ? 'border-[#061534] bg-blue-50/50'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-[#061534] truncate">
                                  {item.name || 'Anonymous'}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${priorityBadgeClass(
                                    item.priority || 'Normal'
                                  )}`}
                                >
                                  {item.priority || 'Normal'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                {item.lgu_or_office || 'N/A'} • {itemStatus}
                              </div>
                              <p className="text-xs text-slate-700 mt-1.5 line-clamp-2">
                                {item.message}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="lg:col-span-7">
                      {!selectedIssue ? (
                        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                          Pilia ang usa ka concern sa wala aron makita ang detalye.
                        </div>
                      ) : (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                            <div>
                              <div className="text-xs font-semibold text-slate-400">
                                ID: {selectedIssue.id}
                              </div>
                              <h3 className="text-base font-black text-[#061534]">
                                {selectedIssue.name || 'Anonymous'}
                              </h3>
                              <div className="text-xs text-slate-600">
                                {selectedIssue.email} • {selectedIssue.lgu_or_office}
                              </div>
                            </div>

                            {activePermissions.canUpdateOrDeleteInbox && (
                              <select
                                value={issueStatuses[selectedIssue.id] || 'Open'}
                                onChange={(e) =>
                                  updateIssueStatus(
                                    selectedIssue.id,
                                    e.target.value as IssueStatus
                                  )
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800"
                              >
                                <option value="Open">Open</option>
                                <option value="In Review">In Review</option>
                                <option value="Resolved">Resolved</option>
                              </select>
                            )}
                          </div>

                          <div className="text-xs text-slate-500">
                            Category: <span className="font-semibold text-slate-700">{selectedIssue.category || 'General'}</span> •{' '}
                            {formatDisplayDate(selectedIssue.submitted_at || selectedIssue.created_at)}
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800 whitespace-pre-line">
                            {selectedIssue.message}
                          </div>

                          {activePermissions.canUpdateOrDeleteInbox && (
                            <div className="pt-2">
                              {confirmDeleteIssueId === selectedIssue.id ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={deletingIssueId === selectedIssue.id}
                                    onClick={() => handleDeleteIssue(selectedIssue.id)}
                                    className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
                                  >
                                    {deletingIssueId === selectedIssue.id
                                      ? 'Deleting...'
                                      : 'Confirm Delete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteIssueId(null)}
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteIssueId(selectedIssue.id)}
                                  className="rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3.5 py-2 text-xs font-bold cursor-pointer"
                                >
                                  Delete Concern
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {activeSection === 'roles' && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 space-y-4">
                  <h2 className="text-lg font-black text-[#061534]">Portal Roles</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {ROLE_CONFIGS.map((cfg) => (
                      <div
                        key={cfg.role}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2"
                      >
                        <div className="text-sm font-black text-[#061534]">{cfg.role}</div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {cfg.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="bg-slate-900 text-slate-400 text-xs font-medium py-5 px-4 text-center border-t border-slate-800">
        PDMU Webportal V.2 • DILG Caraga Region XIII
      </footer>
    </div>
  );
}
