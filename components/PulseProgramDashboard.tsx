'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

interface PulseProgramDashboardProps {
  badge: string;
  title: string;
  subtitle: string;
  sheetCsvUrl?: string;
  programFilter?: string[];
}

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

function normalizeHeader(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseAmount(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]+/g, '');
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function getPageNumbers(currentPage: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const pages: (number | 'ellipsis')[] = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) {
    pages.push('ellipsis');
  }

  for (let p = windowStart; p <= windowEnd; p++) {
    pages.push(p);
  }

  if (windowEnd < totalPages - 1) {
    pages.push('ellipsis');
  }

  pages.push(totalPages);
  return pages;
}

export default function PulseProgramDashboard({
  badge,
  title,
  subtitle,
  sheetCsvUrl,
  programFilter,
}: PulseProgramDashboardProps) {
  const [rows, setRows] = useState<string[][]>([]);
  const [search, setSearch] = useState('');
  const [selectedProgram, setSelectedProgram] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedCity, setSelectedCity] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sheetCsvUrl && !title) {
      setRows([]);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const endpoint = '/api/pulse';

    fetch(endpoint, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          let detail = 'Napakyas pag-load sa PULSE data.';
          try {
            const errJson = await res.json();
            if (errJson?.error) detail = errJson.error;
          } catch {
            // ignore non-JSON body
          }
          throw new Error(detail);
        }
        return res.text();
      })
      .then((text) => {
        if (!active) return;
        const parsed = parseCsv(text).filter((r) => r.some((cell) => cell !== ''));
        setRows(parsed);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message || 'Adunay error sa pag-load sa data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sheetCsvUrl, title]);

  const headers = useMemo(() => rows[0] ?? [], [rows]);
  const dataRows = useMemo(() => rows.slice(1), [rows]);

  const colIndex = useMemo(() => {
    const map: Record<string, number> = {};
    headers.forEach((h, idx) => {
      const norm = normalizeHeader(h);
      if (map[norm] === undefined) {
        map[norm] = idx;
      }
    });
    return map;
  }, [headers]);

  const baseProgramRows = useMemo(() => {
    if (!programFilter || programFilter.length === 0) return dataRows;
    const progIdx = colIndex['program'];
    if (progIdx === undefined) return dataRows;
    const allowed = new Set(programFilter.map((p) => normalizeHeader(p)));
    return dataRows.filter((r) => allowed.has(normalizeHeader(r[progIdx] ?? '')));
  }, [dataRows, programFilter, colIndex]);

  const programOptions = useMemo(() => {
    const idx = colIndex['program'];
    if (idx === undefined) return [];
    const set = new Set<string>();
    baseProgramRows.forEach((r) => {
      if (r[idx]) set.add(r[idx].trim());
    });
    return Array.from(set).sort();
  }, [baseProgramRows, colIndex]);

  const provinceOptions = useMemo(() => {
    const idx = colIndex['province'];
    if (idx === undefined) return [];
    const set = new Set<string>();
    baseProgramRows.forEach((r) => {
      if (r[idx]) set.add(r[idx].trim());
    });
    return Array.from(set).sort();
  }, [baseProgramRows, colIndex]);

  const cityOptions = useMemo(() => {
    const pIdx = colIndex['province'];
    const cIdx = colIndex['city/municipality'];
    if (cIdx === undefined) return [];
    const set = new Set<string>();
    baseProgramRows.forEach((r) => {
      const provMatch =
        selectedProvince === 'All' ||
        (pIdx !== undefined && (r[pIdx] ?? '').trim() === selectedProvince);
      if (provMatch && r[cIdx]) {
        set.add(r[cIdx].trim());
      }
    });
    return Array.from(set).sort();
  }, [baseProgramRows, selectedProvince, colIndex]);

  const yearOptions = useMemo(() => {
    const idx = colIndex['year'];
    if (idx === undefined) return [];
    const set = new Set<string>();
    baseProgramRows.forEach((r) => {
      if (r[idx]) set.add(r[idx].trim());
    });
    return Array.from(set).sort();
  }, [baseProgramRows, colIndex]);

  const statusOptions = useMemo(() => {
    const idx = colIndex['status'];
    if (idx === undefined) return [];
    const set = new Set<string>();
    baseProgramRows.forEach((r) => {
      if (r[idx]) set.add(r[idx].trim());
    });
    return Array.from(set).sort();
  }, [baseProgramRows, colIndex]);

  const filteredRows = useMemo(() => {
    const prIdx = colIndex['program'];
    const sIdx = colIndex['status'];
    const pIdx = colIndex['province'];
    const cIdx = colIndex['city/municipality'];
    const yIdx = colIndex['year'];
    const q = search.toLowerCase().trim();

    return baseProgramRows.filter((row) => {
      if (selectedProgram !== 'All' && prIdx !== undefined && (row[prIdx] ?? '').trim() !== selectedProgram) {
        return false;
      }
      if (selectedStatus !== 'All' && sIdx !== undefined && (row[sIdx] ?? '').trim() !== selectedStatus) {
        return false;
      }
      if (selectedProvince !== 'All' && pIdx !== undefined && (row[pIdx] ?? '').trim() !== selectedProvince) {
        return false;
      }
      if (selectedCity !== 'All' && cIdx !== undefined && (row[cIdx] ?? '').trim() !== selectedCity) {
        return false;
      }
      if (selectedYear !== 'All' && yIdx !== undefined && (row[yIdx] ?? '').trim() !== selectedYear) {
        return false;
      }
      if (q && !row.some((cell) => cell.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [
    baseProgramRows,
    selectedProgram,
    selectedStatus,
    selectedProvince,
    selectedCity,
    selectedYear,
    search,
    colIndex,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedProgram, selectedStatus, selectedProvince, selectedCity, selectedYear, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIdx = (safePage - 1) * pageSize;
  const pageEndIdx = Math.min(pageStartIdx + pageSize, filteredRows.length);
  const paginatedRows = useMemo(
    () => filteredRows.slice(pageStartIdx, pageEndIdx),
    [filteredRows, pageStartIdx, pageEndIdx]
  );

  const pageItems = useMemo(() => getPageNumbers(safePage, totalPages), [safePage, totalPages]);

  const metrics = useMemo(() => {
    const totalProjects = filteredRows.length;
    const subIdx = colIndex['national subsidy'];
    const faIdx =
      colIndex['financial accomplishment 2'] !== undefined
        ? colIndex['financial accomplishment 2']
        : colIndex['financial accomplishment'];
    const physIdx = colIndex['actual physical accomplishment'];
    const statusIdx = colIndex['status'];

    let totalAllocation = 0;
    let totalFinancialAccomplishment = 0;
    let physSum = 0;
    let physCount = 0;
    let completedCount = 0;
    let ongoingCount = 0;
    let terminatedCount = 0;
    let cancelledCount = 0;
    let notStartedCount = 0;

    filteredRows.forEach((row) => {
      if (subIdx !== undefined) {
        totalAllocation += parseAmount(row[subIdx]);
      }
      if (faIdx !== undefined) {
        totalFinancialAccomplishment += parseAmount(row[faIdx]);
      }
      if (physIdx !== undefined && row[physIdx] !== undefined && row[physIdx].trim() !== '') {
        const val = parseAmount(row[physIdx]);
        if (!Number.isNaN(val)) {
          physSum += val > 1 ? val / 100 : val;
          physCount++;
        }
      }
      if (statusIdx !== undefined && row[statusIdx]) {
        const st = normalizeHeader(row[statusIdx]);
        if (st.includes('completed')) {
          completedCount++;
        } else if (st.includes('on-going') || st.includes('ongoing')) {
          ongoingCount++;
        } else if (st.includes('terminated')) {
          terminatedCount++;
        } else if (st.includes('cancelled') || st.includes('canceled')) {
          cancelledCount++;
        } else if (st.includes('not-yet-started') || st.includes('not yet started')) {
          notStartedCount++;
        }
      }
    });

    const avgPhysical = physCount > 0 ? (physSum / physCount) * 100 : 0;
    const completionRate = totalProjects > 0 ? (completedCount / totalProjects) * 100 : 0;

    return {
      totalProjects,
      totalAllocation,
      totalFinancialAccomplishment,
      avgPhysical,
      completionRate,
      completedCount,
      ongoingCount,
      terminatedCount,
      cancelledCount,
      notStartedCount,
    };
  }, [filteredRows, colIndex]);

  const clearFilters = () => {
    setSearch('');
    setSelectedProgram('All');
    setSelectedStatus('All');
    setSelectedProvince('All');
    setSelectedCity('All');
    setSelectedYear('All');
    setCurrentPage(1);
  };

  const formatCurrency = (val: number) =>
    '₱' +
    val.toLocaleString('en-PH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.1 • DILG Caraga Region XIII
      </div>
      <Navbar />

      <main className="flex-1 w-full max-w-full mx-auto px-4 sm:px-6 lg:px-10 py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="text-xs font-semibold text-blue-800 hover:underline">
            ← Back to Home
          </Link>
          <span className="text-xs text-slate-500 font-medium">
            Basis: National Subsidy &amp; Financial Accomplishment 2
          </span>
        </div>

        {/* Header Card */}
        <div className="w-full bg-blue-950 text-white rounded-2xl p-6 sm:p-8 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-3">
            {badge}
          </span>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{title}</h1>
          <p className="text-sm text-slate-200 mt-1.5">{subtitle}</p>
        </div>

        {/* Filter Controls Bar */}
        <div className="w-full bg-blue-950 text-white rounded-2xl p-5 mb-6 shadow-md border border-blue-900">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Interactive Dashboard Filters
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition"
            >
              Clear Selection
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, title, LGU..."
              className="w-full border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            />
            <select
              value={selectedProgram}
              onChange={(e) => setSelectedProgram(e.target.value)}
              className="w-full border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All Programs</option>
              {programOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All Status</option>
              {statusOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <select
              value={selectedProvince}
              onChange={(e) => {
                setSelectedProvince(e.target.value);
                setSelectedCity('All');
              }}
              className="w-full border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All Provinces</option>
              {provinceOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="w-full border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All City/Municipality</option>
              {cityOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All Years</option>
              {yearOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* Status Breakdown KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5">
            <div className="bg-sky-600 rounded-xl p-3 text-center text-white shadow">
              <p className="text-xl font-black">{metrics.ongoingCount}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider">ON-GOING</p>
            </div>
            <div className="bg-emerald-600 rounded-xl p-3 text-center text-white shadow">
              <p className="text-xl font-black">{metrics.completedCount}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider">COMPLETED</p>
            </div>
            <div className="bg-red-700 rounded-xl p-3 text-center text-white shadow">
              <p className="text-xl font-black">{metrics.terminatedCount}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider">TERMINATED</p>
            </div>
            <div className="bg-pink-600 rounded-xl p-3 text-center text-white shadow">
              <p className="text-xl font-black">{metrics.cancelledCount}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider">CANCELLED</p>
            </div>
            <div className="bg-teal-600 rounded-xl p-3 text-center text-white shadow col-span-2 sm:col-span-1">
              <p className="text-xl font-black">{metrics.notStartedCount}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider">NOT-YET-STARTED</p>
            </div>
          </div>
        </div>

        {/* Financial & Progress KPI Cards */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase text-slate-500">NUMBER OF PROJECTS</p>
            <p className="text-3xl font-black text-slate-900 mt-1">
              {metrics.totalProjects.toLocaleString('en-PH')}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Filtered records ({baseProgramRows.length.toLocaleString('en-PH')} total in program)
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase text-slate-500">PROJECT COMPLETION RATE</p>
            <p className="text-3xl font-black text-emerald-600 mt-1">
              {metrics.completionRate.toFixed(2)}%
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Avg. Physical Accomplishment: {metrics.avgPhysical.toFixed(1)}%
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase text-slate-500">TOTAL ALLOCATION / SUBSIDY</p>
            <p className="text-2xl font-black text-blue-950 mt-1">
              {formatCurrency(metrics.totalAllocation)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">National Subsidy / Obligation</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase text-slate-500">FINANCIAL ACCOMPLISHMENT</p>
            <p className="text-2xl font-black text-blue-900 mt-1">
              {formatCurrency(metrics.totalFinancialAccomplishment)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Disbursed / Reported Accomplishment (FA2)
            </p>
          </div>
        </div>

        {/* Full-Width Table View with Numbered Pagination */}
        <div className="w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Project Records</h2>
              <p className="text-xs text-slate-500">
                {filteredRows.length === 0
                  ? 'Showing 0 entries'
                  : `Showing ${pageStartIdx + 1}–${pageEndIdx} of ${filteredRows.length.toLocaleString('en-PH')} filtered entries (${baseProgramRows.length.toLocaleString('en-PH')} total)`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="pageSizeSelect" className="text-slate-600 font-medium">
                Rows per page:
              </label>
              <select
                id="pageSizeSelect"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>

          {loading && (
            <p className="text-sm text-slate-600 py-6 text-center">
              Nag-load og data gikan sa PULSE sheet...
            </p>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
              {error}
            </div>
          )}

          {!loading && !error && headers.length > 0 && (
            <>
              <div className="w-full overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full min-w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200">
                    <tr className="text-slate-800">
                      {headers.map((col, idx) => (
                        <th key={idx} className="py-2.5 px-3 font-bold whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedRows.length > 0 ? (
                      paginatedRows.map((row, rIdx) => (
                        <tr key={pageStartIdx + rIdx} className="hover:bg-slate-50">
                          {headers.map((_, cIdx) => (
                            <td key={cIdx} className="py-2 px-3 text-slate-700 whitespace-nowrap">
                              {row[cIdx] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={headers.length} className="py-6 px-3 text-center text-slate-500">
                          Walay project records nga ni-match sa imong filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Numbered Pagination Footer Controls */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-slate-600 font-medium">
                  Page <strong className="text-slate-900">{safePage}</strong> of{' '}
                  <strong className="text-slate-900">{totalPages}</strong>
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    ← Prev
                  </button>

                  {pageItems.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span key={`ellipsis-${idx}`} className="px-2 py-1 text-slate-400 select-none">
                        ...
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCurrentPage(item)}
                        aria-current={safePage === item ? 'page' : undefined}
                        className={`min-w-[32px] px-2.5 py-1.5 rounded-lg font-bold transition ${
                          safePage === item
                            ? 'bg-blue-950 text-white shadow-sm'
                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="px-3 py-1.5 rounded-lg bg-blue-950 font-semibold text-white hover:bg-blue-900 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    Next →
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
