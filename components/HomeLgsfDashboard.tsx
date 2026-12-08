'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

interface LgsfProgramBreakdownItem {
  name: string;
  projects: number;
  allocation: number;
  accomplishmentPct: number;
  href: string;
}

export interface LgsfSummarySnapshot {
  scopeLabel: string;
  totalProjects: number;
  completedProjects: number;
  completionRatePct: number;
  totalSubsidy: number;
  totalFa2: number;
  financialUtilizationPct: number;
  avgPhysicalPct: number;
  programs: LgsfProgramBreakdownItem[];
  isLiveData?: boolean;
}

const FALLBACK_LGSF_SNAPSHOT: LgsfSummarySnapshot = {
  scopeLabel: 'Caraga Region XIII • LGSF Overview',
  totalProjects: 0,
  completedProjects: 0,
  completionRatePct: 0,
  totalSubsidy: 0,
  totalFa2: 0,
  financialUtilizationPct: 0,
  avgPhysicalPct: 0,
  isLiveData: false,
  programs: [
    {
      name: 'SBDP',
      projects: 0,
      allocation: 0,
      accomplishmentPct: 0,
      href: '/funding-programs/sbdp',
    },
    {
      name: 'FALGU',
      projects: 0,
      allocation: 0,
      accomplishmentPct: 0,
      href: '/funding-programs/falgu',
    },
    {
      name: 'GEF',
      projects: 0,
      allocation: 0,
      accomplishmentPct: 0,
      href: '/funding-programs/gef',
    },
    {
      name: 'SAFPB',
      projects: 0,
      allocation: 0,
      accomplishmentPct: 0,
      href: '/funding-programs/safpb',
    },
    {
      name: 'G3P',
      projects: 0,
      allocation: 0,
      accomplishmentPct: 0,
      href: '/funding-programs/g3p',
    },
  ],
};

function toNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = Number(val.replace(/[^0-9.-]+/g, ''));
    return Number.isFinite(cleaned) ? cleaned : 0;
  }
  return 0;
}

