'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import HeroLandscapeSlideshow from '@/components/HeroLandscapeSlideshow';
import HomeLgsfDashboard from '@/components/HomeLgsfDashboard';

interface ActivityPost {
  id: string;
  caption: string;
  photos?: string[];
  imageUrl?: string;
  author: string;
  createdAt: string;
  updatedAt?: string;
}

interface LightboxState {
  photos: string[];
  index: number;
  title: string;
  caption: string;
  author: string;
  dateLabel: string;
}

const STORAGE_KEY = 'pdmu_recent_activities_v1';
const DEFAULT_R2_BASE = 'https://pub-72467614935f416d90c8edd327bafe6f.r2.dev';

const quickLinks = [
  {
    title: 'LGSF Dashboard',
    desc: 'Overview & Updates',
    detail: 'Regional fund monitoring & summary',
    icon: '📊',
    href: '/funding-programs/lgsf',
  },
  {
    title: 'SBDP',
    desc: 'Barangay Development',
    detail: 'Priority community project status',
    icon: '🏠',
    href: '/funding-programs/sbdp',
  },
  {
    title: 'FALGU',
    desc: 'Financial Assistance',
    detail: 'LGU financial assistance tracking',
    icon: '💎',
    href: '/funding-programs/falgu',
  },
  {
    title: 'GEF',
    desc: 'Infra & Non-Infra',
    detail: 'Infrastructure & non-infra portfolio',
    icon: '➕',
    href: '/funding-programs/gef',
  },
];

const moreFunding = [
  {
    name: 'SAFPB',
    fullName: 'Support to Barangay Development / Assistance Fund',
    href: '/funding-programs/safpb',
  },
  {
    name: 'G3P',
    fullName: 'Green Green Green Program',
    href: '/funding-programs/g3p',
  },
  {
    name: 'RLIP',
    fullName: 'Regional Local Infrastructure Program',
    href: '/funding-programs/rlip',
  },
  {
    name: 'RAPID',
    fullName: 'Regional Assistance & Project Implementation',
    href: '/funding-programs/rapid',
  },
];

function repairPhotoUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';

  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  const urlMatch = trimmed.match(/https?:\/\/[^\s\]\)"'`]+/i);
  const candidate = (urlMatch ? urlMatch[0] : trimmed)
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();

  if (/^https?:\/\//i.test(candidate)) {
    return candidate;
  }

  if (/^pub-[a-z0-9]+\.r2\.dev\//i.test(candidate)) {
    return `https://${candidate}`;
  }

  const normalizedKey = candidate.replace(/^\/+/, '');
  if (!normalizedKey) return '';

  if (normalizedKey.startsWith('activities/')) {
    return `${DEFAULT_R2_BASE}/${normalizedKey}`;
  }

  return `${DEFAULT_R2_BASE}/activities/${normalizedKey}`;
}

function getActivityTitle(caption?: string): string {
  if (!caption) return 'PDMU Recent Activity';

  const sanitized = caption.replace(/\uFFFD/g, '').trim();
  if (!sanitized) return 'PDMU Recent Activity';

  const firstLine = sanitized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (!firstLine) return 'PDMU Recent Activity';

  const sentenceMatch = firstLine.match(/^(.+?[.!?])(\s|$)/);
  const candidate =
    sentenceMatch && sentenceMatch[1].length >= 12 && sentenceMatch[1].length <= 95
      ? sentenceMatch[1].trim()
      : firstLine;

  if (candidate.length <= 90) return candidate;

  const sliced = candidate.slice(0, 87).replace(/\s+\S*$/, '').trim();
  return `${sliced || candidate.slice(0, 87).trim()}...`;
}

function getPostPhotos(post: ActivityPost): string[] {
  const rawList =
    Array.isArray(post.photos) && post.photos.length > 0
      ? post.photos
      : post.imageUrl
        ? [post.imageUrl]
        : [];

  return rawList
    .map((src) => repairPhotoUrl(src))
    .filter((src) => src.length > 0);
}

