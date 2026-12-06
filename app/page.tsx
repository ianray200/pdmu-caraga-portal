'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

interface ActivityPost {
  id: string;
  caption: string;
  photos?: string[];
  imageUrl?: string;
  author: string;
  createdAt: string;
  updatedAt?: string;
}

const STORAGE_KEY = 'pdmu_recent_activities_v1';

const quickLinks = [
  {
    title: 'LGSF Dashboard',
    desc: 'Overview & Updates',
    icon: '📊',
    href: '/funding-programs/lgsf',
  },
  {
    title: 'SBDP',
    desc: 'Barangay Development',
    icon: '🏠',
    href: '/funding-programs/sbdp',
  },
  {
    title: 'FALGU',
    desc: 'Financial Assistance',
    icon: '💎',
    href: '/funding-programs/falgu',
  },
  {
    title: 'GEF',
    desc: 'Infra & Non-Infra',
    icon: '➕',
    href: '/funding-programs/gef',
  },
];

const moreFunding = [
  { name: 'SAFPB', href: '/funding-programs/safpb' },
  { name: 'G3P', href: '/funding-programs/g3p' },
  { name: 'RLIP', href: '/funding-programs/rlip' },
  { name: 'RAPID', href: '/funding-programs/rapid' },
];

function getPostPhotos(post: ActivityPost): string[] {
  if (Array.isArray(post.photos) && post.photos.length > 0) {
    return post.photos.filter(Boolean);
  }
  return post.imageUrl ? [post.imageUrl] : [];
}

