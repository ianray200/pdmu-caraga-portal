'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

const PULSE_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ8qk4T4Bt77oLrAjGYk6dLuWlG_Ychn0DZYbzpISNW_1itj8OTB1-09OxxqTryDgalIE4Qq27SQoCm/pub?gid=0&single=true&output=csv';

interface LgsfProgramBreakdownItem {
  name: string;
  projects: number;
  allocation: number;
  accomplishmentPct: number;
  href: string;
}

interface LgsfSummarySnapshot {
  scopeLabel: string;
  totalProjects: number;
  completedProjects: number;
  completionRatePct: number;
  totalSubsidy: number;
  totalFa2: number;
  financialUtilizationPct: number;
  avgPhysicalPct: number;
  programs: LgsfProgramBreakdownItem[];
}

const SUB_PROGRAMS_CONFIG: Array<{
  key: string;
  label: string;
  href: string;
  match: (val: string) => boolean;
}> = [
  {
    key: 'SBDP',
    label: 'SBDP',
    href: '/funding-programs/sbdp',
    match: (v) => v.includes('SBDP'),
  },
  {
    key: 'FALGU',
    label: 'FALGU',
    href: '/funding-programs/falgu',
    match: (v) => v.includes('FALGU'),
  },
  {
    key: 'GEF',
    label: 'GEF',
    href: '/funding-programs/gef',
    match: (v) => v.includes('GEF'),
  },
  {
    key: 'SAFPB',
    label: 'SAFPB',
    href: '/funding-programs/safpb',
    match: (v) => v.includes('SAFPB'),
  },
  {
    key: 'G3P',
    label: 'G3P',
    href: '/funding-programs/g3p',
    match: (v) => v.includes('G3P') || v.includes('GREEN GREEN GREEN'),
  },
];

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      if (cell.length > 0 || row.length > 0) {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = '';
      }
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows;
}

function parseAmount(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]+/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parsePercent(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]+/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return 0;
  // Handle decimal ratio like 0.85 -> 85% if <= 1 and string has % or decimal
  if (num > 0 && num <= 1 && !raw.includes('%')) {
    return num * 100;
  }
  return num;
}

function findHeaderIndex(
  headers: string[],
  candidates: string[],
  fallback = -1
): number {
  const normalized = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ' '));
  for (const cand of candidates) {
    const cNorm = cand.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const exactIdx = normalized.findIndex((h) => h.trim() === cNorm);
    if (exactIdx !== -1) return exactIdx;
  }
  for (const cand of candidates) {
    const cNorm = cand.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const partialIdx = normalized.findIndex((h) => h.includes(cNorm));
    if (partialIdx !== -1) return partialIdx;
  }
  return fallback;
}