function formatCompactCurrency(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '₱0.00';
  if (amount >= 1_000_000_000) {
    return `₱${(amount / 1_000_000_000).toFixed(2)}B`;
  }
  if (amount >= 1_000_000) {
    return `₱${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (amount >= 1_000) {
    return `₱${(amount / 1_000).toFixed(1)}K`;
  }
  return `₱${amount.toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;
}

function normalizeSnapshot(raw: unknown): LgsfSummarySnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const payload =
    obj.summary && typeof obj.summary === 'object'
      ? (obj.summary as Record<string, unknown>)
      : obj.data && typeof obj.data === 'object'
        ? (obj.data as Record<string, unknown>)
        : obj;

  const projectsArr = Array.isArray(obj.projects)
    ? obj.projects
    : Array.isArray(payload.projects)
      ? payload.projects
      : null;

  if (projectsArr && projectsArr.length > 0) {
    const totalProjects = projectsArr.length;
    let completedProjects = 0;
    let totalSubsidy = 0;
    let totalFa2 = 0;
    let physSum = 0;
    let physCount = 0;

    const progMap = new Map<
      string,
      { projects: number; allocation: number; physSum: number; physCount: number }
    >();

    for (const item of projectsArr) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      const statusStr = String(p.status ?? p.projectStatus ?? '').toLowerCase();
      if (statusStr.includes('complet')) {
        completedProjects += 1;
      }

      const subsidy = toNumber(p.subsidy ?? p.allocation ?? p.nationalSubsidy ?? 0);
      const fa2 = toNumber(p.fa2 ?? p.financialAccomplishment ?? p.disbursed ?? 0);
      const phys = toNumber(p.physical ?? p.physicalAccomplishment ?? 0);

      totalSubsidy += subsidy;
      totalFa2 += fa2;
      if (phys > 0) {
        physSum += phys;
        physCount += 1;
      }

      const rawProg = String(p.program ?? p.fundingProgram ?? 'LGSF')
        .trim()
        .toUpperCase();
      const progKey = rawProg.includes('SBDP')
        ? 'SBDP'
        : rawProg.includes('FALGU')
          ? 'FALGU'
          : rawProg.includes('GEF')
            ? 'GEF'
            : rawProg.includes('SAFPB')
              ? 'SAFPB'
              : rawProg.includes('G3P')
                ? 'G3P'
                : rawProg || 'LGSF';

      const currentProg = progMap.get(progKey) || {
        projects: 0,
        allocation: 0,
        physSum: 0,
        physCount: 0,
      };
      currentProg.projects += 1;
      currentProg.allocation += subsidy;
      if (phys > 0) {
        currentProg.physSum += phys;
        currentProg.physCount += 1;
      }
      progMap.set(progKey, currentProg);
    }

    const hrefMap: Record<string, string> = {
      SBDP: '/funding-programs/sbdp',
      FALGU: '/funding-programs/falgu',
      GEF: '/funding-programs/gef',
      SAFPB: '/funding-programs/safpb',
      G3P: '/funding-programs/g3p',
      LGSF: '/funding-programs/lgsf',
    };

    const programs: LgsfProgramBreakdownItem[] = Array.from(progMap.entries()).map(
      ([name, info]) => ({
        name,
        projects: info.projects,
        allocation: info.allocation,
        accomplishmentPct:
          info.physCount > 0 ? Math.min(100, info.physSum / info.physCount) : 0,
        href: hrefMap[name] || '/funding-programs/lgsf',
      })
    );

    return {
      scopeLabel:
        typeof payload.scopeLabel === 'string' && payload.scopeLabel
          ? payload.scopeLabel
          : 'Caraga Region XIII • Live LGSF Data',
      totalProjects,
      completedProjects,
      completionRatePct:
        totalProjects > 0 ? (completedProjects / totalProjects) * 100 : 0,
      totalSubsidy,
      totalFa2,
      financialUtilizationPct:
        totalSubsidy > 0 ? Math.min(100, (totalFa2 / totalSubsidy) * 100) : 0,
      avgPhysicalPct:
        physCount > 0 ? Math.min(100, physSum / physCount) : 0,
      programs,
      isLiveData: true,
    };
  }

  const totalProjects = toNumber(
    payload.totalProjects ?? payload.total_projects ?? payload.projectCount
  );
  const completedProjects = toNumber(
    payload.completedProjects ?? payload.completed_projects ?? payload.completedCount
  );
  const totalSubsidy = toNumber(
    payload.totalSubsidy ?? payload.total_subsidy ?? payload.totalAllocation
  );
  const totalFa2 = toNumber(
    payload.totalFa2 ?? payload.total_fa2 ?? payload.financialAccomplishment
  );
  const avgPhysicalPct = toNumber(
    payload.avgPhysicalPct ?? payload.avgPhysical ?? payload.physicalAccomplishment
  );

  const hasAnyMetric =
    totalProjects > 0 || totalSubsidy > 0 || totalFa2 > 0 || avgPhysicalPct > 0;

  if (!hasAnyMetric) return null;

  const rawPrograms = Array.isArray(payload.programs)
    ? payload.programs
    : FALLBACK_LGSF_SNAPSHOT.programs;

  const normalizedPrograms: LgsfProgramBreakdownItem[] = rawPrograms
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => {
      const name = String(item.name ?? item.program ?? 'Program');
      const upper = name.toUpperCase();
      const defaultHref = upper.includes('SBDP')
        ? '/funding-programs/sbdp'
        : upper.includes('FALGU')
          ? '/funding-programs/falgu'
          : upper.includes('GEF')
            ? '/funding-programs/gef'
            : upper.includes('SAFPB')
              ? '/funding-programs/safpb'
              : upper.includes('G3P')
                ? '/funding-programs/g3p'
                : '/funding-programs/lgsf';

      return {
        name,
        projects: toNumber(item.projects ?? item.count ?? item.totalProjects),
        allocation: toNumber(item.allocation ?? item.subsidy ?? 0),
        accomplishmentPct: Math.min(
          100,
          Math.max(0, toNumber(item.accomplishmentPct ?? item.physical ?? 0))
        ),
        href: typeof item.href === 'string' && item.href ? item.href : defaultHref,
      };
    });

  return {
    scopeLabel:
      typeof payload.scopeLabel === 'string' && payload.scopeLabel
        ? payload.scopeLabel
        : 'Caraga Region XIII • LGSF Overview',
    totalProjects,
    completedProjects,
    completionRatePct:
      totalProjects > 0
        ? (completedProjects / totalProjects) * 100
        : toNumber(payload.completionRatePct),
    totalSubsidy,
    totalFa2,
    financialUtilizationPct:
      totalSubsidy > 0
        ? Math.min(100, (totalFa2 / totalSubsidy) * 100)
        : toNumber(payload.financialUtilizationPct),
    avgPhysicalPct: Math.min(100, Math.max(0, avgPhysicalPct)),
    programs: normalizedPrograms,
    isLiveData: true,
  };
}

