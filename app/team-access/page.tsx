<div className="no-print w-full bg-[#061534] text-white rounded-2xl p-6 sm:p-7 border-b-4 border-amber-500 shadow-md mb-6 flex flex-wrap items-center justify-between gap-4">
  <div>
    <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-2">
      PDMU Caraga &bull; Project Monitoring &amp; Briefing Hub
    </span>
    <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
      Project Status, Accomplishment &amp; Lacking Docs Tracker
    </h1>
    <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-3xl">
      PULSE Updating &amp; Document Tracker &bull; Real-time project status &amp; accomplishments via PULSE, lacking documents tracking, multi-filters, and print-ready Executive Summary briefs.
    </p>
  </div>

  {activeAccount && (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setShowExecutiveBrief((prev) => !prev)}
        className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow transition cursor-pointer"
      >
        {showExecutiveBrief ? 'Hide Executive Summary' : 'Executive Summary Brief'}
      </button>
      <button
        type="button"
        onClick={handlePrintBrief}
        className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
      >
        Print Summary
      </button>
    </div>
  )}
</div>
