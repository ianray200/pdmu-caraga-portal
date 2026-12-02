'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import {
  buildPulseDataset,
  filterRowsByPrograms,
  PulseDataset,
} from '@/lib/pulseSheet';

interface PulseProgramDashboardProps {
  badge: string;
  title: string;
  subtitle: string;
  sheetCsvUrl?: string;
  programFilter?: string[];
}

export default function PulseProgramDashboard({
  badge,
  title,
  subtitle,
  programFilter,
}: PulseProgramDashboardProps) {
  const [dataset, setDataset] = useState<PulseDataset | null>(null);
  const [search, setSearch] = useState('');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedProvince, setSelectedProvince] = useState('ALL');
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
            // ignore parse error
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

  const programRows = useMemo(() => {
    if (!dataset) return [];
    return filterRowsByPrograms(dataset, programFilter);
  }, [dataset, programFilter]);

  const years = useMemo(() => {
    if (!dataset || dataset.yearColIndex < 0) return [];
    const set = new Set(
      programRows.map((r) => r[dataset.yearColIndex]).filter(Boolean)
    );
    return Array.from(set).sort().reverse();
  }, [dataset, programRows]);

  const provinces = useMemo(() => {
    if (!dataset || dataset.provinceColIndex < 0) return [];
    const set = new Set(
      programRows.map((r) => r[dataset.provinceColIndex]).filter(Boolean)
    );
    return Array.from(set).sort();
  }, [dataset, programRows]);

  const filteredRows = useMemo(() => {
    return programRows.filter((row) => {
      if (
        dataset &&
        dataset.yearColIndex >= 0 &&
        selectedYear !== 'ALL' &&
        (row[dataset.yearColIndex] ?? '') !== selectedYear
      ) {
        return false;
      }
      if (
        dataset &&
        dataset.provinceColIndex >= 0 &&
        selectedProvince !== 'ALL' &&
        (row[dataset.provinceColIndex] ?? '') !== selectedProvince
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return row.some((cell) => cell.toLowerCase().includes(q));
      }
      return true;
    });
  }, [programRows, dataset, selectedYear, selectedProvince, search]);

  const headers = dataset?.headers ?? [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.1 • DILG Caraga Region XIII
      </div>
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-5">
          <Link href="/" className="text-xs font-semibold text-blue-800 hover:underline">
            ← Back to Home
          </Link>
        </div>

        <div className="bg-blue-950 text-white rounded-2xl p-6 sm:p-8 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-3">
            {badge}
          </span>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{title}</h1>
          <p className="text-sm text-slate-200 mt-1.5">{subtitle}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-500">Program Projects</p>
            <p className="text-2xl font-black text-blue-950 mt-1">{programRows.length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-500">Showing Records</p>
            <p className="text-2xl font-black text-blue-950 mt-1">{filteredRows.length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-500">Data Source</p>
            <p className="text-sm font-bold text-blue-900 mt-2">Data Studio for PULSE (PULSE)</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, title, LGU, barangay..."
              className="md:col-span-2 border border-slate-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900"
            />

            <select
              value={selectedProvince}
              onChange={(e) => setSelectedProvince(e.target.value)}
              className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            >
              <option value="ALL">All Provinces</option>
              {provinces.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            >
              <option value="ALL">All Years</option>
              {years.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {loading && (
            <p className="text-sm text-slate-600 py-8 text-center">
              Nag-fetch og data gikan sa PULSE sheet...
            </p>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
              {error}
            </div>
          )}

          {!loading && !error && headers.length > 0 && (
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
                  {filteredRows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {headers.map((_, cIdx) => (
                        <td key={cIdx} className="py-2.5 px-3.5 text-slate-700 whitespace-nowrap">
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