function formatDateLabel(rawDate?: string): string {
  if (!rawDate) return '';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function FacebookPhotoCollage({
  photos,
  altText,
  onPhotoClick,
}: {
  photos: string[];
  altText: string;
  onPhotoClick: (index: number) => void;
}) {
  if (!photos || photos.length === 0) return null;

  const count = photos.length;

  // 1 PHOTO: Full square frame
  if (count === 1) {
    return (
      <div className="aspect-square w-full bg-slate-100 overflow-hidden border-b border-slate-200">
        <button
          type="button"
          onClick={() => onPhotoClick(0)}
          className="w-full h-full block cursor-pointer focus:outline-none"
        >
          <img
            src={photos[0]}
            alt={`${altText} - Photo 1`}
            className="w-full h-full object-cover hover:scale-[1.02] transition"
          />
        </button>
      </div>
    );
  }

  // 2 PHOTOS: 50% / 50% side-by-side
  if (count === 2) {
    return (
      <div className="aspect-square w-full grid grid-cols-2 gap-0.5 bg-white overflow-hidden border-b border-slate-200">
        <button
          type="button"
          onClick={() => onPhotoClick(0)}
          className="w-full h-full overflow-hidden bg-slate-100 block cursor-pointer focus:outline-none"
        >
          <img
            src={photos[0]}
            alt={`${altText} - Photo 1`}
            className="w-full h-full object-cover hover:scale-[1.02] transition"
          />
        </button>
        <button
          type="button"
          onClick={() => onPhotoClick(1)}
          className="w-full h-full overflow-hidden bg-slate-100 block cursor-pointer focus:outline-none"
        >
          <img
            src={photos[1]}
            alt={`${altText} - Photo 2`}
            className="w-full h-full object-cover hover:scale-[1.02] transition"
          />
        </button>
      </div>
    );
  }

  // 3 PHOTOS: 1 large left + 2 stacked right
  if (count === 3) {
    return (
      <div className="aspect-square w-full grid grid-cols-3 gap-0.5 bg-white overflow-hidden border-b border-slate-200">
        <button
          type="button"
          onClick={() => onPhotoClick(0)}
          className="col-span-2 h-full overflow-hidden bg-slate-100 block cursor-pointer focus:outline-none"
        >
          <img
            src={photos[0]}
            alt={`${altText} - Photo 1`}
            className="w-full h-full object-cover hover:scale-[1.02] transition"
          />
        </button>
        <div className="grid grid-rows-2 gap-0.5 h-full">
          <button
            type="button"
            onClick={() => onPhotoClick(1)}
            className="w-full h-full overflow-hidden bg-slate-100 block cursor-pointer focus:outline-none"
          >
            <img
              src={photos[1]}
              alt={`${altText} - Photo 2`}
              className="w-full h-full object-cover hover:scale-[1.02] transition"
            />
          </button>
          <button
            type="button"
            onClick={() => onPhotoClick(2)}
            className="w-full h-full overflow-hidden bg-slate-100 block cursor-pointer focus:outline-none"
          >
            <img
              src={photos[2]}
              alt={`${altText} - Photo 3`}
              className="w-full h-full object-cover hover:scale-[1.02] transition"
            />
          </button>
        </div>
      </div>
    );
  }

  // 4 OR MORE PHOTOS: 1 large left + 2 stacked right, with "+X" badge on the 3rd slot
  const remainingCount = count - 3;

  return (
    <div className="aspect-square w-full grid grid-cols-3 gap-0.5 bg-white overflow-hidden border-b border-slate-200">
      <button
        type="button"
        onClick={() => onPhotoClick(0)}
        className="col-span-2 h-full overflow-hidden bg-slate-100 block cursor-pointer focus:outline-none"
      >
        <img
          src={photos[0]}
          alt={`${altText} - Photo 1`}
          className="w-full h-full object-cover hover:scale-[1.02] transition"
        />
      </button>

      <div className="grid grid-rows-2 gap-0.5 h-full">
        <button
          type="button"
          onClick={() => onPhotoClick(1)}
          className="w-full h-full overflow-hidden bg-slate-100 block cursor-pointer focus:outline-none"
        >
          <img
            src={photos[1]}
            alt={`${altText} - Photo 2`}
            className="w-full h-full object-cover hover:scale-[1.02] transition"
          />
        </button>

        <button
          type="button"
          onClick={() => onPhotoClick(2)}
          className="relative w-full h-full overflow-hidden bg-slate-100 block cursor-pointer focus:outline-none"
        >
          <img
            src={photos[2]}
            alt={`${altText} - Photo 3`}
            className="w-full h-full object-cover hover:scale-[1.02] transition"
          />
          {remainingCount > 0 && (
            <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center">
              <span className="text-white text-xl font-extrabold tracking-tight font-sans">
                +{remainingCount}
              </span>
            </div>
          )}
        </button>
      </div>
    </div>
  );
}

export default function Home() {
  const [posts, setPosts] = useState<ActivityPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState<boolean>(true);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  useEffect(() => {
    let active = true;

    async function loadActivities() {
      setLoadingPosts(true);
      try {
        const res = await fetch('/api/activities', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data?.activities)
            ? data.activities
            : Array.isArray(data)
              ? data
              : null;

          if (active && Array.isArray(list)) {
            const cleanedList: ActivityPost[] = list.map((item: ActivityPost) => {
              const repairedPhotos = getPostPhotos(item);
              return {
                ...item,
                photos: repairedPhotos,
                imageUrl: repairedPhotos[0],
              };
            });

            setPosts(cleanedList);
            try {
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanedList));
            } catch {
              // Ignore storage quota errors
            }
            setLoadingPosts(false);
            return;
          }
        }
      } catch {
        // Fallback to localStorage below if offline or API unavailable
      }

      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (active) {
          const cleanedFallback: ActivityPost[] = Array.isArray(parsed)
            ? parsed.map((item: ActivityPost) => {
                const repairedPhotos = getPostPhotos(item);
                return {
                  ...item,
                  photos: repairedPhotos,
                  imageUrl: repairedPhotos[0],
                };
              })
            : [];
          setPosts(cleanedFallback);
        }
      } catch {
        if (active) setPosts([]);
      } finally {
        if (active) setLoadingPosts(false);
      }
    }

    loadActivities();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!lightbox) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(null);
      } else if (e.key === 'ArrowRight') {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index + 1) % prev.photos.length }
            : null
        );
      } else if (e.key === 'ArrowLeft') {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
              }
            : null
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox]);

  const openLightbox = (
    photos: string[],
    index: number,
    post: ActivityPost
  ) => {
    if (!photos.length) return;
    const formatted = formatDateLabel(post.updatedAt || post.createdAt);
    setLightbox({
      photos,
      index,
      title: getActivityTitle(post.caption),
      caption: post.caption || '',
      author: post.author || 'PDMU Admin',
      dateLabel: post.updatedAt ? `Updated ${formatted}` : formatted,
    });
  };

  const goNextPhoto = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setLightbox((prev) =>
      prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null
    );
  };

  const goPrevPhoto = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setLightbox((prev) =>
      prev
        ? {
            ...prev,
            index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
          }
        : null
    );
  };

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-slate-900 font-sans flex flex-col">
      {/* Top Bar */}
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.2 • DILG Caraga Region XIII
      </div>

      {/* Modern Navigation Bar */}
      <Navbar />

      {/* Hero Section: Left PDMU Portal Card + Right Floating Landscape Slideshow */}
      <section className="relative bg-gradient-to-br from-slate-950 via-blue-950 to-blue-900 text-white py-12 sm:py-16 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="w-full max-w-[1600px] mx-auto px-2 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Side: Matched Height PDMU Web Portal Card */}
            <div className="lg:col-span-6 h-full flex flex-col">
              <div className="pdmu-moving-border w-full h-full flex flex-col">
                <div className="pdmu-moving-border-inner w-full h-full bg-blue-950/95 border border-blue-700/40 p-7 sm:p-10 border-b-4 border-b-amber-500 flex flex-col justify-between">
                  <div>
                    <div className="inline-flex items-center gap-2 bg-blue-900/90 border border-amber-400/40 text-amber-300 text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-full mb-5">
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                      <span>DILG CARAGA • OFFICIAL PORTAL</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 mb-3">
                      <h1 className="pdmu-title-glow text-4xl sm:text-6xl font-extrabold tracking-tight">
                        PDMU
                      </h1>
                      <span className="bg-amber-500 text-slate-950 text-base sm:text-xl font-extrabold px-3 py-1 rounded-lg uppercase tracking-wider">
                        WEB PORTAL
                      </span>
                    </div>

                    <p className="text-base sm:text-xl font-semibold text-slate-100 mt-3">
                      Project Development and Management Unit
                    </p>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-200/85 mt-1.5">
                      CARAGA REGION (REGION XIII)
                    </p>

                    <p className="text-sm text-slate-300/90 mt-4 leading-relaxed max-w-xl">
                      Regional monitoring and digital hub for Local Government Support Fund (LGSF) programs, project accomplishments, field activities, and PDMU virtual office services.
                    </p>
                  </div>

                  <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap gap-3">
                    <Link
                      href="/funding-programs/lgsf"
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm px-5 py-3 rounded-xl transition shadow"
                    >
                      Open LGSF Dashboard →
                    </Link>
                    <Link
                      href="/virtual-office"
                      className="bg-blue-900/80 hover:bg-blue-800 text-white border border-blue-600/50 font-semibold text-xs sm:text-sm px-5 py-3 rounded-xl transition"
                    >
                      PDMU Virtual Office
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Side: Floating Landscape Slideshow */}
            <div className="lg:col-span-6 h-full flex flex-col justify-center">
              <HeroLandscapeSlideshow autoPlayMs={4500} />
            </div>
          </div>
        </div>
      </section>

      {/* Quick Links, LGSF Dashboard & Recent Activities Section */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-7">
          <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-wider text-slate-900 inline-block border-b-2 border-amber-500 pb-1">
            QUICK LINKS
          </h2>
          <span className="text-xs font-medium text-slate-500">
            Core PDMU Caraga program dashboards &amp; trackers
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="bg-blue-950 hover:bg-blue-900 text-white p-5 rounded-2xl border-b-4 border-amber-500 shadow-md hover:shadow-xl transition-all hover:-translate-y-0.5 flex flex-col justify-between group"
            >
              <div className="flex items-start gap-4">
                <div className="bg-blue-900 group-hover:bg-blue-800 p-3 rounded-xl text-2xl flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm sm:text-base tracking-tight group-hover:text-amber-300 transition">
                    {item.title}
                  </h3>
                  <p className="text-xs font-semibold text-amber-200/90 mt-0.5">
                    {item.desc}
                  </p>
                  <p className="text-[11px] text-slate-300 mt-1.5 leading-snug">
                    {item.detail}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] font-bold text-amber-300">
                <span>View Tracker</span>
                <span className="transition-transform group-hover:translate-x-0.5">→</span>
              </div>
            </Link>
          ))}
        </div>

        {/* Other Funding Programs Strip */}
        <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Other Funding Programs:
            </span>
            <span className="text-xs text-slate-500">
              Regional &amp; partner program pages
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {moreFunding.map((prog) => (
              <Link
                key={prog.href}
                href={prog.href}
                title={prog.fullName}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-950 hover:text-amber-300 text-slate-800 border border-slate-200/70 transition"
              >
                {prog.name}
              </Link>
            ))}
          </div>
        </div>

        {/* Modern LGSF Dashboard Connected to /funding-programs/lgsf */}
        <HomeLgsfDashboard />

        {/* Recent Activities Feed */}
        <section className="mt-10 bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-slate-200">
            <div>
              <span className="inline-block text-[10px] font-semibold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full">
                Field &amp; Office Updates
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-wider text-slate-900 mt-1">
                Recent Activities
              </h2>
            </div>

            <Link
              href="/admin"
              className="text-xs font-semibold uppercase tracking-wider text-slate-700 hover:text-blue-600 underline underline-offset-4 transition"
            >
              Manage in Admin →
            </Link>
          </div>

          {loadingPosts ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden animate-pulse"
                >
                  <div className="aspect-square w-full bg-slate-200" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-4 bg-slate-200 rounded w-5/6" />
                    <div className="h-4 bg-slate-200 rounded w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No recent activity posts yet.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Go to <span className="font-bold text-slate-800">/admin</span> to sign in, upload a photo, and publish a caption.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {posts.map((post) => {
                const postPhotos = getPostPhotos(post);
                const activityTitle = getActivityTitle(post.caption);
                const formattedDate = formatDateLabel(post.updatedAt || post.createdAt);

                return (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
                  >
                    <FacebookPhotoCollage
                      photos={postPhotos}
                      altText={activityTitle}
                      onPhotoClick={(idx) => openLightbox(postPhotos, idx, post)}
                    />

                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <button
                        type="button"
                        onClick={() => openLightbox(postPhotos, 0, post)}
                        className="text-left group cursor-pointer focus:outline-none"
                      >
                        <h3 className="text-sm font-bold text-slate-800 tracking-tight group-hover:text-blue-600 transition line-clamp-2">
                          {activityTitle}
                        </h3>
                      </button>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {post.author || 'PDMU Admin'}
                        </span>
                        <span>
                          {post.updatedAt ? `Updated ${formattedDate}` : formattedDate}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Facebook-style Post & Photo Modal (Stacked & Scrollable, Zero Overlap) */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs overflow-y-auto py-4 px-3 sm:py-8 sm:px-6 font-sans"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl mx-auto bg-slate-900 text-white border border-white/15 rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-slate-950/70 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs font-semibold tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded-full shrink-0">
                  Photo {lightbox.index + 1} / {lightbox.photos.length}
                </span>
                <span className="text-xs font-medium text-slate-300 truncate">
                  {lightbox.author} • {lightbox.dateLabel}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close photo viewer"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center cursor-pointer transition shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Dedicated Photo Stage (Never Overlaps Caption Below) */}
            <div className="relative bg-black flex items-center justify-center px-12 sm:px-14 py-4 min-h-[260px] sm:min-h-[340px] max-h-[58vh]">
              {lightbox.photos.length > 1 && (
                <button
                  type="button"
                  onClick={goPrevPhoto}
                  aria-label="Previous photo"
                  className="
                    absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-10
                    w-10 h-10 rounded-full bg-slate-900/90 hover:bg-slate-800
                    text-white border border-white/20 flex items-center justify-center
                    text-xl font-bold cursor-pointer transition
                  "
                >
                  ‹
                </button>
              )}

              <img
                src={lightbox.photos[lightbox.index]}
                alt={`${lightbox.title} - Photo ${lightbox.index + 1}`}
                className="max-h-[52vh] max-w-full w-auto h-auto object-contain rounded-lg"
              />

              {lightbox.photos.length > 1 && (
                <button
                  type="button"
                  onClick={goNextPhoto}
                  aria-label="Next photo"
                  className="
                    absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-10
                    w-10 h-10 rounded-full bg-slate-900/90 hover:bg-slate-800
                    text-white border border-white/20 flex items-center justify-center
                    text-xl font-bold cursor-pointer transition
                  "
                >
                  ›
                </button>
              )}
            </div>

            {/* Thumbnails Strip */}
            {lightbox.photos.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto px-4 py-2.5 bg-slate-950/50 border-t border-white/10">
                {lightbox.photos.map((src, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setLightbox((prev) => (prev ? { ...prev, index: idx } : null))
                    }
                    className={`w-12 h-12 rounded-lg overflow-hidden shrink-0 border-2 cursor-pointer transition ${
                      idx === lightbox.index
                        ? 'border-amber-400 opacity-100'
                        : 'border-transparent opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={src}
                      alt={`Thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Full Caption & Post Details Below Photo */}
            <div className="p-4 sm:p-5 bg-slate-900 border-t border-white/10 max-h-[36vh] overflow-y-auto space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-400">
                <span className="font-semibold text-amber-300">{lightbox.author}</span>
                <span>{lightbox.dateLabel}</span>
              </div>

              {lightbox.caption && (
                <p className="text-xs sm:text-sm font-medium text-slate-100 leading-relaxed whitespace-pre-line">
                  {lightbox.caption}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <footer className="bg-slate-900 text-slate-400 text-xs font-medium py-5 px-4 text-center border-t border-slate-800">
        PDMU Webportal V.1 • DILG Caraga Region XIII
      </footer>
    </div>
  );
}
