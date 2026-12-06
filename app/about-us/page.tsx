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
      <div className="w-full max-w-none">
        {/* Leadership Message from the PDMU Head */}
        <section className="mt-8 w-full max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
          <div className="grid w-full grid-cols-1 lg:grid-cols-12">
            {/* Left Column: Chief Portrait & Designation */}
            <div className="flex flex-col items-center justify-center border-b border-slate-200 bg-[#061534] p-6 text-center text-white lg:col-span-4 lg:border-b-0 lg:border-r lg:p-8">
              <div className="mb-4 flex h-56 w-44 items-center justify-center overflow-hidden rounded-xl border-2 border-amber-400/80 bg-[#0d2558] shadow-md sm:h-64 sm:w-52">
                {!chiefImgError ? (
                  <img
                    src="/logo/pdmu-chief.png"
                    alt="Jojo A. Serenado — LGOO VI, Project Development and Management Unit - Head"
                    onError={() => setChiefImgError(true)}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="px-3 text-xs font-bold text-amber-300">
                    Upload photo to public/logo/pdmu-chief.png
                  </div>
                )}
              </div>

              <h3 className="text-lg font-black tracking-wide text-white uppercase">
                JOJO A. SERENADO
              </h3>
              <p className="mt-1 text-xs font-semibold leading-snug text-amber-300">
                LGOO VI – Project Development and Management Unit - Head
              </p>
              <span className="mt-3 inline-block rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-200">
                DILG Region XIII (Caraga)
              </span>
            </div>

            {/* Right Column: Official Leadership Message */}
            <div className="w-full p-6 text-slate-800 sm:p-8 lg:col-span-8 lg:p-10">
              <div className="mb-4 flex items-center gap-2.5 border-b border-slate-200 pb-3">
                <span className="h-3 w-1 rounded-full bg-amber-500" />
                <h2 className="text-2xl font-black tracking-wide text-[#061534] uppercase">
                  LEADERSHIP
                </h2>
              </div>

              <div className="w-full max-w-none space-y-4 text-sm leading-relaxed text-slate-700">
                <p className="font-semibold text-slate-900">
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

                <p className="border-t border-slate-100 pt-3 font-semibold text-[#061534]">
                  Together—powered by technology, driven by competent people, and anchored on public service—we remain steadfast in building resilient and progressive communities across the region.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Meet the Core Team */}
        <section className="mt-8 w-full max-w-none rounded-2xl bg-[#061534] p-6 text-white shadow-lg sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-wide">MEET THE CORE TEAM</h2>
              <p className="mt-1 text-sm text-slate-300">
                DILG Caraga • Region XIII — Project Development and Management Unit
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenModal}
              className="rounded-lg border border-white/20 bg-[#0d2558] px-4 py-2 text-sm font-medium text-white transition hover:border-amber-400 hover:bg-amber-400 hover:font-semibold hover:text-[#061534]"
            >
              View Fullscreen &amp; Zoom
            </button>
          </div>

          <div className="w-full rounded-2xl bg-white p-4 text-center shadow-md sm:p-6">
            <img
              src="/org-chart-pdmu.jpg"
              alt="PDMU Caraga Organizational Chart"
              onClick={handleOpenModal}
              className="mx-auto h-auto max-h-[950px] w-full max-w-none cursor-zoom-in rounded-lg object-contain"
            />
          </div>
        </section>
      </div>

      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0b1936] text-white shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#07132b] px-4 py-3">
              <span className="text-sm font-semibold">PDMU Organizational Chart</span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="rounded-md bg-[#0d2558] px-3 py-1 text-sm hover:bg-amber-400 hover:text-[#061534]"
                >
                  -
                </button>
                <span className="min-w-[52px] text-center text-xs font-medium">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="rounded-md bg-[#0d2558] px-3 py-1 text-sm hover:bg-amber-400 hover:text-[#061534]"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={handleZoomReset}
                  className="rounded-md bg-white/10 px-3 py-1 text-xs hover:bg-white/20"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md bg-rose-600/80 px-3 py-1 text-xs font-semibold hover:bg-rose-600"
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
