'use client';

import React, { useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

export default function Page() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [zoom, setZoom] = useState(1);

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
      <section className="mt-8 rounded-2xl bg-[#061534] p-6 text-white shadow-lg">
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

        <div className="rounded-2xl bg-white p-4 text-center shadow-md sm:p-6">
          <img
            src="/org-chart-pdmu.jpg"
            alt="PDMU Caraga Organizational Chart"
            onClick={handleOpenModal}
            className="mx-auto h-auto max-h-[900px] w-auto max-w-full cursor-zoom-in rounded-lg object-contain"
          />
        </div>
      </section>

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