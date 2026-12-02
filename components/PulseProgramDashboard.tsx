'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import {
  buildPulseDataset,
  filterRowsByPrograms,
  PulseDataset,
} from '@/lib/pulseSheet';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';

interface PulseProgramDashboardProps {
  badge: string;
  title: string;
  subtitle: string;
  sheetCsvUrl?: string;
  programFilter?: string[];
}

const STATUS_CARDS = [
  { key: 'ON-GOING', label: 'ON-GOING', bg: 'bg-sky-600', match: ['on-going', 'ongoing', 'on going'] },
  { key: 'COMPLETED', label: 'COMPLETED', bg: 'bg-emerald-600', match: ['completed', 'complete'] },
  { key: 'TERMINATED', label: 'TERMINATED', bg: 'bg-red-700', match: ['terminated'] },
  { key: 'CANCELLED', label: 'CANCELLED', bg: 'bg-rose-500', match: ['cancelled', 'canceled'] },
  {
    key: 'NOT-YET-STARTED',
    label: 'NOT-YET-STARTED',
    bg: 'bg-teal-500',
    match: ['not-yet-started', 'not yet started', 'nys', 'not started'],
  },
];

const CHART_COLORS = [
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#ef4444',
];

function parseNumber(val: string | undefined): number {
  if (!val) return 0;
  const cleaned = val.replace(/[₱,\s%]/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatPeso(amount: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 2,
  }).format(amount);
}

function normalizeStatusKey(rawStatus: string): string {
  const s = rawStatus.trim().toLowerCase();
  for (const card of STATUS_CARDS) {
    if (card.match.some((m) => s === m || s.includes(m))) {
      return card.key;
    }
  }
  return rawStatus.trim().toUpperCase() || 'UNSPECIFIED';
}

