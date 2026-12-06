'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import FacebookPhotoGrid from '@/components/FacebookPhotoGrid';

export interface ActivityPost {
  id: string;
  caption: string;
  photos?: string[];
  imageUrl?: string;
  author: string;
  createdAt: string;
  updatedAt?: string;
}

const STORAGE_KEY = 'pdmu_recent_activities_v1';

function extractPhotos(post: ActivityPost): string[] {
  if (Array.isArray(post.photos) && post.photos.length > 0) {
    return post.photos;
  }
  return post.imageUrl ? [post.imageUrl] : [];
}

export default function RecentActivitiesSection() {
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
    <section className="w-full bg-white border-2 border-slate-200 rounded-2xl p-5 sm:p-7 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-slate-200">
        <div>
          <span className="inline-block text-[10px] font-black uppercase tracking-widest bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full">
            Field &amp; Office Updates
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-[#061534] mt-1">
            Recent Activities
          </h2>
        </div>

        <Link
          href="/admin"
          className="text-xs font-extrabold text-[#061534] hover:text-amber-600 underline underline-offset-4"
        >
          Manage in Admin →
        </Link>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No recent activity posts yet.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Go to <span className="font-bold text-[#061534]">/admin</span> to publish photos and captions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {posts.map((post) => {
            const photos = extractPhotos(post);

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
              >
                <FacebookPhotoGrid
                  photos={photos}
                  altPrefix={post.caption || 'Recent activity photo'}
                />

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {post.caption}
                  </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-bold text-[#061534]">
                      {post.author || 'PDMU Caraga Admin'}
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
  );
}
