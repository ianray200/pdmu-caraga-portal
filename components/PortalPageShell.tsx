import Link from 'next/link';
import Navbar from './Navbar';

interface PortalPageShellProps {
  badge: string;
  title: string;
  subtitle: string;
  backHref?: string;
  backLabel?: string;
  children?: React.ReactNode;
}

export default function PortalPageShell({
  badge,
  title,
  subtitle,
  backHref = '/',
  backLabel = 'Back to Home',
  children,
}: PortalPageShellProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        DILG Caraga • Project Development and Management Unit (PDMU) Web Portal
      </div>

      <Navbar />

      <section className="bg-gradient-to-r from-blue-950 via-blue-900 to-slate-900 text-white py-10 px-4 sm:px-6 lg:px-8 border-b-4 border-amber-500">
        <div className="max-w-7xl mx-auto">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 mb-4"
          >
            <span>←</span>
            <span>{backLabel}</span>
          </Link>

          <div className="inline-block bg-blue-950/80 border border-amber-400/40 text-amber-300 text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full mb-2">
            {badge}
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
          <p className="text-slate-200 text-sm sm:text-base mt-2 max-w-3xl">{subtitle}</p>
        </div>
      </section>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children ?? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-900 mb-1">
                Overview
              </p>
              <h2 className="text-lg font-bold text-slate-900 mb-2">Program Summary</h2>
              <p className="text-sm text-slate-600">
                Key guidelines, scope, and regional updates for {title} under DILG Caraga PDMU.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-600 mb-1">
                Tracking & Reports
              </p>
              <h2 className="text-lg font-bold text-slate-900 mb-2">Google Sheet / Dashboard</h2>
              <p className="text-sm text-slate-600">
                Ready for live Google Sheet data integration, project status tables, and filter tools.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
                Resources
              </p>
              <h2 className="text-lg font-bold text-slate-900 mb-2">Forms, Issuances & Links</h2>
              <p className="text-sm text-slate-600">
                Quick access to templates, memos, validation checklists, and focal person guidance.
              </p>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-slate-900 text-slate-400 text-xs py-5 px-4 text-center border-t border-slate-800">
        PDMU Webportal V.1 • Department of the Interior and Local Government — Caraga Region (Region XIII)
      </footer>
    </div>
  );
}