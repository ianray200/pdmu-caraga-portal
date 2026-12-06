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

export default function PulseProgramDashboard({
  badge,
  title,
  subtitle,
  sheetCsvUrl,
  programFilter,
}: PulseProgramDashboardProps) {
  const [rows, setRows] = useState<string[][]>([]);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedCity, setSelectedCity] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sheetCsvUrl) {
      setRows([]);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    fetch(sheetCsvUrl, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('Napakyas pag-fetch sa Google Sheet data.');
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
  }, [sheetCsvUrl]);

  const headers = useMemo(() => rows[0] ?? [], [rows]);
  const dataRows = useMemo(() => rows.slice(1), [rows]);

  // Index map of key columns
  const colIndex = useMemo(() => {
    const map: Record<string, number> = {};
    headers.forEach((h, idx) => {
      map[h.trim()] = idx;
    });
    return map;
  }, [headers]);

  // Filter base data by programFilter if provided
  const programFilteredRows = useMemo(() => {
    if (!programFilter || programFilter.length === 0) return dataRows;
    const progIdx = colIndex['Program'];
    if (progIdx === undefined) return dataRows;
    const filterSet = new Set(programFilter.map((f) => f.toLowerCase()));
    return dataRows.filter((r) => filterSet.has((r[progIdx] ?? '').toLowerCase()));
  }, [dataRows, programFilter, colIndex]);

  // Extract filter dropdown options
  const provinceOptions = useMemo(() => {
    const idx = colIndex['Province'];
    if (idx === undefined) return [];
    const set = new Set<string>();
    programFilteredRows.forEach((r) => {
      if (r[idx]) set.add(r[idx]);
    });
    return Array.from(set).sort();
  }, [programFilteredRows, colIndex]);

  const cityOptions = useMemo(() => {
    const pIdx = colIndex['Province'];
    const cIdx = colIndex['City/Municipality'];
    if (cIdx === undefined) return [];
    const set = new Set<string>();
    programFilteredRows.forEach((r) => {
      if (selectedProvince === 'All' || (pIdx !== undefined && r[pIdx] === selectedProvince)) {
        if (r[cIdx]) set.add(r[cIdx]);
      }
    });
    return Array.from(set).sort();
  }, [programFilteredRows, selectedProvince, colIndex]);

  const yearOptions = useMemo(() => {
    const idx = colIndex['Year'];
    if (idx === undefined) return [];
    const set = new Set<string>();
    programFilteredRows.forEach((r) => {
      if (r[idx]) set.add(r[idx]);
    });
    return Array.from(set).sort();
  }, [programFilteredRows, colIndex]);

  const statusOptions = useMemo(() => {
    const idx = colIndex['Status'];
    if (idx === undefined) return [];
    const set = new Set<string>();
    programFilteredRows.forEach((r) => {
      if (r[idx]) set.add(r[idx]);
    });
    return Array.from(set).sort();
  }, [programFilteredRows, colIndex]);

  // Apply all user filters
  const filteredRows = useMemo(() => {
    const sIdx = colIndex['Status'];
    const pIdx = colIndex['Province'];
    const cIdx = colIndex['City/Municipality'];
    const yIdx = colIndex['Year'];
    const q = search.toLowerCase().trim();

    return programFilteredRows.filter((row) => {
      if (selectedStatus !== 'All' && sIdx !== undefined && row[sIdx] !== selectedStatus) return false;
      if (selectedProvince !== 'All' && pIdx !== undefined && row[pIdx] !== selectedProvince) return false;
      if (selectedCity !== 'All' && cIdx !== undefined && row[cIdx] !== selectedCity) return false;
      if (selectedYear !== 'All' && yIdx !== undefined && row[yIdx] !== selectedYear) return false;
      if (q && !row.some((cell) => cell.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [programFilteredRows, selectedStatus, selectedProvince, selectedCity, selectedYear, search, colIndex]);

  // Summary Metrics Calculations (Aligned to Official Data Source)
  const metrics = useMemo(() => {
    const totalProjects = filteredRows.length;
    const subIdx = colIndex['National Subsidy'];
    
    // Check Financial Accomplishment 2 first, fallback to Financial Accomplishment
    const fa2Idx = colIndex['Financial Accomplishment 2'] !== undefined 
      ? colIndex['Financial Accomplishment 2'] 
      : colIndex['Financial Accomplishment'];
      
    const physIdx = colIndex['Actual Physical Accomplishment'];
    const statusIdx = colIndex['Status'];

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
      if (subIdx !== undefined && row[subIdx]) {
        const val = parseFloat(row[subIdx].replace(/[^0-9.-]+/g, ''));
        if (!isNaN(val)) totalAllocation += val;
      }
      if (fa2Idx !== undefined && row[fa2Idx]) {
        const val = parseFloat(row[fa2Idx].replace(/[^0-9.-]+/g, ''));
        if (!isNaN(val)) totalFinancialAccomplishment += val;
      }
      if (physIdx !== undefined && row[physIdx]) {
        const val = parseFloat(row[physIdx].replace(/[^0-9.-]+/g, ''));
        if (!isNaN(val)) {
          physSum += val > 1 ? val / 100 : val; // Convert 100 to 1.0 if needed
          physCount++;
        }
      }
      if (statusIdx !== undefined && row[statusIdx]) {
        const st = row[statusIdx].toLowerCase();
        if (st.includes('completed')) completedCount++;
        else if (st.includes('on-going') || st.includes('ongoing')) ongoingCount++;
        else if (st.includes('terminated')) terminatedCount++;
        else if (st.includes('cancelled') || st.includes('canceled')) cancelledCount++;
        else if (st.includes('not-yet-started') || st.includes('preparation') || st.includes('ntp') || st.includes('noa')) notStartedCount++;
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
    setSelectedStatus('All');
    setSelectedProvince('All');
    setSelectedCity('All');
    setSelectedYear('All');
  };

  const formatCurrency = (val: number) => {
    return '₱' + val.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.1 • DILG Caraga Region XIII
      </div>
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-5 flex items-center justify-between">
          <Link href="/" className="text-xs font-semibold text-blue-800 hover:underline">
            ← Back to Home
          </Link>
          <span className="text-xs text-slate-500 font-medium">
            Official Data Basis: Financial Accomplishment 2
          </span>
        </div>

        {/* Header Card */}
        <div className="bg-blue-950 text-white rounded-2xl p-6 sm:p-8 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-3">
            {badge}
          </span>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{title}</h1>
          <p className="text-sm text-slate-200 mt-1.5">{subtitle}</p>
        </div>

        {/* Filter Controls Bar */}
        <div className="bg-blue-950 text-white rounded-2xl p-5 mb-6 shadow-md border border-blue-900">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Interactive Dashboard Filters
            </span>
            <button
              onClick={clearFilters}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition"
            >
              Clear Selection
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, title, LGU..."
              className="border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            />
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All Status</option>
              {statusOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
            <select
              value={selectedProvince}
              onChange={(e) => {
                setSelectedProvince(e.target.value);
                setSelectedCity('All');
              }}
              className="border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All Provinces</option>
              {provinceOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All City/Municipality</option>
              {cityOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="All">All Years</option>
              {yearOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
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
              <p className="text-[10px] font-bold uppercase tracking-wider">PREPARATION / NTP</p>
            </div>
          </div>
        </div>

        {/* Financial & Progress KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase text-slate-500">NUMBER OF PROJECTS</p>
            <p className="text-3xl font-black text-slate-900 mt-1">{metrics.totalProjects}</p>
            <p className="text-[11px] text-slate-400 mt-1">Filtered records ({programFilteredRows.length} total)</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase text-slate-500">PROJECT COMPLETION RATE</p>
            <p className="text-3xl font-black text-emerald-600 mt-1">{metrics.completionRate.toFixed(2)}%</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Avg. Physical Accomplishment: {metrics.avgPhysical.toFixed(2)}%
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase text-slate-500">TOTAL ALLOCATION / SUBSIDY</p>
            <p className="text-2xl font-black text-blue-950 mt-1">{formatCurrency(metrics.totalAllocation)}</p>
            <p className="text-[11px] text-slate-400 mt-1">National Subsidy / Obligation</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase text-slate-500">FINANCIAL ACCOMPLISHMENT</p>
            <p className="text-2xl font-black text-blue-900 mt-1">{formatCurrency(metrics.totalFinancialAccomplishment)}</p>
            <p className="text-[11px] text-slate-400 mt-1">Based on Financial Accomplishment 2</p>
          </div>
        </div>

        {/* Table View */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-extrabold text-slate-900">Project Records</h2>
            <span className="text-xs text-slate-500">
              Showing {filteredRows.length} of {programFilteredRows.length} entries
            </span>
          </div>

          {!sheetCsvUrl && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
              Wala pa mabutangi og Google Sheet CSV URL para sa <strong>{title}</strong>.
            </div>
          )}

          {loading && (
            <p className="text-sm text-slate-600 py-6 text-center">Nag-load og data gikan sa Google Sheets...</p>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
              {error}
            </div>
          )}

          {!loading && !error && headers.length > 0 && (
            <div className="overflow-x-auto max-h-[600px]">
              <table className="min-w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-100 z-10 border-b border-slate-200">
                  <tr className="text-slate-800">
                    {headers.map((col, idx) => (
                      <th key={idx} className="py-3 px-3 font-bold whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {headers.map((_, cIdx) => (
                        <td key={cIdx} className="py-2 px-3 text-slate-700 whitespace-nowrap">
                          {row[cIdx] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
