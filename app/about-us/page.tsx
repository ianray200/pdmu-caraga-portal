'use client';

import React, { useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

export default function Page() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [chiefImgError, setChiefImgError] = useState(false);

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(2.5, Number((prev + 0.25).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(0.75, Number((prev - 0.25).toFixed(2))));
  };

  const handleZoomReset = () => {
    setZoom(1);
  };

  const handleOpenModal = () => {
    setZoom(1);
    setIsModalOpen(true);
  };

  return (
    <PortalPageShell
      badge="DILG Caraga PDMU"
      title="About Us"
      subtitle="Mandate, functions, and regional team of the Project Development and Management Unit in Caraga."
    >
      <div className="mx-auto max-w-6xl space-y-8 py-2">
        {/* Clean Modern Split Leadership Card */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-4 shadow-[0_20px_50px_rgba(6,21,52,0.08)] sm:p-6 lg:p-8">
          {/* Subtle Navy & Amber Ambient Accents */}
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blue-950/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl" />

          <div className="relative z-10 grid grid-cols-1 items-stretch gap-7 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: Dark Navy Theme Matching Top Header */}
            <div className="flex flex-col justify-between rounded-3xl border border-amber-400/25 bg-gradient-to-b from-[#061534] via-[#0b1f4a] to-[#040e24] p-6 text-white shadow-md sm:p-7 lg:col-span-5">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  DILG Caraga • Region XIII
                </span>

                <h2 className="mt-4 text-2xl font-bold leading-snug tracking-tight text-white sm:text-3xl">
                  Systems are only as strong as the people behind them.
                </h2>

                <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-amber-300/90">
                  Technology empowers. Human judgment delivers.
                </p>
              </div>

              <div className="mt-6 overflow-hidden rounded-2xl border border-white/15 bg-slate-900/70">
                {!chiefImgError ? (
                  <img
                    src="/logo/pdmu-chief.png"
                    alt="Jojo A. Serenado — PDMU Head"
                    onError={() => setChiefImgError(true)}
                    className="h-72 w-full object-cover object-top sm:h-80"
                  />
                ) : (
                  <div className="flex h-72 w-full flex-col items-center justify-center p-6 text-center sm:h-80">
                    <span className="text-xs font-semibold text-amber-200">
                      Upload photo to public/logo/pdmu-chief.png
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-4">
                <div>
                  <p className="text-sm font-bold tracking-tight text-white">
                    JOJO A. SERENADO
                  </p>
                  <p className="text-xs text-slate-300">
                    LGOO VI • PDMU Head, DILG Caraga
                  </p>
                </div>
                <span className="rounded-full border border-amber-400/30 bg-amber-400/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  Leadership
                </span>
              </div>
            </div>

            {/* Right Column: Minimal Editorial Message */}
            <div className="flex flex-col justify-between py-1 lg:col-span-7 lg:py-3">
              <div>
                <div className="mb-5">
                  <p className="text-xs font-semibold uppercase tracking-widest text-amber-600">
                    Leadership Statement
                  </p>
                  <h3 className="mt-1 text-2xl font-bold tracking-tight text-[#061534] sm:text-3xl">
                    People, Integrity &amp; Public Trust
                  </h3>
                </div>

                <div className="space-y-4 text-sm leading-relaxed text-slate-600">
                  <p className="font-medium text-slate-800">
                    Welcome to the official web portal of the Project Development and Management Unit (PDMU) of DILG Region XIII (Caraga).
                  </p>

                  <p>
                    In an era defined by rapid technological transformation, digital innovation has reshaped how we track, analyze, and report public infrastructure. Tools like SubayBAYAN, geotagging platforms, and data-driven dashboards have elevated transparency and efficiency in local governance. Yet, as technology continues to evolve, one fundamental truth remains unchanged: systems are only as strong as the people behind them.
                  </p>

                  <p>
                    At the heart of DILG Caraga’s infrastructure governance is a dedicated team of engineers, project evaluators, and technical personnel who serve as the frontline stewards of public trust. Through rigorous monitoring and evaluation of Local Government Unit (LGU) infrastructure—most notably projects funded under the Local Government Support Fund (LGSF)—our personnel ensure that every peso of government investment translates into safe, resilient, and high-impact facilities for Caraganon communities.
                  </p>

                  <p>
                    Safeguarding public investments requires more than digital tools; it demands sharp technical judgment, integrity on the ground, and a relentless commitment to continuous learning. That is why we place equal value on upskilling our people as we do on adopting emerging technologies. By equipping our personnel with advanced technical competencies, regulatory mastery, and adaptive problem-solving skills, we ensure that innovation and human expertise move forward hand in hand.
                  </p>

                  <p>
                    This PDMU web portal stands as both a window into our operations and a testament to our enduring commitment. It reflects our resolve to uphold transparency, strengthen LGU capacities, and champion excellence in infrastructure governance across every province, city, and municipality in Caraga.
                  </p>

                  <p className="rounded-2xl border border-slate-200/90 border-l-4 border-l-[#061534] bg-slate-50/90 p-4 font-medium text-slate-800">
                    Together—powered by technology, driven by competent people, and anchored on public service—we remain steadfast in building resilient and progressive communities across the region.
                  </p>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <span className="font-semibold text-[#061534]">
                  JOJO A. SERENADO • LGOO VI, PDMU Head
                </span>
                <span>DILG Region XIII (Caraga)</span>
              </div>
            </div>
          </div>
        </section>

        {/* Minimal Modern Core Team Section */}
        <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_16px_40px_rgba(6,21,52,0.06)] sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-amber-600">
                Regional Structure
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-[#061534] sm:text-2xl">
                Meet the Core Team
              </h2>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                DILG Caraga • Region XIII — Project Development and Management Unit
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenModal}
              className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-[#061534] transition hover:border-[#061534] hover:bg-[#061534] hover:text-amber-300"
            >
              View Fullscreen &amp; Zoom
            </button>
          </div>

          <div className="w-full overflow-hidden rounded-2xl border border-slate-100 bg-slate-50/60 p-3 text-center sm:p-6">
            <img
              src="/org-chart-pdmu.jpg"
              alt="PDMU Caraga Organizational Chart"
              onClick={handleOpenModal}
              className="mx-auto h-auto max-h-[1100px] w-full cursor-zoom-in rounded-xl object-contain"
            />
          </div>
        </section>
      </div>

      {/* Fullscreen Modal */}
      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#061534] text-white shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#040e24] px-5 py-3.5">
              <span className="text-sm font-semibold">PDMU Organizational Chart</span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="cursor-pointer rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                >
                  -
                </button>
                <span className="min-w-[52px] text-center text-xs font-semibold">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="cursor-pointer rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={handleZoomReset}
                  className="cursor-pointer rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="cursor-pointer rounded-lg bg-rose-600/85 px-3.5 py-1.5 text-xs font-semibold hover:bg-rose-600"
                >
                  ✕ Close
                </button>
              </div>
            </div>

            <div className="overflow-auto bg-white p-6 text-center">
              <img
                src="/org-chart-pdmu.jpg"
                alt="PDMU Caraga Organizational Chart Full View"
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top center',
                }}
                className="mx-auto h-auto max-w-full transition-transform duration-150"
              />
            </div>
          </div>
        </div>
      )}
    </PortalPageShell>
  );
}