function buildSnapshotFromCsv(csvText: string): LgsfSummarySnapshot {
  const parsed = parseCsvRows(csvText).filter((r) => r.some((c) => c !== ''));
  const emptyPrograms: LgsfProgramBreakdownItem[] = SUB_PROGRAMS_CONFIG.map((sp) => ({
    name: sp.label,
    projects: 0,
    allocation: 0,
    accomplishmentPct: 0,
    href: sp.href,
  }));

  if (parsed.length <= 1) {
    return {
      scopeLabel: 'Caraga Region XIII • PULSE LGSF Sheet',
      totalProjects: 0,
      completedProjects: 0,
      completionRatePct: 0,
      totalSubsidy: 0,
      totalFa2: 0,
      financialUtilizationPct: 0,
      avgPhysicalPct: 0,
      programs: emptyPrograms,
    };
  }

  const headers = parsed[0];
  const dataRows = parsed.slice(1);

  const progIdx = findHeaderIndex(headers, [
    'program',
    'funding program',
    'sub program',
    'fund source',
  ]);
  const statusIdx = findHeaderIndex(headers, [
    'status',
    'project status',
    'implementation status',
  ]);
  const subsidyIdx = findHeaderIndex(headers, [
    'national subsidy',
    'subsidy',
    'allocation',
    'project cost',
    'budget',
    'amount',
  ]);
  const fa2Idx = findHeaderIndex(headers, [
    'fa2',
    'financial accomplishment',
    'disbursed',
    'obligation',
  ]);
  const physIdx = findHeaderIndex(headers, [
    'physical accomplishment',
    'physical',
    'accomplishment',
    'progress',
  ]);

  let totalProjects = 0;
  let completedProjects = 0;
  let totalSubsidy = 0;
  let totalFa2 = 0;
  let physSum = 0;
  let physCount = 0;

  const statsByKey = new Map<
    string,
    { projects: number; allocation: number; physSum: number; physCount: number }
  >();
  for (const sp of SUB_PROGRAMS_CONFIG) {
    statsByKey.set(sp.key, {
      projects: 0,
      allocation: 0,
      physSum: 0,
      physCount: 0,
    });
  }

  for (const row of dataRows) {
    const hasAnyValue = row.some((c) => c.trim().length > 0);
    if (!hasAnyValue) continue;

    totalProjects += 1;

    const progRaw = progIdx >= 0 ? (row[progIdx] || '').toUpperCase() : '';
    const statusRaw = statusIdx >= 0 ? (row[statusIdx] || '').toLowerCase() : '';
    const subsidyVal = subsidyIdx >= 0 ? parseAmount(row[subsidyIdx]) : 0;
    const fa2Val = fa2Idx >= 0 ? parseAmount(row[fa2Idx]) : 0;
    const physVal = physIdx >= 0 ? parsePercent(row[physIdx]) : 0;

    if (statusRaw.includes('complet')) {
      completedProjects += 1;
    }

    totalSubsidy += subsidyVal;
    totalFa2 += fa2Val;

    if (physVal > 0) {
      physSum += physVal;
      physCount += 1;
    }

    const matchedSub = SUB_PROGRAMS_CONFIG.find((sp) => sp.match(progRaw));
    if (matchedSub) {
      const st = statsByKey.get(matchedSub.key)!;
      st.projects += 1;
      st.allocation += subsidyVal;
      if (physVal > 0) {
        st.physSum += physVal;
        st.physCount += 1;
      }
    }
  }

  const programs: LgsfProgramBreakdownItem[] = SUB_PROGRAMS_CONFIG.map((sp) => {
    const st = statsByKey.get(sp.key)!;
    return {
      name: sp.label,
      projects: st.projects,
      allocation: st.allocation,
      accomplishmentPct:
        st.physCount > 0 ? Math.min(100, st.physSum / st.physCount) : 0,
      href: sp.href,
    };
  });

  return {
    scopeLabel: 'Caraga Region XIII • Live PULSE LGSF Data',
    totalProjects,
    completedProjects,
    completionRatePct:
      totalProjects > 0 ? (completedProjects / totalProjects) * 100 : 0,
    totalSubsidy,
    totalFa2,
    financialUtilizationPct:
      totalSubsidy > 0 ? Math.min(100, (totalFa2 / totalSubsidy) * 100) : 0,
    avgPhysicalPct: physCount > 0 ? Math.min(100, physSum / physCount) : 0,
    programs,
  };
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

export default function HomeLgsfDashboard() {
  const [snapshot, setSnapshot] = useState<LgsfSummarySnapshot>({
    scopeLabel: 'Caraga Region XIII • PULSE LGSF Sheet',
    totalProjects: 0,
    completedProjects: 0,
    completionRatePct: 0,
    totalSubsidy: 0,
    totalFa2: 0,
    financialUtilizationPct: 0,
    avgPhysicalPct: 0,
    programs: SUB_PROGRAMS_CONFIG.map((sp) => ({
      name: sp.label,
      projects: 0,
      allocation: 0,
      accomplishmentPct: 0,
      href: sp.href,
    })),
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadFromLgsfSheet() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(PULSE_CSV_URL, { cache: 'no-store' });
        if (!res.ok) {
          throw new Error('Dili ma-fetch ang LGSF PULSE sheet.');
        }
        const csvText = await res.text();
        if (!active) return;
        const computed = buildSnapshotFromCsv(csvText);
        setSnapshot(computed);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Error sa pag-load sa LGSF data.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    loadFromLgsfSheet();
    return () => {
      active = false;
    };
  }, []);

  const maxProgramBasis = useMemo(() => {
    const vals = snapshot.programs.map((p) => p.allocation || p.projects || 0);
    return Math.max(...vals, 1);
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
          <p className="text-xs text-slate-500 mt-0.5">
            {errorMsg ? errorMsg : snapshot.scopeLabel}
          </p>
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
              {loading ? '...' : snapshot.totalProjects.toLocaleString('en-PH')}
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
              {loading ? '...' : snapshot.completedProjects.toLocaleString('en-PH')}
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
              {loading ? '...' : formatCompactCurrency(snapshot.totalSubsidy)}
            </span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
              FA2: {loading ? '...' : formatCompactCurrency(snapshot.totalFa2)}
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
              {loading ? '...' : `${snapshot.avgPhysicalPct.toFixed(1)}%`}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              {loading ? 'Syncing' : 'Live Sheet'}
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
            const basis = prog.allocation > 0 ? prog.allocation : prog.projects;
            const widthPct = Math.min(
              100,
              Math.max(8, (basis / maxProgramBasis) * 100)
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
