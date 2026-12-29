'use client';

import { useEffect, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';
import ExportAllReportsButton from '@/components/ExportAllReportsButton';

const EXTRACTION_MODULES = [
  {
    folder: '01-LRBI/',
    title: 'LRBI — Road Inventory & Action Plan',
    themeLabel: 'Deep Teal • 16:9 Presentation Slides',
    badgeClass: 'border-[#0b5d7f]/30 bg-[#dff2ff] text-[#0b5d7f]',
    cardAccent: 'border-t-4 border-t-[#0b5d7f]',
    items: [
      '00 — Summary of RBIS Action Plan Submission (Caraga Region)',
      'Agusan del Norte & Butuan City, Agusan del Sur, Dinagat Islands',
      'Surigao del Norte & Surigao del Sur (auto-split Part 1 & Part 2)',
      'Auto-normalized ratings (>100% capped at 100.00%, #DIV/0! = 0.00%)',
    ],
  },
  {
    folder: '02-LPMC/',
    title: 'LPMC — Monitoring Committee Matrix',
    themeLabel: 'Light Red / Soft Rose Theme',
    badgeClass: 'border-rose-300 bg-rose-50 text-rose-800',
    cardAccent: 'border-t-4 border-t-[#be123c]',
    items: [
      'Agusan del Norte, Agusan del Sur & Butuan City',
      'Surigao del Norte, Surigao del Sur & Dinagat Islands',
      '11-indicator compliance checklist (EO, WFP, Training, RPMES & Minutes Q1–Q4)',
      'Distinct Soft Rose visual theme to differentiate from Infra Audit',
    ],
  },
  {
    folder: '03-Infrastructure-Audit/',
    title: 'Infrastructure Audit — Compliance Matrix',
    themeLabel: 'Deep Navy Blue Theme',
    badgeClass: 'border-[#061534]/25 bg-slate-100 text-[#061534]',
    cardAccent: 'border-t-4 border-t-[#061534]',
    items: [
      'Agusan del Norte, Agusan del Sur & Butuan City',
      'Surigao del Norte, Surigao del Sur & Province of Dinagat Islands',
      'Live Google Sheet checklist ratings & total lacking items per province',
      'Full-width header badge & official DILG / PDMU branding',
    ],
  },
];

export default function Page() {
  const [asOfDate, setAsOfDate] = useState<string>('');

  useEffect(() => {
    setAsOfDate(
      new Date().toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    );
  }, []);

  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="DATA EXTRACTION"
      subtitle="One-click extraction of live LRBI, LPMC, and Infrastructure Audit presentation slides packaged into an organized ZIP file."
    >
      <div className="mx-auto w-full max-w-[1600px] space-y-6 font-sans tabular-nums">
        {/* Main 1-Click Extraction Banner Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                  Live Multi-Sheet Sync
                </span>
                {asOfDate && (
                  <span className="text-xs font-medium text-slate-500">
                    Report Date Stamp: {asOfDate}
                  </span>
                )}
              </div>

              <h2 className="text-2xl font-black text-[#061534]">
                Consolidated PDMU Caraga Report Pack (ZIP)
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Pulls the latest live data from the{' '}
                <span className="font-bold text-slate-800">LRBI</span>,{' '}
                <span className="font-bold text-slate-800">LPMC</span>, and{' '}
                <span className="font-bold text-slate-800">
                  Infrastructure Audit
                </span>{' '}
                trackers, renders all provincial presentation PNGs with their
                respective color themes and official logos, and downloads
                everything in a single organized ZIP archive.
              </p>
            </div>

            <div className="shrink-0">
              <ExportAllReportsButton
                label="Download All Reports (ZIP)"
                className="cursor-pointer rounded-xl bg-[#061534] px-6 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-[#0d2558] disabled:cursor-wait disabled:opacity-70"
              />
              <p className="mt-2 text-right text-[11px] font-medium text-slate-500">
                Includes 3 organized folders &bull; ~20 PNG slides
              </p>
            </div>
          </div>
        </section>

        {/* Breakdown of Included Folders & Slide Themes */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {EXTRACTION_MODULES.map((mod) => (
            <div
              key={mod.folder}
              className={`flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ${mod.cardAccent}`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                    {mod.folder}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${mod.badgeClass}`}
                  >
                    {mod.themeLabel}
                  </span>
                </div>

                <h3 className="mt-4 text-lg font-black text-[#061534]">
                  {mod.title}
                </h3>

                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                  {mod.items.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </section>

        {/* Quick Notes */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-4 text-xs text-slate-600">
          <p className="font-bold text-[#061534]">Extraction Notes:</p>
          <p className="mt-1 leading-relaxed">
            Every click fetches fresh data directly from the live trackers
            (no cached snapshots). Allow a few seconds while all high-resolution
            16:9 PNG slides are rendered and packaged into{' '}
            <span className="font-semibold text-slate-800">
              PDMU-Caraga-Reports-YYYY-MM-DD.zip
            </span>
            .
          </p>
        </section>
      </div>
    </PortalPageShell>
  );
}
