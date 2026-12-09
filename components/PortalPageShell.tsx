import React from 'react';
import Navbar from '@/components/Navbar';

interface PortalPageShellProps {
  badge?: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export default function PortalPageShell({
  badge,
  title,
  subtitle,
  children,
}: PortalPageShellProps) {
  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 flex flex-col">
      <div className="bg-[#061534] text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web Portal • DILG Caraga Region XIII
      </div>
      <Navbar />

      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-7">
        <div className="w-full bg-[#061534] text-white rounded-2xl p-6 sm:p-7 border-b-4 border-amber-500 shadow-md mb-6">
          {badge && (
            <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-2">
              {badge}
            </span>
          )}
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-200 mt-1">{subtitle}</p>
          )}
        </div>

        {children}
      </main>
    </div>
  );
}
