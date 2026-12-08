'use client';

import React, { useEffect, useState } from 'react';

export interface HeroSlideItem {
  id: string;
  src: string;
  alt: string;
  tag: string;
  title: string;
  caption?: string;
}

const SUPABASE_PHOTOS_BASE =
  'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/activities/photos';

// Ilisi o idugang dinhi ang mga exact filenames gikan sa imong Supabase activities/photos folder
const DEFAULT_HERO_SLIDES: HeroSlideItem[] = [
  {
    id: 'slide-1',
    src: `${SUPABASE_PHOTOS_BASE}/IMG_0141.JPG`,
    alt: 'DILG Caraga PDMU Field Photo 1',
    tag: 'Caraga Region XIII',
    title: 'Field Documentation & Monitoring',
    caption: 'On-site validation and LGU project updates across Caraga.',
  },
  {
    id: 'slide-2',
    src: `${SUPABASE_PHOTOS_BASE}/IMG_0346.JPG`,
    alt: 'DILG Caraga PDMU Field Photo 2',
    tag: 'PDMU Caraga',
    title: 'LGU Project Implementation',
    caption: 'Supporting local government units in community development.',
  },
];

interface HeroLandscapeSlideshowProps {
  slides?: HeroSlideItem[];
  autoPlayMs?: number;
}

export default function HeroLandscapeSlideshow({
  slides = DEFAULT_HERO_SLIDES,
  autoPlayMs = 4500,
}: HeroLandscapeSlideshowProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [brokenSlides, setBrokenSlides] = useState<Record<string, boolean>>({});
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next');

  const total = slides.length;

  const goToSlide = (nextIdx: number, direction: 'next' | 'prev' = 'next') => {
    if (total === 0) return;
    setSlideDir(direction);
    setActiveIndex(((nextIdx % total) + total) % total);
  };

  const handleNext = () => goToSlide(activeIndex + 1, 'next');
  const handlePrev = () => goToSlide(activeIndex - 1, 'prev');

  useEffect(() => {
    if (total <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setSlideDir('next');
      setActiveIndex((prev) => (prev + 1) % total);
    }, autoPlayMs);
    return () => window.clearInterval(timer);
  }, [total, isPaused, autoPlayMs]);

  if (total === 0) return null;

  const current = slides[activeIndex];
  const isBroken = !current?.src || !!brokenSlides[current.id];

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="group relative w-full rounded-2xl border border-amber-400/25 bg-[#091c45]/90 p-2.5 shadow-[0_22px_50px_rgba(2,8,24,0.65)] backdrop-blur-md transition-transform duration-500 hover:-translate-y-1"
    >
      {/* Landscape Frame (16:10) */}
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/10 bg-[#051029]">
        {!isBroken ? (
          <img
            key={`${current.id}-${activeIndex}`}
            src={current.src}
            alt={current.alt}
            onError={() =>
              setBrokenSlides((prev) => ({ ...prev, [current.id]: true }))
            }
            className={`h-full w-full object-cover transition-all duration-700 ease-out ${
              slideDir === 'next'
                ? 'animate-[fadeSlideNext_0.65s_ease-out]'
                : 'animate-[fadeSlidePrev_0.65s_ease-out]'
            }`}
          />
        ) : (
          <div
            key={`${current.id}-fallback-${activeIndex}`}
            className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-[#0a1f4d] via-[#071638] to-[#040c1f] p-5 text-white transition-opacity duration-500"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                {current.tag}
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200">
                Landscape View (16:10)
              </span>
            </div>

            <div className="my-auto text-center px-3">
              <p className="text-sm sm:text-base font-black text-white">
                {current.title}
              </p>
              <p className="mt-1 text-[11px] text-slate-300 break-all">
                {current.src}
              </p>
            </div>

            <div className="text-[10px] text-amber-200/80 flex items-center justify-between">
              <span>{isPaused ? 'Paused' : 'Auto Slideshow Active'}</span>
              <span>
                {activeIndex + 1} / {total}
              </span>
            </div>
          </div>
        )}

        {/* Bottom Gradient Overlay with Caption */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#030b1d]/95 via-[#030b1d]/65 to-transparent p-4 pt-10">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-block rounded-full bg-amber-400/95 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
                {current.tag}
              </span>
              <h3 className="mt-1.5 text-sm sm:text-base font-black text-white leading-tight truncate">
                {current.title}
              </h3>
              {current.caption && (
                <p className="mt-0.5 text-[11px] sm:text-xs text-slate-200 line-clamp-1">
                  {current.caption}
                </p>
              )}
            </div>

            {total > 1 && (
              <span className="shrink-0 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-bold text-amber-300 border border-white/15">
                {activeIndex + 1} / {total}
              </span>
            )}
          </div>
        </div>

        {/* Next & Prev Buttons */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous slide"
              className="cursor-pointer absolute left-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-slate-950/65 text-sm font-bold text-white backdrop-blur-xs transition hover:scale-105 hover:bg-amber-400 hover:text-slate-950"
            >
              &lsaquo;
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Next slide"
              className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-slate-950/65 text-sm font-bold text-white backdrop-blur-xs transition hover:scale-105 hover:bg-amber-400 hover:text-slate-950"
            >
              &rsaquo;
            </button>
          </>
        )}
      </div>

      {/* Bottom Bar: Slide Indicators + Auto/Pause Toggle */}
      {total > 1 && (
        <div className="mt-2.5 flex items-center justify-between px-1.5">
          <div className="flex items-center gap-1.5">
            {slides.map((s, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    goToSlide(idx, idx >= activeIndex ? 'next' : 'prev')
                  }
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`cursor-pointer h-1.5 rounded-full transition-all duration-300 ${
                    active
                      ? 'w-6 bg-amber-400'
                      : 'w-2 bg-white/30 hover:bg-white/60'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="cursor-pointer text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-amber-300 transition"
          >
            {isPaused ? 'Resume Auto' : 'Auto Playing'}
          </button>
        </div>
      )}

      {/* Keyframe Animation Styles */}
      <style jsx>{`
        @keyframes fadeSlideNext {
          0% {
            opacity: 0.25;
            transform: scale(1.04) translateX(14px);
          }
          100% {
            opacity: 1;
            transform: scale(1) translateX(0);
          }
        }
        @keyframes fadeSlidePrev {
          0% {
            opacity: 0.25;
            transform: scale(1.04) translateX(-14px);
          }
          100% {
            opacity: 1;
            transform: scale(1) translateX(0);
          }
        }
      `}</style>
    </div>
  );
}