function FacebookPhotoCollage({
  photos,
  altText,
}: {
  photos: string[];
  altText: string;
}) {
  if (!photos || photos.length === 0) return null;

  const count = photos.length;

  // 1 PHOTO: Full aspect-video cover
  if (count === 1) {
    return (
      <div className="aspect-video w-full bg-slate-100 overflow-hidden border-b border-slate-200">
        <img
          src={photos[0]}
          alt={`${altText} - Photo 1`}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // 2 PHOTOS: 50% / 50% side-by-side
  if (count === 2) {
    return (
      <div className="aspect-video w-full grid grid-cols-2 gap-0.5 bg-slate-200 overflow-hidden border-b border-slate-200">
        <div className="w-full h-full overflow-hidden bg-slate-100">
          <img
            src={photos[0]}
            alt={`${altText} - Photo 1`}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="w-full h-full overflow-hidden bg-slate-100">
          <img
            src={photos[1]}
            alt={`${altText} - Photo 2`}
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    );
  }

  // 3 PHOTOS: 1 large left (2 cols) + 2 stacked right
  if (count === 3) {
    return (
      <div className="aspect-video w-full grid grid-cols-3 gap-0.5 bg-slate-200 overflow-hidden border-b border-slate-200">
        <div className="col-span-2 h-full overflow-hidden bg-slate-100">
          <img
            src={photos[0]}
            alt={`${altText} - Photo 1`}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="grid grid-rows-2 gap-0.5 h-full">
          <div className="w-full h-full overflow-hidden bg-slate-100">
            <img
              src={photos[1]}
              alt={`${altText} - Photo 2`}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="w-full h-full overflow-hidden bg-slate-100">
            <img
              src={photos[2]}
              alt={`${altText} - Photo 3`}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    );
  }

  // 4 OR MORE PHOTOS: 1 large left + 2 stacked right, with "+X" badge on the 3rd slot
  const remainingCount = count - 3;

  return (
    <div className="aspect-video w-full grid grid-cols-3 gap-0.5 bg-slate-200 overflow-hidden border-b border-slate-200">
      <div className="col-span-2 h-full overflow-hidden bg-slate-100">
        <img
          src={photos[0]}
          alt={`${altText} - Photo 1`}
          className="w-full h-full object-cover"
        />
      </div>

      <div className="grid grid-rows-2 gap-0.5 h-full">
        <div className="w-full h-full overflow-hidden bg-slate-100">
          <img
            src={photos[1]}
            alt={`${altText} - Photo 2`}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="relative w-full h-full overflow-hidden bg-slate-100">
          <img
            src={photos[2]}
            alt={`${altText} - Photo 3`}
            className="w-full h-full object-cover"
          />
          {remainingCount > 0 && (
            <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center">
              <span className="text-white text-xl font-black tracking-tight">
                +{remainingCount}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [posts, setPosts] = useState<ActivityPost[]>([]);

  useEffect(() => {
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
  }, []);

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-slate-900 flex flex-col">
      {/* Top Bar */}
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.2 • DILG Caraga Region XIII
      </div>

      {/* Modern Navigation Bar */}
      <Navbar />

      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-slate-950 via-blue-950 to-blue-900 text-white py-14 sm:py-16 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-blue-950/85 border border-blue-700/50 rounded-2xl p-7 sm:p-10 shadow-2xl max-w-2xl border-b-4 border-b-amber-500">
            <div className="inline-flex items-center gap-2 bg-blue-900/90 border border-amber-400/40 text-amber-300 text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full mb-4">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>DILG CARAGA • OFFICIAL PORTAL</span>
            </div>

            <div className="flex flex-wrap items-center gap-3 mb-2">
              <h1 className="text-4xl sm:text-6xl font-black tracking-tight">PDMU</h1>
              <span className="bg-amber-500 text-slate-950 text-base sm:text-xl font-black px-3 py-1 rounded-lg uppercase tracking-wider">
                WEB PORTAL
              </span>
            </div>

            <p className="text-base sm:text-lg font-medium text-slate-200 mt-2">
              Project Development and Management Unit
            </p>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-200/80 mt-1">
              CARAGA REGION (REGION XIII)
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/funding-programs/lgsf"
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs px-4 py-2.5 rounded-xl transition shadow"
              >
                Open LGSF Dashboard →
              </Link>
              <Link
                href="/virtual-office"
                className="bg-blue-900/80 hover:bg-blue-800 text-white border border-blue-600/50 font-semibold text-xs px-4 py-2.5 rounded-xl transition"
              >
                PDMU Virtual Office
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Links & Recent Activities Section */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="text-center mb-7">
          <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-wider text-slate-900 inline-block border-b-2 border-amber-500 pb-1">
            QUICK LINKS
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="bg-blue-950 hover:bg-blue-900 text-white p-5 rounded-2xl border-b-4 border-amber-500 shadow-md hover:shadow-xl transition-all hover:-translate-y-0.5 flex items-center gap-4 group"
            >
              <div className="bg-blue-900 group-hover:bg-blue-800 p-3 rounded-xl text-2xl flex items-center justify-center shrink-0">
                {item.icon}
              </div>
              <div>
                <h3 className="font-bold text-sm tracking-wide group-hover:text-amber-300 transition">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">{item.desc}</p>
              </div>
            </Link>
          ))}
        </div>

        {/* Other Funding Programs Strip */}
        <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Other Funding Programs:
          </span>
          <div className="flex flex-wrap gap-2">
            {moreFunding.map((prog) => (
              <Link
                key={prog.href}
                href={prog.href}
                className="text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-950 hover:text-amber-300 text-slate-800 transition"
              >
                {prog.name}
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Activities Feed */}
        <section className="mt-10 bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-slate-200">
            <div>
              <span className="inline-block text-[10px] font-black uppercase tracking-widest bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full">
                Field &amp; Office Updates
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-wider text-slate-900 mt-1">
                Recent Activities
              </h2>
            </div>

            <Link
              href="/admin"
              className="text-xs font-extrabold text-blue-950 hover:text-amber-600 underline underline-offset-4"
            >
              Post in Admin →
            </Link>
          </div>

          {posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No recent activity posts yet.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Go to <span className="font-bold text-blue-950">/admin</span> to sign in, upload a photo, and publish a caption.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {posts.map((post) => {
                const postPhotos = getPostPhotos(post);

                return (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
                  >
                    <FacebookPhotoCollage
                      photos={postPhotos}
                      altText={post.caption || 'PDMU Recent Activity'}
                    />

                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                        {post.caption}
                      </p>
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-bold text-blue-950">
                          {post.author || 'PDMU Admin'}
                        </span>
                        <span>{post.updatedAt ? `Updated ${post.updatedAt}` : post.createdAt}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="bg-slate-900 text-slate-400 text-xs py-5 px-4 text-center border-t border-slate-800">
        PDMU Webportal V.1 • DILG Caraga Region XIII
      </footer>
    </div>
  );
}
