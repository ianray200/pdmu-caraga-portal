'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

export interface ActivityPost {
  id: string;
  caption: string;
  imageUrl: string;
  author: string;
  createdAt: string;
}

const STORAGE_KEY = 'pdmu_recent_activities_v1';
const ADMIN_TEMP_PASSCODE = 'PDMU-ADMIN-2026';

export default function AdminActivitiesPage() {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [author, setAuthor] = useState('PDMU Caraga Admin');
  const [caption, setCaption] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [posting, setPosting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [posts, setPosts] = useState<ActivityPost[]>([]);

  const loadPosts = () => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setPosts([]);
        return;
      }
      const parsed = JSON.parse(raw);
      setPosts(Array.isArray(parsed) ? parsed : []);
    } catch {
      setPosts([]);
    }
  };

  useEffect(() => {
    loadPosts();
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

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setStatusMsg(null);
    if (!file) {
      setImageDataUrl(null);
      setFileName('');
      return;
    }

    if (!file.type.startsWith('image/')) {
      setStatusMsg('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      setStatusMsg('Please choose an image under 3 MB for smooth browser preview.');
      return;
    }

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageDataUrl) {
      setStatusMsg('Please upload a photo before publishing.');
      return;
    }

    setPosting(true);
    setStatusMsg(null);

    try {
      const newPost: ActivityPost = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        caption: caption.trim(),
        imageUrl: imageDataUrl,
        author: author.trim() || 'PDMU Caraga Admin',
        createdAt: new Date().toLocaleString('en-PH', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      };

      const updated = [newPost, ...posts];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setPosts(updated);

      setCaption('');
      setImageDataUrl(null);
      setFileName('');
      setStatusMsg('Activity posted! Ready to display on the Home Page Recent Activities feed.');
    } catch {
      setStatusMsg('Unable to save post in browser storage (image may be too large).');
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = (id: string) => {
    const updated = posts.filter((p) => p.id !== id);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setPosts(updated);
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
            Upload activity photos and write captions to publish updates for the Home Page.
          </p>
        </div>

        {!isAuthenticated ? (
          <div className="bg-white border-2 border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm max-w-md mx-auto">
            <h2 className="text-lg font-black text-[#061534]">Admin Sign-In</h2>
            <p className="text-xs text-slate-500 mt-1">
              Enter your admin access code to post photos and captions.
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
                    Upload Photo
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    required
                    className="block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#061534] file:text-white hover:file:bg-[#0d2558]"
                  />
                  {fileName && (
                    <p className="text-[11px] text-slate-500 mt-1">Selected: {fileName}</p>
                  )}
                </div>

                {imageDataUrl && (
                  <div className="max-w-sm rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-100">
                    <img
                      src={imageDataUrl}
                      alt="Activity preview"
                      className="w-full h-52 object-cover"
                    />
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

            <section className="bg-white border-2 border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-lg font-black text-[#061534] mb-4">
                Posted Activities ({posts.length})
              </h2>

              {posts.length === 0 ? (
                <p className="text-xs text-slate-500">No activity posts yet.</p>
              ) : (
                <div className="space-y-4">
                  {posts.map((post) => (
                    <div
                      key={post.id}
                      className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border border-slate-200 rounded-2xl p-4 bg-slate-50/50"
                    >
                      <div className="flex flex-col sm:flex-row items-start gap-4">
                        <img
                          src={post.imageUrl}
                          alt={post.caption}
                          className="w-full sm:w-28 h-24 object-cover rounded-xl border border-slate-200 shrink-0"
                        />
                        <div>
                          <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                            {post.caption}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-1.5">
                            <strong className="text-[#061534]">{post.author}</strong> •{' '}
                            {post.createdAt}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDelete(post.id)}
                        className="text-xs font-bold text-rose-700 hover:underline shrink-0"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
