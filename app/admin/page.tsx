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

const STORAGE_KEY = 'pdmu_recent_activities_v1';
const ADMIN_TEMP_PASSCODE = 'PDMU-ADMIN-2026';
const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB per photo
const FALLBACK_R2_BASE = 'https://pub-72467614935f416d90c8edd327bafe6f.r2.dev';

function normalizePhotoUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/^["'`]+|["'`]+$/g, '');
  if (!trimmed) return '';

  const mdMatch = trimmed.match(/\((https?:\/\/[^\s)]+)\)/i);
  const candidate = mdMatch ? mdMatch[1] : trimmed;

  const urlMatch = candidate.match(/https?:\/\/[^\s\]\)"'`]+/i);
  if (urlMatch) {
    return urlMatch[0];
  }

  const cleanPath = candidate.replace(/^\/+/, '');
  if (!cleanPath) return '';
  return cleanPath.startsWith('activities/')
    ? `${FALLBACK_R2_BASE}/${cleanPath}`
    : `${FALLBACK_R2_BASE}/activities/${cleanPath}`;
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
    if (file.size > MAX_PHOTO_SIZE) {
      onError(`"${file.name}" exceeds 5 MB. Please choose a smaller image.`);
      return [];
    }
    validFiles.push(file);
  }
  return validFiles;
}

function getPostPhotos(post: ActivityPost): string[] {
  const rawList =
    Array.isArray(post.photos) && post.photos.length > 0
      ? post.photos
      : post.imageUrl
        ? [post.imageUrl]
        : [];

  return rawList.map(normalizePhotoUrl).filter(Boolean);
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

async function uploadFilesToR2(files: File[]): Promise<string[]> {
  const uploadedUrls: string[] = [];

  for (const file of files) {
    const formData = new FormData();
    formData.append('files', file);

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
          : rawText.trim() || `HTTP ${res.status} from /api/upload`;
      throw new Error(`${file.name}: ${serverError}`);
    }

    if (Array.isArray(data.urls) && data.urls.length > 0) {
      uploadedUrls.push(
        ...(data.urls as string[]).map(normalizePhotoUrl).filter(Boolean)
      );
    } else if (typeof data.url === 'string' && data.url.length > 0) {
      const cleanUrl = normalizePhotoUrl(data.url);
      if (cleanUrl) uploadedUrls.push(cleanUrl);
    } else {
      throw new Error(`Upload succeeded for "${file.name}" but no public photo URLs were returned.`);
    }
  }

  return uploadedUrls;
}

