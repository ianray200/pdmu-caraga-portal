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
const MAX_PHOTO_SIZE = 3 * 1024 * 1024; // 3 MB per photo

function readImageFiles(
  files: FileList | null,
  onError: (msg: string) => void,
  onSuccess: (dataUrls: string[], names: string[]) => void
) {
  if (!files || files.length === 0) return;

  const validFiles: File[] = [];
  for (const file of Array.from(files)) {
    if (!file.type.startsWith('image/')) {
      onError(`"${file.name}" is not a valid image file (JPG, PNG, WEBP).`);
      return;
    }
    if (file.size > MAX_PHOTO_SIZE) {
      onError(`"${file.name}" exceeds 3 MB. Please choose a smaller image.`);
      return;
    }
    validFiles.push(file);
  }

  Promise.all(
    validFiles.map(
      (file) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              resolve(reader.result);
            } else {
              reject(new Error('Failed to read image'));
            }
          };
          reader.onerror = () => reject(new Error('Failed to read image'));
          reader.readAsDataURL(file);
        })
    )
  )
    .then((urls) => {
      onSuccess(
        urls,
        validFiles.map((f) => f.name)
      );
    })
    .catch(() => {
      onError('Unable to process selected image(s).');
    });
}

function getPostPhotos(post: ActivityPost): string[] {
  if (Array.isArray(post.photos) && post.photos.length > 0) {
    return post.photos;
  }
  return post.imageUrl ? [post.imageUrl] : [];
}

export default function AdminActivitiesPage() {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // New Post State
  const [author, setAuthor] = useState('PDMU Caraga Admin');
  const [caption, setCaption] = useState('');
  const [newPhotos, setNewPhotos] = useState<string[]>([]);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [posting, setPosting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Edit Post State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAuthor, setEditAuthor] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editPhotos, setEditPhotos] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  const [posts, setPosts] = useState<ActivityPost[]>([]);

  const savePostsToStorage = (updated: ActivityPost[]): boolean => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setPosts(updated);
      return true;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setPosts([]);
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        setPosts([]);
        return;
      }
      const normalized: ActivityPost[] = parsed.map((item) => ({
        ...item,
        photos: getPostPhotos(item),
      }));
      setPosts(normalized);
    } catch {
      setPosts([]);
    }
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

  const handleNewPhotosSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setStatusMsg(null);
    readImageFiles(
      e.target.files,
      (errMsg) => setStatusMsg(errMsg),
      (urls, names) => {
        setNewPhotos((prev) => [...prev, ...urls]);
        setFileNames((prev) => [...prev, ...names]);
      }
    );
    e.target.value = '';
  };

  const removeNewPhoto = (indexToRemove: number) => {
    setNewPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    setFileNames((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPhotos.length === 0) {
      setStatusMsg('Please upload at least one photo before publishing.');
      return;
    }

    setPosting(true);
    setStatusMsg(null);

    const newPost: ActivityPost = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      caption: caption.trim(),
      photos: newPhotos,
      imageUrl: newPhotos[0],
      author: author.trim() || 'PDMU Caraga Admin',
      createdAt: new Date().toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    };

    const updated = [newPost, ...posts];
    const saved = savePostsToStorage(updated);

    if (saved) {
      setCaption('');
      setNewPhotos([]);
      setFileNames([]);
      setStatusMsg('Activity posted! Ready to display on the Home Page Recent Activities feed.');
    } else {
      setStatusMsg('Unable to save post in browser storage (photos may be too large).');
    }

    setPosting(false);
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

  const handleEditPhotosAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditError(null);
    readImageFiles(
      e.target.files,
      (errMsg) => setEditError(errMsg),
      (urls) => {
        setEditPhotos((prev) => [...prev, ...urls]);
      }
    );
    e.target.value = '';
  };

  const removeEditPhoto = (indexToRemove: number) => {
    setEditPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSaveEdit = (postId: string) => {
    if (editPhotos.length === 0) {
      setEditError('A post must have at least one photo.');
      return;
    }

    const updatedTime = new Date().toLocaleString('en-PH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const updated = posts.map((p) =>
      p.id === postId
        ? {
            ...p,
            author: editAuthor.trim() || 'PDMU Caraga Admin',
            caption: editCaption.trim(),
            photos: editPhotos,
            imageUrl: editPhotos[0],
            updatedAt: updatedTime,
          }
        : p
    );

    const saved = savePostsToStorage(updated);
    if (saved) {
      setStatusMsg('Activity post updated!');
      cancelEditing();
    } else {
      setEditError('Unable to save changes (storage limit reached).');
    }
  };

  const handleQuickAddPhotos = (postId: string, files: FileList | null) => {
    setStatusMsg(null);
    readImageFiles(
      files,
      (errMsg) => setStatusMsg(errMsg),
      (urls) => {
        const updated = posts.map((p) => {
          if (p.id !== postId) return p;
          const mergedPhotos = [...getPostPhotos(p), ...urls];
          return {
            ...p,
            photos: mergedPhotos,
            imageUrl: mergedPhotos[0],
            updatedAt: new Date().toLocaleString('en-PH', {
              dateStyle: 'medium',
              timeStyle: 'short',
            }),
          };
        });

        const saved = savePostsToStorage(updated);
        if (saved) {
          setStatusMsg(`Added ${urls.length} photo(s) to the post.`);
          if (editingId === postId) {
            const target = updated.find((item) => item.id === postId);
            if (target) setEditPhotos(getPostPhotos(target));
          }
        } else {
          setStatusMsg('Unable to add photo(s) due to browser storage limit.');
        }
      }
    );
  };

  const handleDelete = (id: string) => {
    const updated = posts.filter((p) => p.id !== id);
    savePostsToStorage(updated);
    if (editingId === id) {
      cancelEditing();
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
            Upload activity photos, write captions, edit posts, or add more photos to an existing post.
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
                    onChange={handleNewPhotosSelect}
                    required={newPhotos.length === 0}
                    className="block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#061534] file:text-white hover:file:bg-[#0d2558]"
                  />
                  {fileNames.length > 0 && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Selected ({fileNames.length}): {fileNames.join(', ')}
                    </p>
                  )}
                </div>

                {newPhotos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {newPhotos.map((src, idx) => (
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
                  disabled={posting}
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

              {posts.length === 0 ? (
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
                                + Add More Photos
                                <input
                                  type="file"
                                  accept="image/*"
                                  multiple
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
                                onClick={() => handleSaveEdit(post.id)}
                                className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider px-5 py-2.5 rounded-xl shadow cursor-pointer"
                              >
                                Save Changes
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
                                  {post.createdAt}
                                  {post.updatedAt ? ` • Updated: ${post.updatedAt}` : ''}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 shrink-0">
                                <label className="text-xs font-bold text-[#061534] hover:text-amber-700 underline underline-offset-4 cursor-pointer">
                                  + Add Photos
                                  <input
                                    type="file"
                                    accept="image/*"
                                    multiple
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
