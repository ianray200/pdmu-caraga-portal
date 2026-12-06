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
      <div className="-mx-4 -my-2 w-[calc(100%+2rem)] max-w-none sm:-mx-6 sm:w-[calc(100%+3rem)] lg:-mx-10 lg:w-[calc(100%+5rem)] px-4 sm:px-6 lg:px-10">
        
        {/* Editorial Poster Style Leadership Section */}
        <section className="mt-6 w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xl">
          <div className="grid w-full grid-cols-1 lg:grid-cols-12 min-h-[600px]">
            
            {/* Left Column: Big Typography Quote & Full Official Message */}
            <div className="lg:col-span-7 p-8 sm:p-12 lg:p-14 flex flex-col justify-between bg-gradient-to-br from-white via-slate-50/50 to-blue-50/30 relative">
              
              {/* Background Quote Mark Watermark */}
              <div className="absolute top-4 left-6 text-slate-100 font-serif text-[180px] leading-none select-none pointer-events-none z-0 opacity-75">
                “
              </div>

              <div className="relative z-10">
                {/* Header Tag */}
                <span className="inline-block bg-[#061534] text-white text-[10px] font-black uppercase tracking-widest px-3.5 py-1.5 rounded-full mb-6">
                  LEADERSHIP STATEMENT
                </span>

                {/* Main Hero Quote Banner */}
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-[#061534] tracking-tight leading-tight mb-4 lowercase">
                  systems are only as strong as the people behind them.
                </h2>
                
                <p className="text-sm font-semibold text-amber-600 uppercase tracking-wider mb-8">
                  technology empowers. human judgment delivers.
                </p>

                {/* Quote Block with Vertical Accent Line */}
                <div className="pl-5 border-l-2 border-[#061534] space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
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

                  <p className="pt-2 font-bold text-[#061534]">
                    Together—powered by technology, driven by competent people, and anchored on public service—we remain steadfast in building resilient and progressive communities across the region.
                  </p>
                </div>
              </div>

              {/* Chief Name & Designation Stamp */}
              <div className="relative z-10 mt-10 pt-6 border-t border-slate-200/80">
                <h3 className="text-xl font-black text-[#061534] tracking-tight uppercase">
                  JOJO A. SERENADO
                </h3>
                <p className="text-xs font-bold text-slate-600">
                  LGOO VI – Project Development and Management Unit - Head
                </p>
                <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                  DILG Region XIII (Caraga)
                </p>
              </div>
            </div>

            {/* Right Column: Hero Portrait Showcase with Subtle Overlay */}
            <div className="lg:col-span-5 bg-gradient-to-b from-[#061534] via-[#091f4a] to-[#040e24] relative flex flex-col justify-end overflow-hidden p-8 sm:p-12">
              
              {/* Background Glow Effect */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#061534] via-transparent to-transparent z-10 opacity-80" />

              {/* Photo Display Card */}
              <div className="relative z-0 w-full h-full min-h-[420px] flex items-center justify-center">
                {!chiefImgError ? (
                  <img
                    src="/logo/pdmu-chief.png"
                    alt="Jojo A. Serenado — PDMU Head"
                    onError={() => setChiefImgError(true)}
                    className="w-full h-full object-cover object-top rounded-2xl shadow-2xl border border-white/10 filter drop-shadow-xl"
                  />
                ) : (
                  <div className="w-full h-80 rounded-2xl border-2 border-dashed border-amber-400/60 bg-[#0d2558] flex flex-col items-center justify-center p-6 text-center">
                    <span className="text-xs font-bold text-amber-300">
                      Upload photo to public/logo/pdmu-chief.png
                    </span>
                  </div>
                )}
              </div>

              {/* Floating Badge Overlay */}
              <div className="relative z-20 mt-6 bg-white/10 backdrop-blur-md border border-white/15 p-4 rounded-2xl text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                      DILG Caraga Region XIII
                    </p>
                    <p className="text-xs font-extrabold text-white">
                      PDMU Executive Leadership
                    </p>
                  </div>
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                </div>
              </div>

            </div>
          </div>
        </section>

        {/* Meet the Core Team Section */}
        <section className="mt-8 w-full overflow-hidden rounded-3xl bg-[#061534] p-6 text-white shadow-lg sm:p-8 lg:p-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-wide">MEET THE CORE TEAM</h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                DILG Caraga • Region XIII — Project Development and Management Unit
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenModal}
              className="rounded-xl border border-white/20 bg-[#0d2558] px-5 py-2.5 text-xs font-bold text-white transition hover:border-amber-400 hover:bg-amber-400 hover:text-[#061534]"
            >
              View Fullscreen &amp; Zoom
            </button>
          </div>

          <div className="w-full rounded-2xl bg-white p-4 text-center shadow-md sm:p-8">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b1936] text-white shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#07132b] px-5 py-3.5">
              <span className="text-sm font-bold">PDMU Organizational Chart</span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="rounded-lg bg-[#0d2558] px-3 py-1.5 text-xs font-bold hover:bg-amber-400 hover:text-[#061534]"
                >
                  -
                </button>
                <span className="min-w-[52px] text-center text-xs font-semibold">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="rounded-lg bg-[#0d2558] px-3 py-1.5 text-xs font-bold hover:bg-amber-400 hover:text-[#061534]"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={handleZoomReset}
                  className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg bg-rose-600/80 px-3.5 py-1.5 text-xs font-bold hover:bg-rose-600"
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
