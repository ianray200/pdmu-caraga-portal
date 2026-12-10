'use client';

import React from 'react';
import PortalPageShell from '@/components/PortalPageShell';

export default function Page() {
  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="LRBI"
      subtitle="Data cleared — ready for updated LRBI dataset."
    >
      <div className="w-full max-w-[1600px] mx-auto">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            LRBI • Data Cleared
          </span>
          <h2 className="mt-3 text-xl font-black text-[#061534]">
            No LRBI Data Displayed
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Previous entries were cleared because of incorrect data. Ready once
            new LRBI source data is provided.
          </p>
        </div>
      </div>
    </PortalPageShell>
  );
}