export default function PulseProgramDashboard({
  badge,
  title,
  subtitle,
  programFilter,
}: PulseProgramDashboardProps) {
  const [dataset, setDataset] = useState<PulseDataset | null>(null);
  const [search, setSearch] = useState('');
  const [selectedProgram, setSelectedProgram] = useState('ALL');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedProvince, setSelectedProvince] = useState('ALL');
  const [selectedMunicipality, setSelectedMunicipality] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch('/api/pulse', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          let msg = 'Napakyas pag-load sa PULSE Google Sheet.';
          try {
            const errJson = await res.json();
            if (errJson?.error) msg = errJson.error;
          } catch {
            // ignore
          }
          throw new Error(msg);
        }
        return res.text();
      })
      .then((csvText) => {
        if (!active) return;
        setDataset(buildPulseDataset(csvText));
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message || 'Adunay error sa pagkuha og data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const colIndex = useMemo(() => {
    const headers = dataset?.headers ?? [];
    const findCol = (candidates: string[]) => {
      const lowerHeaders = headers.map((h) => h.trim().toLowerCase());
      for (const c of candidates) {
        const idx = lowerHeaders.findIndex((h) => h === c.toLowerCase());
        if (idx >= 0) return idx;
      }
      for (const c of candidates) {
        const idx = lowerHeaders.findIndex((h) => h.includes(c.toLowerCase()));
        if (idx >= 0) return idx;
      }
      return -1;
    };

    return {
      program: findCol(['Program']),
      year: findCol(['Year']),
      province: findCol(['Province']),
      municipality: findCol(['City/Municipality', 'Municipality', 'City']),
      status: findCol(['Status']),
      subsidy: findCol(['National Subsidy', 'Contract Amount/Obligation', 'Revised Contract Amount']),
      finAccomplishment: findCol(['Financial Accomplishment', 'Financial Accomplishment 2']),
      physAccomplishment: findCol(['Actual Physical Accomplishment']),
    };
  }, [dataset]);

  const baseProgramRows = useMemo(() => {
    if (!dataset) return [];
    return filterRowsByPrograms(dataset, programFilter);
  }, [dataset, programFilter]);

  const programs = useMemo(() => {
    if (colIndex.program < 0) return [];
    const set = new Set(
      baseProgramRows.map((r) => (r[colIndex.program] ?? '').trim()).filter(Boolean)
    );
    return Array.from(set).sort();
  }, [baseProgramRows, colIndex.program]);

  const years = useMemo(() => {
    if (colIndex.year < 0) return [];
    const set = new Set(
      baseProgramRows.map((r) => (r[colIndex.year] ?? '').trim()).filter(Boolean)
    );
    return Array.from(set).sort().reverse();
  }, [baseProgramRows, colIndex.year]);

  const provinces = useMemo(() => {
    if (colIndex.province < 0) return [];
    const set = new Set(
      baseProgramRows.map((r) => (r[colIndex.province] ?? '').trim()).filter(Boolean)
    );
    return Array.from(set).sort();
  }, [baseProgramRows, colIndex.province]);

  const municipalities = useMemo(() => {
    if (colIndex.municipality < 0) return [];
    const source =
      selectedProvince === 'ALL' || colIndex.province < 0
        ? baseProgramRows
        : baseProgramRows.filter(
            (r) => (r[colIndex.province] ?? '').trim() === selectedProvince
          );
    const set = new Set(
      source.map((r) => (r[colIndex.municipality] ?? '').trim()).filter(Boolean)
    );
    return Array.from(set).sort();
  }, [baseProgramRows, colIndex.municipality, colIndex.province, selectedProvince]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      'ON-GOING': 0,
      COMPLETED: 0,
      TERMINATED: 0,
      CANCELLED: 0,
      'NOT-YET-STARTED': 0,
    };
    if (colIndex.status < 0) return counts;
    for (const row of baseProgramRows) {
      const key = normalizeStatusKey(row[colIndex.status] ?? '');
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [baseProgramRows, colIndex.status]);

  const filteredRows = useMemo(() => {
    return baseProgramRows.filter((row) => {
      if (
        colIndex.program >= 0 &&
        selectedProgram !== 'ALL' &&
        (row[colIndex.program] ?? '').trim() !== selectedProgram
      ) {
        return false;
      }
      if (
        colIndex.year >= 0 &&
        selectedYear !== 'ALL' &&
        (row[colIndex.year] ?? '').trim() !== selectedYear
      ) {
        return false;
      }
      if (colIndex.status >= 0 && selectedStatus !== 'ALL') {
        const key = normalizeStatusKey(row[colIndex.status] ?? '');
        if (key !== selectedStatus) return false;
      }
      if (
        colIndex.province >= 0 &&
        selectedProvince !== 'ALL' &&
        (row[colIndex.province] ?? '').trim() !== selectedProvince
      ) {
        return false;
      }
      if (
        colIndex.municipality >= 0 &&
        selectedMunicipality !== 'ALL' &&
        (row[colIndex.municipality] ?? '').trim() !== selectedMunicipality
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return row.some((cell) => (cell ?? '').toLowerCase().includes(q));
      }
      return true;
    });
  }, [
    baseProgramRows,
    colIndex,
    selectedProgram,
    selectedYear,
    selectedStatus,
    selectedProvince,
    selectedMunicipality,
    search,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    selectedProgram,
    selectedYear,
    selectedStatus,
    selectedProvince,
    selectedMunicipality,
    pageSize,
    programFilter,
  ]);

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(filteredRows.length / pageSize));
  }, [filteredRows.length, pageSize]);

  const safePage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - Math.floor(maxButtons / 2));
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    for (let p = start; p <= end; p++) {
      pages.push(p);
    }
    return pages;
  }, [safePage, totalPages]);

  const kpis = useMemo(() => {
    const totalProjects = filteredRows.length;
    let totalSubsidy = 0;
    let totalFinAccomp = 0;
    let completedCount = 0;
    let physSum = 0;
    let physCount = 0;

    for (const row of filteredRows) {
      if (colIndex.subsidy >= 0) totalSubsidy += parseNumber(row[colIndex.subsidy]);
      if (colIndex.finAccomplishment >= 0) {
        totalFinAccomp += parseNumber(row[colIndex.finAccomplishment]);
      }
      if (colIndex.status >= 0) {
        if (normalizeStatusKey(row[colIndex.status] ?? '') === 'COMPLETED') {
          completedCount += 1;
        }
      }
      if (colIndex.physAccomplishment >= 0) {
        const p = parseNumber(row[colIndex.physAccomplishment]);
        if (p > 0) {
          physSum += p;
          physCount += 1;
        }
      }
    }

    const completionRate =
      totalProjects > 0 ? ((completedCount / totalProjects) * 100).toFixed(2) : '0.00';
    const avgPhys = physCount > 0 ? (physSum / physCount).toFixed(1) : '0.0';

    return {
      totalProjects,
      completionRate,
      totalSubsidy,
      totalFinAccomp,
      avgPhys,
    };
  }, [filteredRows, colIndex]);

  const programChartData = useMemo(() => {
    if (colIndex.program < 0) return [];
    const map = new Map<
      string,
      { name: string; projects: number; subsidy: number; financial: number; physSum: number; physCnt: number }
    >();

    for (const row of filteredRows) {
      const prog = (row[colIndex.program] ?? '').trim() || 'Unspecified';
      const entry = map.get(prog) ?? {
        name: prog,
        projects: 0,
        subsidy: 0,
        financial: 0,
        physSum: 0,
        physCnt: 0,
      };
      entry.projects += 1;
      if (colIndex.subsidy >= 0) entry.subsidy += parseNumber(row[colIndex.subsidy]);
      if (colIndex.finAccomplishment >= 0) {
        entry.financial += parseNumber(row[colIndex.finAccomplishment]);
      }
      if (colIndex.physAccomplishment >= 0) {
        const p = parseNumber(row[colIndex.physAccomplishment]);
        if (p > 0) {
          entry.physSum += p;
          entry.physCnt += 1;
        }
      }
      map.set(prog, entry);
    }

    return Array.from(map.values())
      .map((item) => ({
        name: item.name,
        projects: item.projects,
        subsidyMillions: Number((item.subsidy / 1_000_000).toFixed(2)),
        financialMillions: Number((item.financial / 1_000_000).toFixed(2)),
        avgPhysical:
          item.physCnt > 0 ? Number((item.physSum / item.physCnt).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.projects - a.projects);
  }, [filteredRows, colIndex]);

  const statusChartData = useMemo(() => {
    const map = new Map<string, number>();
    if (colIndex.status < 0) return [];
    for (const row of filteredRows) {
      const st = (row[colIndex.status] ?? '').trim() || 'Unspecified';
      map.set(st, (map.get(st) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredRows, colIndex.status]);

  const clearAllFilters = () => {
    setSearch('');
    setSelectedProgram('ALL');
    setSelectedYear('ALL');
    setSelectedStatus('ALL');
    setSelectedProvince('ALL');
    setSelectedMunicipality('ALL');
    setCurrentPage(1);
  };

  const headers = dataset?.headers ?? [];
  const startRecord = filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endRecord = Math.min(filteredRows.length, safePage * pageSize);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.1 • DILG Caraga Region XIII
      </div>
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div>
          <Link href="/" className="text-xs font-semibold text-blue-800 hover:underline">
            ← Back to Home
          </Link>
        </div>

        {/* Header Banner */}
        <div className="bg-blue-950 text-white rounded-2xl p-6 border-b-4 border-amber-500 shadow-md flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-2">
              {badge}
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{title}</h1>
            <p className="text-sm text-slate-200 mt-1">{subtitle}</p>
          </div>
          <div className="text-xs text-slate-300 bg-blue-900/70 px-4 py-2.5 rounded-xl border border-blue-800">
            <p className="font-semibold text-amber-300">Data Source</p>
            <p>Data Studio for PULSE (PULSE)</p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-blue-950 text-white rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Interactive Dashboard Filters
            </span>
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded-lg transition cursor-pointer"
            >
              Clear Selection
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, title, LGU..."
              className="lg:col-span-2 bg-white text-slate-900 rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            />

            {!programFilter && (
              <select
                value={selectedProgram}
                onChange={(e) => setSelectedProgram(e.target.value)}
                className="bg-white text-slate-900 rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <option value="ALL">All Programs</option>
                {programs.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-white text-slate-900 rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="ALL">All Status</option>
              {STATUS_CARDS.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label}
                </option>
              ))}
            </select>

            <select
              value={selectedProvince}
              onChange={(e) => {
                setSelectedProvince(e.target.value);
                setSelectedMunicipality('ALL');
              }}
              className="bg-white text-slate-900 rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="ALL">All Provinces</option>
              {provinces.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>

            <select
              value={selectedMunicipality}
              onChange={(e) => setSelectedMunicipality(e.target.value)}
              className="bg-white text-slate-900 rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="ALL">All City/Municipality</option>
              {municipalities.map((muni) => (
                <option key={muni} value={muni}>
                  {muni}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-white text-slate-900 rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="ALL">All Years</option>
              {years.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Clickable Status Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
            {STATUS_CARDS.map((card) => {
              const isActive = selectedStatus === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() =>
                    setSelectedStatus((prev) => (prev === card.key ? 'ALL' : card.key))
                  }
                  className={`${card.bg} text-white rounded-xl p-3 text-center transition cursor-pointer shadow ${
                    isActive ? 'ring-4 ring-amber-300 scale-[1.01]' : 'opacity-95 hover:opacity-100'
                  }`}
                >
                  <div className="text-xl sm:text-2xl font-black">
                    {statusCounts[card.key] ?? 0}
                  </div>
                  <div className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider mt-0.5">
                    {card.label}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* KPI Cards Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-bold uppercase text-slate-500">Number of Projects</p>
            <p className="text-2xl sm:text-3xl font-black text-blue-950 mt-1">
              {kpis.totalProjects.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Filtered records ({baseProgramRows.length.toLocaleString()} total in program)
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-bold uppercase text-slate-500">Project Completion Rate</p>
            <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1">
              {kpis.completionRate}%
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Avg. Physical Accomplishment: {kpis.avgPhys}%
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-bold uppercase text-slate-500">Total Allocation / Subsidy</p>
            <p className="text-xl sm:text-2xl font-black text-blue-900 mt-1">
              {formatPeso(kpis.totalSubsidy)}
            </p>
            <p className="text-xs text-slate-500 mt-1">National Subsidy / Obligation</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-bold uppercase text-slate-500">Financial Accomplishment</p>
            <p className="text-xl sm:text-2xl font-black text-indigo-900 mt-1">
              {formatPeso(kpis.totalFinAccomp)}
            </p>
            <p className="text-xs text-slate-500 mt-1">Disbursed / Reported Accomplishment</p>
          </div>
        </div>

        {/* Loading / Error States */}
        {loading && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600 shadow-sm">
            Nag-fetch og data gikan sa PULSE sheet...
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Charts Grid */}
        {!loading && !error && filteredRows.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <h2 className="text-sm font-black uppercase tracking-wide text-blue-950 mb-3">
                Projects by Status
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {statusChartData.map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <h2 className="text-sm font-black uppercase tracking-wide text-blue-950 mb-3">
                Allocation vs. Financial Accomplishment (₱M)
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={programChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="subsidyMillions"
                      name="Allocation (₱M)"
                      fill="#1d4ed8"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="financialMillions"
                      name="Financial Accomp. (₱M)"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <h2 className="text-sm font-black uppercase tracking-wide text-blue-950 mb-3">
                Projects by Program
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={programChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="projects"
                      name="Projects"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Detailed Records Table with Pagination */}
        {!loading && !error && headers.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-black uppercase tracking-wide text-blue-950">
                  Project Records ({filteredRows.length.toLocaleString()})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing {startRecord.toLocaleString()}–{endRecord.toLocaleString()} of{' '}
                  {filteredRows.length.toLocaleString()} records (Page {safePage} of {totalPages})
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="pageSizeSelect" className="text-slate-600 font-semibold">
                  Rows per page:
                </label>
                <select
                  id="pageSizeSelect"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-900"
                >
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                    {headers.map((col, idx) => (
                      <th key={idx} className="py-3 px-3.5 font-bold whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={headers.length}
                        className="py-8 px-4 text-center text-slate-500"
                      >
                        Walay matching records sa current filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50">
                        {headers.map((_, cIdx) => (
                          <td key={cIdx} className="py-2.5 px-3.5 text-slate-700 whitespace-nowrap">
                            {row[cIdx] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {filteredRows.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
                <p className="text-xs text-slate-500">
                  Page <span className="font-bold text-slate-800">{safePage}</span> of{' '}
                  <span className="font-bold text-slate-800">{totalPages}</span>
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage(1)}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    First
                  </button>

                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    ← Prev
                  </button>

                  {pageNumbers.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setCurrentPage(num)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition cursor-pointer ${
                        num === safePage
                          ? 'bg-blue-950 text-white border-blue-950'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {num}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Next →
                  </button>

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Last
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
