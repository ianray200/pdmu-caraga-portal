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

function getPostPhotos(post: ActivityPost): string[] {
  if (Array.isArray(post.photos) && post.photos.length > 0) {
    return post.photos;
  }
  return post.imageUrl ? [post.imageUrl] : [];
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
  const [activeSection, setActiveSection] = useState<AdminSection>('inbox');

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

  // Activities State
  const [author, setAuthor] = useState('PDMU Caraga Admin');
  const [caption, setCaption] = useState('');
  const [newPhotoUrls, setNewPhotoUrls] = useState<string[]>([]);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [uploadingNew, setUploadingNew] = useState(false);
  const [posting, setPosting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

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
    setActiveSection('inbox');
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

    setUploadingNew(true);
    try {
      const uploadedUrls = await uploadFilesToR2(validFiles);
      setNewPhotoUrls((prev) => [...prev, ...uploadedUrls]);
      setFileNames((prev) => [...prev, ...validFiles.map((f) => f.name)]);
      setStatusMsg(`Uploaded ${uploadedUrls.length} photo(s).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingNew(false);
    }
  };

  const removeNewPhoto = (indexToRemove: number) => {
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

    setUploadingEdit(true);
    try {
      const uploadedUrls = await uploadFilesToR2(validFiles);
      setEditPhotos((prev) => [...prev, ...uploadedUrls]);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to upload photo(s).');
    } finally {
      setUploadingEdit(false);
    }
  };

  const removeEditPhoto = (indexToRemove: number) => {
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
        PDMU Web portal V.1 • DILG Caraga Region XIII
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
                className="text-xs font-bold text-rose-700 hover:underline"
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
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-[#061534]"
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
                  onClick={() => setActiveSection('inbox')}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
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
                  onClick={() => setActiveSection('activities')}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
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
                  onClick={() => setActiveSection('roles')}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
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
            <div className="lg:col-span-9">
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
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                              className={`w-full text-left rounded-xl border p-3.5 transition ${
                                isSelected
                                  ? 'border-[#061534] bg-slate-50 ring-1 ring-[#061534]'
                                  : 'border-slate-200 bg-white hover:bg-slate-50/60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-bold text-slate-700">
                                  {item.id}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${priorityBadgeClass(
                                    item.priority
                                  )}`}
                                >
                                  {item.priority}
                                </span>
                              </div>
                              <div className="mt-1 truncate text-sm font-bold text-slate-900">
                                {item.category}
                              </div>
                              <div className="truncate text-xs text-slate-500">
                                {item.name} • {item.lgu_or_office}
                              </div>
                              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                                <span className="font-semibold text-slate-600">
                                  {itemStatus}
                                </span>
                                <span>{item.submitted_at}</span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="lg:col-span-7">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                        {selectedIssue ? (
                          <>
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-[#061534]">
                                    {selectedIssue.id}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${priorityBadgeClass(
                                      selectedIssue.priority
                                    )}`}
                                  >
                                    {selectedIssue.priority}
                                  </span>
                                </div>
                                <h3 className="mt-1.5 text-lg font-bold text-slate-900">
                                  {selectedIssue.category}
                                </h3>
                                <p className="text-xs text-slate-600">
                                  {selectedIssue.lgu_or_office}
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                {activePermissions.canUpdateOrDeleteInbox ? (
                                  <>
                                    <select
                                      value={issueStatuses[selectedIssue.id] || 'Open'}
                                      onChange={(e) =>
                                        updateIssueStatus(
                                          selectedIssue.id,
                                          e.target.value as IssueStatus
                                        )
                                      }
                                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                                    >
                                      <option value="Open">Open</option>
                                      <option value="In Review">In Review</option>
                                      <option value="Resolved">Resolved</option>
                                    </select>

                                    {confirmDeleteIssueId === selectedIssue.id ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={deletingIssueId === selectedIssue.id}
                                          onClick={() => handleDeleteIssue(selectedIssue.id)}
                                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                                        >
                                          {deletingIssueId === selectedIssue.id
                                            ? 'Deleting...'
                                            : 'Confirm'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteIssueId(null)}
                                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                                        >
                                          Cancel
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDeleteIssueId(selectedIssue.id)
                                        }
                                        className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  <span className="rounded-lg bg-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                                    Status: {issueStatuses[selectedIssue.id] || 'Open'}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                              <div className="rounded-lg border border-slate-200 bg-white p-3">
                                <div className="text-[10px] font-bold uppercase text-slate-400">
                                  Submitted By
                                </div>
                                <div className="mt-0.5 font-semibold text-slate-900">
                                  {selectedIssue.name}
                                </div>
                              </div>
                              <div className="rounded-lg border border-slate-200 bg-white p-3">
                                <div className="text-[10px] font-bold uppercase text-slate-400">
                                  Email
                                </div>
                                <div className="mt-0.5 truncate font-semibold text-slate-900">
                                  {selectedIssue.email}
                                </div>
                              </div>
                              <div className="rounded-lg border border-slate-200 bg-white p-3">
                                <div className="text-[10px] font-bold uppercase text-slate-400">
                                  Submitted At
                                </div>
                                <div className="mt-0.5 font-semibold text-slate-900">
                                  {selectedIssue.submitted_at}
                                </div>
                              </div>
                            </div>

                            <div className="mt-4">
                              <div className="mb-1.5 text-xs font-bold text-slate-700">
                                Concern Details
                              </div>
                              <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-800">
                                {selectedIssue.message}
                              </div>
                            </div>
                          </>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Walay napili nga concern.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activeSection === 'activities' && (
                <div className="space-y-6">
                  {activePermissions.canManageActivities ? (
                    <section className="bg-white border-2 border-slate-200 rounded-2xl p-6 shadow-sm">
                      <h2 className="text-lg font-black text-[#061534] mb-4">
                        Create New Activity Post (Home Page)
                      </h2>

                      <form onSubmit={handlePublish} className="space-y-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Posted By
                          </label>
                          <input
                            type="text"
                            value={author}
                            onChange={(e) => setAuthor(e.target.value)}
                            className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Caption
                          </label>
                          <textarea
                            rows={4}
                            value={caption}
                            onChange={(e) => setCaption(e.target.value)}
                            required
                            placeholder="Write an update or caption for this activity..."
                            className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Upload Photo(s)
                          </label>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={uploadingNew}
                            onChange={handleNewPhotosSelect}
                            required={newPhotoUrls.length === 0}
                            className="block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#061534] file:text-white hover:file:bg-[#0d2558]"
                          />
                          {uploadingNew && (
                            <p className="text-[11px] font-semibold text-blue-800 mt-1">
                              Uploading photo(s)...
                            </p>
                          )}
                          {fileNames.length > 0 && (
                            <p className="text-[11px] text-slate-500 mt-1">
                              Uploaded ({fileNames.length}): {fileNames.join(', ')}
                            </p>
                          )}
                        </div>

                        {newPhotoUrls.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                            {newPhotoUrls.map((src, idx) => (
                              <div
                                key={idx}
                                className="relative rounded-xl overflow-hidden border-2 border-slate-200 bg-slate-100"
                              >
                                <img
                                  src={src}
                                  alt={`Preview ${idx + 1}`}
                                  className="w-full h-32 object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeNewPhoto(idx)}
                                  className="absolute top-1.5 right-1.5 bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {statusMsg && (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-bold text-[#061534]">
                            {statusMsg}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={posting || uploadingNew}
                          className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider px-6 py-3 rounded-xl shadow transition disabled:opacity-50 cursor-pointer"
                        >
                          {posting ? 'Publishing...' : 'Publish Activity Post'}
                        </button>
                      </form>
                    </section>
                  ) : (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-950">
                      View-only ra ang Region account sa Recent Activities sa Home Page.
                    </div>
                  )}

                  <section className="bg-white border-2 border-slate-200 rounded-2xl p-6 shadow-sm">
                    <h2 className="text-lg font-black text-[#061534] mb-4">
                      Recent Activities ({posts.length})
                    </h2>

                    {loadingPosts ? (
                      <p className="text-xs text-slate-500">Loading activities...</p>
                    ) : posts.length === 0 ? (
                      <p className="text-xs text-slate-500">No activity posts yet.</p>
                    ) : (
                      <div className="space-y-4">
                        {posts.map((post) => {
                          const postPhotos = getPostPhotos(post);
                          const isEditing = editingId === post.id;

                          return (
                            <div
                              key={post.id}
                              className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-slate-50/60 space-y-4"
                            >
                              {isEditing && activePermissions.canManageActivities ? (
                                <div className="space-y-4 bg-white p-4 rounded-xl border border-amber-300">
                                  <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-black text-[#061534]">
                                      Edit Activity Post
                                    </h3>
                                    <button
                                      type="button"
                                      onClick={cancelEditing}
                                      className="text-xs font-bold text-slate-500 hover:text-slate-800"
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
                                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                      Caption
                                    </label>
                                    <textarea
                                      rows={3}
                                      value={editCaption}
                                      onChange={(e) => setEditCaption(e.target.value)}
                                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                      Photos in this Post ({editPhotos.length})
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                                      {editPhotos.map((src, idx) => (
                                        <div
                                          key={idx}
                                          className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                                        >
                                          <img
                                            src={src}
                                            alt={`Post photo ${idx + 1}`}
                                            className="w-full h-24 object-cover"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => removeEditPhoto(idx)}
                                            className="absolute top-1 right-1 bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-bold px-1.5 py-0.5 rounded"
                                          >
                                            ✕
                                          </button>
                                        </div>
                                      ))}
                                    </div>

                                    <label className="inline-block bg-[#061534] hover:bg-[#0d2558] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">
                                      {uploadingEdit ? 'Uploading...' : '+ Add More Photos'}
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
                                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800">
                                      {editError}
                                    </div>
                                  )}

                                  <div className="flex items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      disabled={savingEdit || uploadingEdit}
                                      onClick={() => handleSaveEdit(post.id)}
                                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider px-5 py-2.5 rounded-xl shadow cursor-pointer disabled:opacity-50"
                                    >
                                      {savingEdit ? 'Saving...' : 'Save Changes'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={cancelEditing}
                                      className="bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                    <div className="space-y-1.5 flex-1">
                                      <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                                        {post.caption}
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        <strong className="text-[#061534]">
                                          {post.author}
                                        </strong>{' '}
                                        • {formatDisplayDate(post.createdAt)}
                                        {post.updatedAt
                                          ? ` • Updated: ${formatDisplayDate(post.updatedAt)}`
                                          : ''}
                                      </p>
                                    </div>

                                    {activePermissions.canManageActivities && (
                                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                                        <label className="text-xs font-bold text-[#061534] hover:text-amber-700 underline underline-offset-4 cursor-pointer">
                                          + Add Photos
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
                                          className="text-xs font-bold text-blue-800 hover:underline cursor-pointer"
                                        >
                                          Edit Post
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleDeleteActivity(post.id)}
                                          className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                                        >
                                          Delete
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {postPhotos.length > 0 && (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-1">
                                      {postPhotos.map((src, idx) => (
                                        <div
                                          key={idx}
                                          className="rounded-xl overflow-hidden border border-slate-200 bg-white"
                                        >
                                          <img
                                            src={src}
                                            alt={`${post.caption || 'Activity'} photo ${
                                              idx + 1
                                            }`}
                                            className="w-full h-28 object-cover"
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {activeSection === 'roles' && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
                  <div>
                    <h2 className="text-lg font-black text-[#061534]">
                      Roles &amp; Access Permissions
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ang Admin makabuhat sa tanan; ang Region account kay view-only lang.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {ROLE_CONFIGS.map((cfg) => {
                      const isCurrent = cfg.role === currentRole;
                      return (
                        <div
                          key={cfg.role}
                          className={`rounded-2xl border p-4 space-y-2.5 ${
                            isCurrent
                              ? 'border-[#061534] bg-slate-50 ring-1 ring-[#061534]'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-[#061534]">
                              {cfg.role}
                            </span>
                            {isCurrent && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">{cfg.description}</p>
                          <div className="rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-800">
                            Access Code: {cfg.code}
                          </div>
                          <ul className="space-y-1 text-[11px] text-slate-700 pt-1">
                            <li>
                              {cfg.canViewInbox ? '✓' : '✕'} View Concerns Inbox &amp; Recent Activities
                            </li>
                            <li>
                              {cfg.canUpdateOrDeleteInbox ? '✓' : '✕'} Update Status &amp; Delete Issues
                            </li>
                            <li>
                              {cfg.canManageActivities ? '✓' : '✕'} Post, Edit &amp; Delete Home Page Activities
                            </li>
                            <li>
                              {cfg.canManageRoles ? '✓' : '✕'} Full Admin Control
                            </li>
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