export default function AdminActivitiesPage() {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // New Post State
  const [author, setAuthor] = useState('PDMU Caraga Admin');
  const [caption, setCaption] = useState('');
  const [newPhotoUrls, setNewPhotoUrls] = useState<string[]>([]);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [uploadingNew, setUploadingNew] = useState(false);
  const [posting, setPosting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Edit Post State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAuthor, setEditAuthor] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editPhotos, setEditPhotos] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [uploadingEdit, setUploadingEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [posts, setPosts] = useState<ActivityPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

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
  }, []);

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
    const validFiles = validateImageFiles(e.target.files, (errMsg) => setStatusMsg(errMsg));
    e.target.value = '';
    if (validFiles.length === 0) return;

    setUploadingNew(true);
    try {
      const uploadedUrls = await uploadFilesToR2(validFiles);
      setNewPhotoUrls((prev) => [...prev, ...uploadedUrls]);
      setFileNames((prev) => [...prev, ...validFiles.map((f) => f.name)]);
      setStatusMsg(`Uploaded ${uploadedUrls.length} photo(s) to cloud storage.`);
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

    const cleanPhotos = newPhotoUrls.map(normalizePhotoUrl).filter(Boolean);
    const newPost: ActivityPost = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      caption: caption.trim(),
      photos: cleanPhotos,
      imageUrl: cleanPhotos[0],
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
        throw new Error(data?.error || 'Failed to publish activity to backend.');
      }

      const rawSaved = data.activity || data.post || newPost;
      const savedPhotos = getPostPhotos(rawSaved);
      const savedPost: ActivityPost = {
        ...rawSaved,
        photos: savedPhotos,
        imageUrl: savedPhotos[0],
      };

      const updated = [savedPost, ...posts];
      setPosts(updated);
      saveLocalCache(updated);

      setCaption('');
      setNewPhotoUrls([]);
      setFileNames([]);
      setStatusMsg('Activity published! Now synced across Home Page and all devices.');
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? err.message
          : 'Unable to publish post. Ensure /api/activities backend is configured.'
      );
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
      setEditError(err instanceof Error ? err.message : 'Unable to upload additional photo(s).');
    } finally {
      setUploadingEdit(false);
    }
  };

  const removeEditPhoto = (indexToRemove: number) => {
    setEditPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSaveEdit = async (postId: string) => {
    if (uploadingEdit) {
      setEditError('Please wait for photo upload to finish.');
      return;
    }
    const cleanPhotos = editPhotos.map(normalizePhotoUrl).filter(Boolean);
    if (cleanPhotos.length === 0) {
      setEditError('A post must have at least one photo.');
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    const payload: Partial<ActivityPost> = {
      id: postId,
      author: editAuthor.trim() || 'PDMU Caraga Admin',
      caption: editCaption.trim(),
      photos: cleanPhotos,
      imageUrl: cleanPhotos[0],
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
        const mergedPhotos = getPostPhotos(merged);
        return { ...merged, photos: mergedPhotos, imageUrl: mergedPhotos[0] };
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
        throw new Error(data?.error || 'Failed to add photo(s) to post.');
      }

      const updated = posts.map((p) => {
        if (p.id !== postId) return p;
        const merged = data.activity ? { ...p, ...data.activity } : { ...p, ...updatedFields };
        const finalPhotos = getPostPhotos(merged);
        return { ...merged, photos: finalPhotos, imageUrl: finalPhotos[0] };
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

  const handleDelete = async (id: string) => {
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

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link href="/" className="text-xs font-semibold text-blue-800 hover:underline">
            ← Back to Home
          </Link>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setIsAuthenticated(false)}
              className="text-xs font-bold text-rose-700 hover:underline"
            >
              Lock Admin View
            </button>
          )}
        </div>

        <div className="w-full bg-[#061534] text-white rounded-2xl p-6 sm:p-7 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-2">
            Admin Portal • Recent Activities
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            PDMU Recent Activities Publisher
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 mt-1">
            Upload activity photos to cloud storage, write captions, edit posts, or add more photos to an existing post.
          </p>
        </div>

        {!isAuthenticated ? (
          <div className="bg-white border-2 border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm max-w-md mx-auto">
            <h2 className="text-lg font-black text-[#061534]">Admin Sign-In</h2>
            <p className="text-xs text-slate-500 mt-1">
              Enter your admin access code to post and manage activities.
            </p>

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Admin Access Code
                </label>
                <div className="relative">
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    required
                    placeholder="Enter admin access code"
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
                Unlock Admin Publisher →
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Create New Post */}
            <section className="bg-white border-2 border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-lg font-black text-[#061534] mb-4">
                Create New Activity Post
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
                      Uploading photo(s) to cloud storage...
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
                        className="relative rounded-xl overflow-hidden border-2 border-slate-200 bg-slate-100 group"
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

            {/* Posted Activities & Edit / Add Photos */}
            <section className="bg-white border-2 border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-lg font-black text-[#061534] mb-4">
                Posted Activities ({posts.length})
              </h2>

              {loadingPosts ? (
                <p className="text-xs text-slate-500">Loading activities...</p>
              ) : posts.length === 0 ? (
                <p className="text-xs text-slate-500">No activity posts yet.</p>
              ) : (
                <div className="space-y-5">
                  {posts.map((post) => {
                    const postPhotos = getPostPhotos(post);
                    const isEditing = editingId === post.id;

                    return (
                      <div
                        key={post.id}
                        className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-slate-50/60 space-y-4"
                      >
                        {isEditing ? (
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
                              <div className="space-y-2 flex-1">
                                <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                                  {post.caption}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  <strong className="text-[#061534]">{post.author}</strong> •{' '}
                                  {formatDisplayDate(post.createdAt)}
                                  {post.updatedAt
                                    ? ` • Updated: ${formatDisplayDate(post.updatedAt)}`
                                    : ''}
                                </p>
                              </div>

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
                                  onClick={() => handleDelete(post.id)}
                                  className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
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
                                      alt={`${post.caption || 'Activity'} photo ${idx + 1}`}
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
      </main>
    </div>
  );
}