export default function HomeLgsfDashboard() {
  const [snapshot, setSnapshot] = useState<LgsfSummarySnapshot>(
    FALLBACK_LGSF_SNAPSHOT
  );
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    async function loadLgsfOverview() {
      setLoading(true);
      const endpoints = ['/api/lgsf', '/api/programs/lgsf'];

      for (const url of endpoints) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const data = await res.json();
          const parsed = normalizeSnapshot(data);
          if (active && parsed) {
            setSnapshot(parsed);
            setLoading(false);
            return;
          }
        } catch {
          // Try next endpoint or fallback cleanly
        }
      }

      if (active) {
        setLoading(false);
      }
    }

    loadLgsfOverview();
    return () => {
      active = false;
    };
  }, []);

  const maxProgramAllocation = useMemo(() => {
    const maxVal = Math.max(
      ...snapshot.programs.map((p) => p.allocation || p.projects || 0),
      1
    );
    return maxVal;
  }, [snapshot.programs]);

  return (
    <section className="mt-8 rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-950">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span>Connected to LGSF Dashboard</span>
          </div>
          <h2 className="mt-2 text-lg sm:text-2xl font-black tracking-tight text-[#061534]">
            LGSF Regional Snapshot
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{snapshot.scopeLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/funding-programs/lgsf"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#061534] hover:bg-[#0d2558] text-white text-xs font-extrabold uppercase tracking-wider px-4 py-2.5 shadow-sm transition"
          >
            <span>Open Full LGSF Dashboard</span>
            <span>→</span>
          </Link>
        </div>
      </div>

      {/* Modern KPI Row */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Monitored Projects
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-black text-[#061534]">
              {loading ? '—' : snapshot.totalProjects.toLocaleString('en-PH')}
            </span>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-900">
              LGSF Hub
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Across Caraga Region XIII LGUs
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Completed Projects
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-black text-emerald-700">
              {loading ? '—' : snapshot.completedProjects.toLocaleString('en-PH')}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              {loading ? '0%' : `${snapshot.completionRatePct.toFixed(1)}%`}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-500"
              style={{ width: `${Math.min(100, snapshot.completionRatePct)}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            National Subsidy / Allocation
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-black text-[#061534]">
              {loading ? '—' : formatCompactCurrency(snapshot.totalSubsidy)}
            </span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
              FA2: {loading ? '—' : formatCompactCurrency(snapshot.totalFa2)}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Financial Utilization:{' '}
            <span className="font-bold text-slate-800">
              {loading ? '0%' : `${snapshot.financialUtilizationPct.toFixed(1)}%`}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Avg. Physical Accomplishment
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-3xl font-black text-amber-600">
              {loading ? '—' : `${snapshot.avgPhysicalPct.toFixed(1)}%`}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              {snapshot.isLiveData ? 'Synced' : 'Ready'}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-500"
              style={{ width: `${Math.min(100, snapshot.avgPhysicalPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Program Breakdown Strip */}
      <div className="mt-6 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            LGSF Sub-Programs Overview
          </h3>
          <Link
            href="/funding-programs/lgsf"
            className="text-xs font-bold text-blue-800 hover:underline"
          >
            View Detailed Breakdown →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {snapshot.programs.map((prog) => {
            const metricBasis = prog.allocation > 0 ? prog.allocation : prog.projects;
            const widthPct = Math.min(
              100,
              Math.max(8, (metricBasis / maxProgramAllocation) * 100)
            );

            return (
              <Link
                key={prog.name}
                href={prog.href}
                className="group rounded-xl border border-slate-200 bg-white p-3.5 hover:border-[#061534] hover:shadow-sm transition flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black tracking-wide text-[#061534] group-hover:text-blue-700 transition">
                    {prog.name}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    {prog.projects} proj
                  </span>
                </div>

                <div className="mt-2 text-sm font-extrabold text-slate-900">
                  {formatCompactCurrency(prog.allocation)}
                </div>

                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#061534] group-hover:bg-amber-500 transition-all duration-300"
                    style={{ width: `${prog.projects > 0 ? widthPct : 0}%` }}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
