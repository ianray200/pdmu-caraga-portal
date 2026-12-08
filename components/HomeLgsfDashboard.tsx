'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  ongoingProjects: number;
  completionRatePct: number;
  totalSubsidy: number;
  totalFa2: number;
  financialUtilizationPct: number;
  avgPhysicalPct: number;
  programs: LgsfProgramBreakdownItem[];
  isLive: boolean;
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

const INITIAL_SNAPSHOT: LgsfSummarySnapshot = {
  scopeLabel: 'Caraga Region XIII • PULSE LGSF Snapshot',
  totalProjects: 0,
  completedProjects: 0,
  ongoingProjects: 0,
  completionRatePct: 0,
  totalSubsidy: 0,
  totalFa2: 0,
  financialUtilizationPct: 0,
  avgPhysicalPct: 0,
  isLive: false,
  programs: SUB_PROGRAMS_CONFIG.map((sp) => ({
    name: sp.label,
    projects: 0,
    allocation: 0,
    accomplishmentPct: 0,
    href: sp.href,
  })),
};

function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      if (currentCell.length > 0 || currentRow.length > 0) {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      }
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows;
}

function parseNumber(raw?: string): number {
  if (!raw) return 0;
  const num = parseFloat(raw.replace(/[^0-9.-]+/g, ''));
  return Number.isFinite(num) ? num : 0;
}

function findColumn(headers: string[], candidates: string[]): number {
  const normalizedHeaders = headers.map((h) =>
    h.trim().toLowerCase().replace(/\s+/g, ' ')
  );
  for (const cand of candidates) {
    const normCand = cand.trim().toLowerCase().replace(/\s+/g, ' ');
    const exactIdx = normalizedHeaders.indexOf(normCand);
    if (exactIdx !== -1) return exactIdx;
  }
  for (const cand of candidates) {
    const normCand = cand.trim().toLowerCase().replace(/\s+/g, ' ');
    const partialIdx = normalizedHeaders.findIndex((h) => h.includes(normCand));
    if (partialIdx !== -1) return partialIdx;
  }
  return -1;
}

function buildSnapshotFromRows(parsed: string[][]): LgsfSummarySnapshot {
  if (parsed.length <= 1) {
    return INITIAL_SNAPSHOT;
  }

  const headers = parsed[0];
  const dataRows = parsed.slice(1);

  const progIdx = findColumn(headers, ['Program', 'Funding Program']);
  const statusIdx = findColumn(headers, ['Status', 'Project Status']);
  const subsidyIdx = findColumn(headers, [
    'National Subsidy',
    'Subsidy',
    'Allocation',
  ]);
  const fa2Idx =
    findColumn(headers, ['Financial Accomplishment 2']) !== -1
      ? findColumn(headers, ['Financial Accomplishment 2'])
      : findColumn(headers, ['Financial Accomplishment']);
  const physIdx = findColumn(headers, [
    'Actual Physical Accomplishment',
    'Physical Accomplishment',
  ]);

  const totalProjects = dataRows.length;
  let completedProjects = 0;
  let ongoingProjects = 0;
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
    if (subsidyIdx !== -1 && row[subsidyIdx]) {
      totalSubsidy += parseNumber(row[subsidyIdx]);
    }
    if (fa2Idx !== -1 && row[fa2Idx]) {
      totalFa2 += parseNumber(row[fa2Idx]);
    }

    let physPct = 0;
    if (physIdx !== -1 && row[physIdx]) {
      const rawVal = parseNumber(row[physIdx]);
      if (rawVal > 0) {
        const ratio = rawVal > 1 ? rawVal / 100 : rawVal;
        physSum += ratio;
        physCount += 1;
        physPct = Math.min(100, ratio * 100);
      }
    }

    if (statusIdx !== -1 && row[statusIdx]) {
      const st = row[statusIdx].toLowerCase();
      if (st.includes('completed')) completedProjects += 1;
      else if (st.includes('on-going') || st.includes('ongoing'))
        ongoingProjects += 1;
    }

    const progRaw =
      progIdx !== -1 ? (row[progIdx] || '').toUpperCase() : '';
    const matchedSub = SUB_PROGRAMS_CONFIG.find((sp) => sp.match(progRaw));
    if (matchedSub) {
      const st = statsByKey.get(matchedSub.key)!;
      st.projects += 1;
      st.allocation += subsidyIdx !== -1 ? parseNumber(row[subsidyIdx]) : 0;
      if (physPct > 0) {
        st.physSum += physPct;
        st.physCount += 1;
      }
    }
  }

  const avgPhysicalPct = physCount > 0 ? (physSum / physCount) * 100 : 0;
  const completionRatePct =
    totalProjects > 0 ? (completedProjects / totalProjects) * 100 : 0;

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
    ongoingProjects,
    completionRatePct,
    totalSubsidy,
    totalFa2,
    financialUtilizationPct:
      totalSubsidy > 0 ? Math.min(100, (totalFa2 / totalSubsidy) * 100) : 0,
    avgPhysicalPct,
    programs,
    isLive: totalProjects > 0,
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
  const [snapshot, setSnapshot] = useState<LgsfSummarySnapshot>(INITIAL_SNAPSHOT);
  const [loading, setLoading] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>(
    'Caraga Region XIII • PULSE LGSF Snapshot'
  );

  const loadFromLgsfSheet = useCallback(() => {
    setLoading(true);
    const endpoints = ['/api/pulse', '/api/lgsf-pulse', PULSE_CSV_URL];

    (async () => {
      for (const url of endpoints) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const text = await res.text();
          const trimmed = text.trim();
          if (
            trimmed.length > 0 &&
            !trimmed.startsWith('<!DOCTYPE') &&
            !trimmed.startsWith('<html') &&
            trimmed.includes(',')
          ) {
            const parsed = parseCsv(text).filter((r) =>
              r.some((cell) => cell !== '')
            );
            const nextSnap = buildSnapshotFromRows(parsed);
            if (nextSnap.isLive) {
              setSnapshot(nextSnap);
              setStatusNote('Caraga Region XIII • Live PULSE LGSF Data');
              setLoading(false);
              return;
            }
          }
        } catch {
          // Try next endpoint
        }
      }

      setSnapshot(INITIAL_SNAPSHOT);
      setStatusNote(
        'Caraga Region XIII • Published CSV 404 (Check Google Sheet Publish to Web)'
      );
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    loadFromLgsfSheet();
  }, [loadFromLgsfSheet]);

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
          <p className="text-xs text-slate-500 mt-0.5">{statusNote}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadFromLgsfSheet}
            disabled={loading}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold px-3.5 py-2.5 transition disabled:opacity-60"
          >
            <span>{loading ? 'Syncing...' : 'Sync Sheet'}</span>
          </button>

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
              On-Going: {loading ? '—' : snapshot.ongoingProjects}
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
              {loading ? 'Syncing' : snapshot.isLive ? 'Live Sheet' : 'Standby'}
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
