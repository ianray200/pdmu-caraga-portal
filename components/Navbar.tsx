'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

const programLinks = [
  { label: 'PUBLICATION', href: '/programs/publication' },
  { label: 'LRBI', href: '/programs/lrbi' },
  { label: 'LPMC', href: '/programs/lmpc' },
  { label: 'INFRASTRUCTURE AUDIT', href: '/programs/infrastructure-audit' },
  { label: 'RSSA EXTRACTION', href: '/programs/rssa-extraction' },
  { label: 'DATA EXTRACTION', href: '/programs/data-extraction' },
];

const fundingLinks = [
  { label: 'LGSF Dashboard', href: '/funding-programs/lgsf' },
  { label: 'SBDP', href: '/funding-programs/sbdp' },
  { label: 'FALGU', href: '/funding-programs/falgu' },
  { label: 'GEF', href: '/funding-programs/gef' },
  { label: 'SAFPB', href: '/funding-programs/safpb' },
  { label: 'G3P', href: '/funding-programs/g3p' },
  { label: 'RLIP', href: '/funding-programs/rlip' },
  { label: 'RAPID', href: '/funding-programs/rapid' },
];

const otherLinks = [
  { label: 'FIELD STORIES', href: '/others/field-stories' },
  { label: 'USER GUIDE', href: '/others/user-guide' },
  { label: 'PROJECT SPOTLIGHT', href: '/others/project-spotlight' },
  { label: 'ISSUANCES AND GUIDELINES', href: '/others/issuances-and-guidelines' },
  { label: 'ADMIN', href: '/admin' },
  { label: 'USER LOGIN', href: '/user-login' },
];

