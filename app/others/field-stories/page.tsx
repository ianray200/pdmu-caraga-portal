'use client';

import React, { useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

interface FieldStory {
  id: string;
  title: string;
  province: string;
  lgu: string;
  program: string;
  dateLabel: string;
  caption: string;
  narrative: string;
  imageSrc: string;
  imageAlt: string;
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

// Ilisi o idugang dinhi ang mga stories ug photos gikan sa matag province folder
const FIELD_STORIES: FieldStory[] = [
  {
    id: 'adn-sample-1',
    title: 'Community Water Access & Local Governance in Action',
    province: 'Agusan del Norte',
    lgu: 'Agusan del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    caption: 'Field validation and community engagement highlighting local infrastructure impact.',
    narrative:
      'Add the full field story, beneficiary insights, and key milestones from the Province of Agusan del Norte folder here once photos and captions are finalized.',
    imageSrc: '/images/field-stories/agusan-del-norte-1.jpg',
    imageAlt: 'Agusan del Norte field story photo',
  },
  {
    id: 'ads-sample-1',
    title: 'Resilient Infrastructure & Livelihood Pathways',
    province: 'Agusan del Sur',
    lgu: 'Agusan del Sur',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    caption: 'On-site documentation of project progress and LGU coordination on the ground.',
    narrative:
      'Add the full field story, captions, and project highlights from the Province of Agusan del Sur folder here.',
    imageSrc: '/images/field-stories/agusan-del-sur-1.jpg',
    imageAlt: 'Agusan del Sur field story photo',
  },
  {
    id: 'sdn-sample-1',
    title: 'Coastal & Island Community Development Highlights',
    province: 'Surigao del Norte',
    lgu: 'Surigao del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    caption: 'Documenting community resilience and local service delivery across the province.',
    narrative:
      'Add the full field story and photo captions from the Province of Surigao del Norte folder here.',
    imageSrc: '/images/field-stories/surigao-del-norte-1.jpg',
    imageAlt: 'Surigao del Norte field story photo',
  },
  {
    id: 'sds-sample-1',
    title: 'Grassroots Infrastructure & Service Delivery Stories',
    province: 'Surigao del Sur',
    lgu: 'Surigao del Sur',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    caption: 'Capturing field realities, LGU initiatives, and community impact.',
    narrative:
      'Add the full field story and photo captions from the Province of Surigao del Sur folder here.',
    imageSrc: '/images/field-stories/surigao-del-sur-1.jpg',
    imageAlt: 'Surigao del Sur field story photo',
  },
  {
    id: 'pdi-sample-1',
    title: 'Island Governance & Community Transformation',
    province: 'Dinagat Islands',
    lgu: 'Dinagat Islands',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    caption: 'Field story documenting local initiatives and community participation in Dinagat Islands.',
    narrative:
      'Add the full field story and photo captions from the Province of Dinagat Islands folder here.',
    imageSrc: '/images/field-stories/dinagat-islands-1.jpg',
    imageAlt: 'Dinagat Islands field story photo',
  },
  {
    id: 'bxu-sample-1',
    title: 'Urban Service Delivery & Field Monitoring Notes',
    province: 'Butuan City',
    lgu: 'Butuan City',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    caption: 'Field documentation and highlights from Butuan City.',
    narrative:
      'Add the full field story and photo captions from the Butuan City folder here.',
    imageSrc: '/images/field-stories/butuan-city-1.jpg',
    imageAlt: 'Butuan City field story photo',
  },
];

export default function FieldStoriesPage() {
  const [selectedProvince, setSelectedProvince] = useState<string>('All Provinces');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeStory, setActiveStory] = useState<FieldStory | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FIELD_STORIES.filter((story) => {
      const matchesProvince =
        selectedProvince === 'All Provinces' ||
        story.province.toLowerCase() === selectedProvince.toLowerCase();

      if (!matchesProvince) return false;
      if (!q) return true;

      return (
        story.title.toLowerCase().includes(q) ||
        story.caption.toLowerCase().includes(q) ||
        story.narrative.toLowerCase().includes(q) ||
        story.lgu.toLowerCase().includes(q) ||
        story.province.toLowerCase().includes(q) ||
        story.program.toLowerCase().includes(q)
      );
    });
  }, [selectedProvince, searchQuery]);

  return (
    <PortalPageShell
      badge="DILG Caraga • PDMU Field Documentation"
      title="Field Stories"
      subtitle="Stories from the ground across Caraga Region XIII — filterable by province with photos and captions."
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
              const isBroken = !!brokenImages[story.id];
              return (
                <article
                  key={story.id}
                  onClick={() => setActiveStory(story)}
                  className="group cursor-pointer flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#061534]/35 hover:shadow-md"
                >
                  <div>
                    <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-slate-100 bg-slate-100">
                      {!isBroken ? (
                        <img
                          src={story.imageSrc}
                          alt={story.imageAlt}
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [story.id]: true }))
                          }
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#061534] to-[#122d66] p-4 text-center text-white">
                          <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            {story.province}
                          </span>
                          <p className="mt-2 text-xs font-semibold text-slate-200">
                            Photo slot ready ({story.imageSrc})
                          </p>
                        </div>
                      )}

                      <span className="absolute left-3 top-3 rounded-full bg-[#061534]/90 px-3 py-1 text-[11px] font-bold text-amber-300 backdrop-blur-xs">
                        {story.province}
                      </span>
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
                        {story.caption}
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

        {/* Story Modal */}
        {activeStory && (
          <div
            onClick={() => setActiveStory(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                {!brokenImages[activeStory.id] ? (
                  <img
                    src={activeStory.imageSrc}
                    alt={activeStory.imageAlt}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#061534] to-[#122d66] p-6 text-center text-white">
                    <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-3 py-1 text-xs font-bold text-amber-300">
                      {activeStory.province}
                    </span>
                    <p className="mt-3 text-sm font-semibold text-slate-200">
                      Photo ready to link: {activeStory.imageSrc}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setActiveStory(null)}
                  className="cursor-pointer absolute right-3 top-3 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-bold text-white hover:bg-slate-950"
                >
                  Close &times;
                </button>
              </div>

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
                  {activeStory.caption}
                </p>

                <p className="text-sm leading-relaxed text-slate-600">
                  {activeStory.narrative}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </PortalPageShell>
  );
}
