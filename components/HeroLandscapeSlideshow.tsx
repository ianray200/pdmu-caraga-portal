'use client';

import React, { useEffect, useState } from 'react';

export interface HeroSlideItem {
  id: string;
  src: string;
  alt: string;
}

const SUPABASE_PHOTOS_BASE =
  'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/activities/photos';

const DEFAULT_HERO_SLIDES: HeroSlideItem[] = [
  {
    id: 'slide-1',
    src: `${SUPABASE_PHOTOS_BASE}/6db5f83c-0c58-4d89-9028-8bfffbc2727f.jpeg`,
    alt: 'DILG Caraga PDMU Field Photo 1',
  },
  {
    id: 'slide-2',
    src: `${SUPABASE_PHOTOS_BASE}/6ba835ba-7363-4ba9-8f2a-8d5a5f7368fd.jpeg`,
    alt: 'DILG Caraga PDMU Field Photo 2',
  },
  {
    id: 'slide-3',
    src: `${SUPABASE_PHOTOS_BASE}/IMG_0141.JPG`,
    alt: 'DILG Caraga PDMU Field Photo 3',
  },
  {
    id: 'slide-4',
    src: `${SUPABASE_PHOTOS_BASE}/IMG_0346.JPG`,
    alt: 'DILG Caraga PDMU Field Photo 4',
  },
  {
    id: 'slide-5',
    src: `${SUPABASE_PHOTOS_BASE}/Messenger_creation_873EAF60-995C-4ACC-97D6-33D215F74888.jpeg`,
    alt: 'DILG Caraga PDMU Field Photo 5',
  },
];

interface HeroLandscapeSlideshowProps {
  slides?: HeroSlideItem[];
  autoPlayMs?: number;
}

export default function HeroLandscapeSlideshow({
  slides = DEFAULT_HERO_SLIDES,
  autoPlayMs = 2000,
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
      {/* Clean Landscape Frame (16:10, no text overlay on photo) */}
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
            className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0a1f4d] via-[#071638] to-[#040c1f] p-5 text-center text-white"
          >
            <p className="text-xs font-semibold text-slate-300 break-all">
              {current.src}
            </p>
          </div>
        )}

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

      {/* Bottom Bar: Slide Indicators + Counter + Auto/Pause Toggle */}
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

          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold text-amber-300">
              {activeIndex + 1} / {total}
            </span>
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="cursor-pointer text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-amber-300 transition"
            >
              {isPaused ? 'Resume Auto' : 'Auto Playing'}
            </button>
          </div>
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