export default function Navbar() {
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleMenu = (key: string) => {
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  const closeAll = () => {
    setOpenMenu(null);
    setMobileOpen(false);
  };

  const isGroupActive = (prefix: string) => pathname.startsWith(prefix);

  return (
    <header className="sticky top-0 z-50 w-full backdrop-blur-md bg-white/95 border-b border-slate-200/80 shadow-sm">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <Link href="/" onClick={closeAll} className="flex items-center gap-2.5 shrink-0 group">
          <img
            src="/logo/pdmu-logo.png"
            alt="PDMU Logo"
            className="h-9 w-auto object-contain group-hover:scale-105 transition"
          />
          <div className="leading-tight">
            <span className="font-extrabold text-sm sm:text-base text-slate-900 tracking-tight block">
              PDMU Webportal
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 hidden sm:block">
              DILG Caraga • Region XIII
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-1 text-xs font-semibold tracking-wide text-slate-700">
          <Link
            href="/"
            onClick={closeAll}
            className={`px-3 py-2 rounded-lg transition ${
              pathname === '/'
                ? 'bg-blue-950 text-amber-400'
                : 'hover:bg-slate-100 hover:text-blue-900'
            }`}
          >
            HOME
          </Link>

          {/* DILG Programs Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('programs')}
              className={`px-3 py-2 rounded-lg transition flex items-center gap-1 ${
                isGroupActive('/programs')
                  ? 'bg-blue-950 text-amber-400'
                  : 'hover:bg-slate-100 hover:text-blue-900'
              }`}
            >
              PROGRAMS & INITIATIVES <span className="text-[10px]">▾</span>
            </button>
            {openMenu === 'programs' && (
              <div className="absolute left-0 mt-2 w-60 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-50">
                {programLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeAll}
                    className={`block px-4 py-2.5 text-xs transition ${
                      pathname === item.href
                        ? 'bg-amber-50 text-blue-950 font-bold border-l-4 border-amber-500'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-blue-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Link
            href="/about-us"
            onClick={closeAll}
            className={`px-3 py-2 rounded-lg transition ${
              pathname === '/about-us'
                ? 'bg-blue-950 text-amber-400'
                : 'hover:bg-slate-100 hover:text-blue-900'
            }`}
          >
            ABOUT US
          </Link>

          {/* Funding Programs Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('funding')}
              className={`px-3 py-2 rounded-lg transition flex items-center gap-1 ${
                isGroupActive('/funding-programs')
                  ? 'bg-blue-950 text-amber-400'
                  : 'hover:bg-slate-100 hover:text-blue-900'
              }`}
            >
              FUNDING PROGRAMS <span className="text-[10px]">▾</span>
            </button>
            {openMenu === 'funding' && (
              <div className="absolute left-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-50">
                {fundingLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeAll}
                    className={`block px-4 py-2.5 text-xs transition ${
                      pathname === item.href
                        ? 'bg-amber-50 text-blue-950 font-bold border-l-4 border-amber-500'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-blue-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Link
            href="/issues-and-concerns"
            onClick={closeAll}
            className={`px-3 py-2 rounded-lg transition ${
              pathname === '/issues-and-concerns'
                ? 'bg-blue-950 text-amber-400'
                : 'hover:bg-slate-100 hover:text-blue-900'
            }`}
          >
            ISSUES
          </Link>

          <Link
            href="/virtual-office"
            onClick={closeAll}
            className={`px-3 py-2 rounded-lg transition ${
              pathname === '/virtual-office'
                ? 'bg-blue-950 text-amber-400'
                : 'hover:bg-slate-100 hover:text-blue-900'
            }`}
          >
            VIRTUAL OFFICE
          </Link>

          <Link
            href="/team-access"
            onClick={closeAll}
            className={`px-3 py-2 rounded-lg transition ${
              pathname === '/team-access'
                ? 'bg-blue-950 text-amber-400'
                : 'hover:bg-slate-100 hover:text-blue-900'
            }`}
          >
            TEAM ACCESS
          </Link>

          {/* Others Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('others')}
              className={`px-3 py-2 rounded-lg transition flex items-center gap-1 ${
                isGroupActive('/others') || pathname === '/admin'
                  ? 'bg-blue-950 text-amber-400'
                  : 'hover:bg-slate-100 hover:text-blue-900'
              }`}
            >
              OTHERS <span className="text-[10px]">▾</span>
            </button>
            {openMenu === 'others' && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-50">
                {otherLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeAll}
                    className={`block px-4 py-2.5 text-xs transition ${
                      pathname === item.href
                        ? 'bg-amber-50 text-blue-950 font-bold border-l-4 border-amber-500'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-blue-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Mobile Toggle Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle Menu"
          className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-800 hover:bg-slate-100 text-sm font-bold"
        >
          {mobileOpen ? '✕' : '☰'}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 px-4 py-4 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
          <div className="flex flex-col gap-1">
            <Link href="/" onClick={closeAll} className="px-3 py-2 rounded-lg font-bold text-slate-900 hover:bg-slate-100">
              Home
            </Link>
            <Link href="/about-us" onClick={closeAll} className="px-3 py-2 rounded-lg font-bold text-slate-900 hover:bg-slate-100">
              About Us
            </Link>
            <Link href="/issues-and-concerns" onClick={closeAll} className="px-3 py-2 rounded-lg font-bold text-slate-900 hover:bg-slate-100">
              Issues & Concerns
            </Link>
            <Link href="/virtual-office" onClick={closeAll} className="px-3 py-2 rounded-lg font-bold text-slate-900 hover:bg-slate-100">
              PDMU Virtual Office
            </Link>
            <Link href="/team-access" onClick={closeAll} className="px-3 py-2 rounded-lg font-bold text-slate-900 hover:bg-slate-100">
              PDMU Team Access
            </Link>
          </div>

          <div>
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              DILG Programs & Initiatives
            </p>
            {programLinks.map((item) => (
              <Link key={item.href} href={item.href} onClick={closeAll} className="block px-3 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100">
                {item.label}
              </Link>
            ))}
          </div>

          <div>
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Funding Programs
            </p>
            <div className="grid grid-cols-2 gap-1">
              {fundingLinks.map((item) => (
                <Link key={item.href} href={item.href} onClick={closeAll} className="block px-3 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100">
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Others
            </p>
            {otherLinks.map((item) => (
              <Link key={item.href} href={item.href} onClick={closeAll} className="block px-3 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100">
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
