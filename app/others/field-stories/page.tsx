'use client';

import React, { useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

interface StoryPhoto {
  src: string;
  alt: string;
  caption?: string;
}

interface FieldStory {
  id: string;
  title: string;
  province: string;
  lgu: string;
  program: string;
  dateLabel: string;
  summary: string;
  narrative: string;
  photos: StoryPhoto[];
}

const PROVINCE_FILTERS = [
  'All Provinces',
  'Agusan del Norte',
  'Agusan del Sur',
  'Surigao del Norte',
  'Surigao del Sur',
  'Dinagat Islands',
  'Butuan City',
] as const;

const FIELD_STORIES: FieldStory[] = [
  {
    id: 'adn-sample-1',
    title: 'Community Water Access & Local Governance in Action',
    province: 'Agusan del Norte',
    lgu: 'Agusan del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field validation and community engagement highlighting local infrastructure impact.',
    narrative:
      'Ibutang dinhi ang tibuok field story, beneficiary insights, ug milestones gikan sa Province of Agusan del Norte.',
    photos: [
      {
        src: '/images/field-stories/agusan-del-norte-1.jpg',
        alt: 'Agusan del Norte photo 1',
        caption: 'Caption para sa unang litrato sa Agusan del Norte.',
      },
      {
        src: '/images/field-stories/agusan-del-norte-2.jpg',
        alt: 'Agusan del Norte photo 2',
        caption: 'Caption para sa ikaduhang litrato sa Agusan del Norte.',
      },
    ],
  },
  {
    id: 'ads-sample-1',
    title: 'Resilient Infrastructure & Livelihood Pathways',
    province: 'Agusan del Sur',
    lgu: 'Agusan del Sur',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'On-site documentation of project progress and LGU coordination on the ground.',
    narrative:
      'Ibutang dinhi ang tibuok field story ug project highlights gikan sa Province of Agusan del Sur.',
    photos: [
      {
        src: '/images/field-stories/agusan-del-sur-1.jpg',
        alt: 'Agusan del Sur photo 1',
        caption: 'Caption para sa unang litrato sa Agusan del Sur.',
      },
    ],
  },
  {
    id: 'sdn-sample-1',
    title: 'Coastal & Island Community Development Highlights',
    province: 'Surigao del Norte',
    lgu: 'Surigao del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Documenting community resilience and local service delivery across the province.',
    narrative:
      'Ibutang dinhi ang tibuok field story gikan sa Province of Surigao del Norte.',
    photos: [
      {
        src: '/images/field-stories/surigao-del-norte-1.jpg',
        alt: 'Surigao del Norte photo 1',
        caption: 'Caption para sa unang litrato sa Surigao del Norte.',
      },
    ],
  },
  {
    id: 'sds-sample-1',
    title: 'Grassroots Infrastructure & Service Delivery Stories',
    province: 'Surigao del Sur',
    lgu: 'Surigao del Sur',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Capturing field realities, LGU initiatives, and community impact.',
    narrative:
      'Ibutang dinhi ang tibuok field story gikan sa Province of Surigao del Sur.',
    photos: [
      {
        src: '/images/field-stories/surigao-del-sur-1.jpg',
        alt: 'Surigao del Sur photo 1',
        caption: 'Caption para sa unang litrato sa Surigao del Sur.',
      },
    ],
  },
  {
    id: 'pdi-sample-1',
    title: 'Island Governance & Community Transformation',
    province: 'Dinagat Islands',
    lgu: 'Dinagat Islands',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field story documenting local initiatives and community participation in Dinagat Islands.',
    narrative:
      'Ibutang dinhi ang tibuok field story gikan sa Province of Dinagat Islands.',
    photos: [
      {
        src: '/images/field-stories/dinagat-islands-1.jpg',
        alt: 'Dinagat Islands photo 1',
        caption: 'Caption para sa unang litrato sa Dinagat Islands.',
      },
    ],
  },
  {
    id: 'bxu-sample-1',
    title: 'Urban Service Delivery & Field Monitoring Notes',
    province: 'Butuan City',
    lgu: 'Butuan City',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Butuan City.',
    narrative:
      'Ibutang dinhi ang tibuok field story gikan sa Butuan City.',
    photos: [
      {
        src: '/images/field-stories/butuan-city-1.jpg',
        alt: 'Butuan City photo 1',
        caption: 'Caption para sa unang litrato sa Butuan City.',
      },
    ],
  },
];

export default function FieldStoriesPage() {
  const [selectedProvince, setSelectedProvince] = useState<string>('All Provinces');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cardSlideIndex, setCardSlideIndex] = useState<Record<string, number>>({});
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [modalSlideIndex, setModalSlideIndex] = useState<number>(0);
  const [brokenKeys, setBrokenKeys] = useState<Record<string, boolean>>({});

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FIELD_STORIES.filter((story) => {
      const matchesProvince =
        selectedProvince === 'All Provinces' ||
        story.province.toLowerCase() === selectedProvince.toLowerCase();

      if (!matchesProvince) return false;
      if (!q) return true;

      const photoCaptions = story.photos.map((p) => p.caption ?? '').join(' ').toLowerCase();
      return (
        story.title.toLowerCase().includes(q) ||
        story.summary.toLowerCase().includes(q) ||
        story.narrative.toLowerCase().includes(q) ||
        photoCaptions.includes(q) ||
        story.lgu.toLowerCase().includes(q) ||
        story.province.toLowerCase().includes(q) ||
        story.program.toLowerCase().includes(q)
      );
    });
  }, [selectedProvince, searchQuery]);

  const activeStory = useMemo(
    () => FIELD_STORIES.find((s) => s.id === activeStoryId) ?? null,
    [activeStoryId]
  );

  useEffect(() => {
    if (!activeStory) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const total = activeStory.photos.length;
      if (total <= 1) return;
      if (e.key === 'ArrowRight') {
        setModalSlideIndex((prev) => (prev + 1) % total);
      } else if (e.key === 'ArrowLeft') {
        setModalSlideIndex((prev) => (prev - 1 + total) % total);
      } else if (e.key === 'Escape') {
        setActiveStoryId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeStory]);

  const openStoryModal = (story: FieldStory, startIndex = 0) => {
    setActiveStoryId(story.id);
    setModalSlideIndex(startIndex);
  };

  const slideCardPhoto = (
    e: React.MouseEvent,
    storyId: string,
    totalPhotos: number,
    delta: number
  ) => {
    e.stopPropagation();
    if (totalPhotos <= 1) return;
    setCardSlideIndex((prev) => {
      const current = prev[storyId] ?? 0;
      const next = (current + delta + totalPhotos) % totalPhotos;
      return { ...prev, [storyId]: next };
    });
  };

  return (
    <PortalPageShell
      badge="DILG Caraga • PDMU Field Documentation"
      title="Field Stories"
      subtitle="Stories from the ground across Caraga Region XIII — filterable by province with multi-photo slides and captions."
    >
      <div className="space-y-6">
        {/* Filter & Search Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-black text-[#061534]">
                Filter Stories by Province
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing {filteredStories.length} of {FIELD_STORIES.length} stories
              </p>
            </div>

            <div className="w-full sm:w-80">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, caption, or LGU..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#061534] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {PROVINCE_FILTERS.map((prov) => {
              const isActive = selectedProvince === prov;
              return (
                <button
                  key={prov}
                  type="button"
                  onClick={() => setSelectedProvince(prov)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? 'bg-[#061534] text-amber-300 shadow-xs'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {prov}
                </button>
              );
            })}
          </div>
        </section>

        {/* Stories Grid */}
        {filteredStories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No field stories found for the selected province or keyword.
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredStories.map((story) => {
              const totalPhotos = story.photos.length;
              const currentIdx = totalPhotos > 0 ? (cardSlideIndex[story.id] ?? 0) % totalPhotos : 0;
              const currentPhoto = story.photos[currentIdx];
              const photoKey = `${story.id}-${currentIdx}`;
              const isBroken = !currentPhoto?.src || !!brokenKeys[photoKey];
              const displayCaption =
                currentPhoto?.caption?.trim() ||
                story.summary?.trim() ||
                'No caption available yet.';

              return (
                <article
                  key={story.id}
                  onClick={() => openStoryModal(story, currentIdx)}
                  className="group cursor-pointer flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#061534]/35 hover:shadow-md"
                >
                  <div>
                    {/* Slide Photo Container */}
                    <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-slate-100 bg-slate-900">
                      {!isBroken ? (
                        <img
                          src={currentPhoto.src}
                          alt={currentPhoto.alt}
                          onError={() =>
                            setBrokenKeys((prev) => ({ ...prev, [photoKey]: true }))
                          }
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#061534] to-[#122d66] p-4 text-center text-white">
                          <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            {story.province}
                          </span>
                          <p className="mt-2 text-xs font-semibold text-slate-200 break-all">
                            {currentPhoto?.src || 'No photo linked'}
                          </p>
                        </div>
                      )}

                      <span className="absolute left-3 top-3 rounded-full bg-[#061534]/90 px-3 py-1 text-[11px] font-bold text-amber-300 backdrop-blur-xs">
                        {story.province}
                      </span>

                      {totalPhotos > 1 && (
                        <>
                          <span className="absolute right-3 top-3 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-bold text-white">
                            {currentIdx + 1} / {totalPhotos}
                          </span>

                          <button
                            type="button"
                            aria-label="Previous photo"
                            onClick={(e) => slideCardPhoto(e, story.id, totalPhotos, -1)}
                            className="cursor-pointer absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-950"
                          >
                            &lsaquo;
                          </button>

                          <button
                            type="button"
                            aria-label="Next photo"
                            onClick={(e) => slideCardPhoto(e, story.id, totalPhotos, 1)}
                            className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-950"
                          >
                            &rsaquo;
                          </button>

                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5"
                          >
                            {story.photos.map((p, idx) => (
                              <button
                                key={`${story.id}-dot-${idx}`}
                                type="button"
                                aria-label={`Slide ${idx + 1}`}
                                onClick={() =>
                                  setCardSlideIndex((prev) => ({ ...prev, [story.id]: idx }))
                                }
                                className={`cursor-pointer h-1.5 rounded-full transition-all ${
                                  idx === currentIdx
                                    ? 'w-4 bg-amber-300'
                                    : 'w-1.5 bg-white/60 hover:bg-white'
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="p-5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                        <span>{story.program}</span>
                        <span>{story.dateLabel}</span>
                      </div>

                      <h3 className="mt-2 text-base font-black text-[#061534] leading-snug group-hover:text-[#132e6b]">
                        {story.title}
                      </h3>

                      <p className="mt-2 text-xs leading-relaxed text-slate-600 line-clamp-3">
                        {displayCaption}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 px-5 py-3.5 flex items-center justify-between text-xs font-bold text-[#061534]">
                    <span>{story.lgu}</span>
                    <span className="text-amber-700 group-hover:translate-x-0.5 transition-transform">
                      Read Story &rarr;
                    </span>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Story Modal with Slide View & Caption */}
        {activeStory && (
          <div
            onClick={() => setActiveStoryId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          >
            {(() => {
              const total = activeStory.photos.length;
              const idx = total > 0 ? modalSlideIndex % total : 0;
              const photo = activeStory.photos[idx];
              const photoKey = `${activeStory.id}-${idx}`;
              const isBroken = !photo?.src || !!brokenKeys[photoKey];
              const activeCaption =
                photo?.caption?.trim() ||
                activeStory.summary?.trim() ||
                'No caption available yet.';

              return (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                    {!isBroken ? (
                      <img
                        src={photo.src}
                        alt={photo.alt}
                        onError={() =>
                          setBrokenKeys((prev) => ({ ...prev, [photoKey]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#061534] to-[#122d66] p-6 text-center text-white">
                        <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-3 py-1 text-xs font-bold text-amber-300">
                          {activeStory.province}
                        </span>
                        <p className="mt-3 text-sm font-semibold text-slate-200 break-all">
                          {photo?.src || 'No photo linked'}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveStoryId(null)}
                      className="cursor-pointer absolute right-3 top-3 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-bold text-white hover:bg-slate-950"
                    >
                      Close &times;
                    </button>

                    {total > 1 && (
                      <>
                        <span className="absolute left-3 top-3 rounded-full bg-slate-950/75 px-3 py-1 text-xs font-bold text-white">
                          Photo {idx + 1} of {total}
                        </span>

                        <button
                          type="button"
                          aria-label="Previous slide"
                          onClick={() =>
                            setModalSlideIndex((prev) => (prev - 1 + total) % total)
                          }
                          className="cursor-pointer absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-slate-950/75 px-3 py-1.5 text-sm font-bold text-white hover:bg-slate-950"
                        >
                          &lsaquo;
                        </button>

                        <button
                          type="button"
                          aria-label="Next slide"
                          onClick={() =>
                            setModalSlideIndex((prev) => (prev + 1) % total)
                          }
                          className="cursor-pointer absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-slate-950/75 px-3 py-1.5 text-sm font-bold text-white hover:bg-slate-950"
                        >
                          &rsaquo;
                        </button>
                      </>
                    )}
                  </div>

                  {/* Thumbnails if more than 1 photo */}
                  {total > 1 && (
                    <div className="flex gap-2 overflow-x-auto border-b border-slate-100 bg-slate-50 px-6 py-3">
                      {activeStory.photos.map((thumb, tIdx) => {
                        const tKey = `${activeStory.id}-${tIdx}`;
                        const tBroken = !thumb.src || !!brokenKeys[tKey];
                        return (
                          <button
                            key={tKey}
                            type="button"
                            onClick={() => setModalSlideIndex(tIdx)}
                            className={`cursor-pointer relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                              tIdx === idx
                                ? 'border-[#061534] ring-2 ring-amber-300'
                                : 'border-transparent opacity-70 hover:opacity-100'
                            }`}
                          >
                            {!tBroken ? (
                              <img
                                src={thumb.src}
                                alt={thumb.alt}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-[#061534] text-[10px] font-bold text-amber-300">
                                #{tIdx + 1}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="p-6 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="rounded-full bg-amber-100 px-3 py-0.5 text-amber-950">
                        {activeStory.province}
                      </span>
                      <span className="text-slate-500">
                        {activeStory.lgu} &bull; {activeStory.program}
                      </span>
                    </div>

                    <h3 className="text-xl font-black text-[#061534] leading-snug">
                      {activeStory.title}
                    </h3>

                    <p className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-semibold text-slate-800">
                      {activeCaption}
                    </p>

                    <p className="text-sm leading-relaxed text-slate-600">
                      {activeStory.narrative}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </PortalPageShell>
  );
}
