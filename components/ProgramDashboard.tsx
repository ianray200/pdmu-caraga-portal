'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

interface ProgramDashboardProps {
  badge: string;
  title: string;
  subtitle: string;
  sheetCsvUrl?: string;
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

export default function ProgramDashboard({
  badge,
  title,
  subtitle,
  sheetCsvUrl,
}: ProgramDashboardProps) {
  const [rows, setRows] = useState<string[][]>([]);
  const [search, setSearch] = useState('');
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

  const headers = rows[0] ?? [];
  const dataRows = rows.slice(1);

  const filteredRows = useMemo(() => {
    if (!search.trim()) return dataRows;
    const q = search.toLowerCase();
    return dataRows.filter((row) =>
      row.some((cell) => cell.toLowerCase().includes(q))
    );
  }, [dataRows, search]);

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

        {/* Header Card */}
        <div className="bg-blue-950 text-white rounded-2xl p-6 sm:p-8 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-3">
            {badge}
          </span>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{title}</h1>
          <p className="text-sm text-slate-200 mt-1.5">{subtitle}</p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-500">Total Records</p>
            <p className="text-2xl font-black text-blue-950 mt-1">{dataRows.length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-500">Filtered Results</p>
            <p className="text-2xl font-black text-blue-950 mt-1">{filteredRows.length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-500">Data Source</p>
            <p className="text-sm font-bold text-emerald-700 mt-2">
              {sheetCsvUrl ? 'Google Sheets (Live CSV)' : 'Pending Sheet Link'}
            </p>
          </div>
        </div>

        {/* Search & Table */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <h2 className="text-base font-extrabold text-slate-900">Program Records</h2>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search LGU, project, status..."
              className="w-full sm:w-72 border border-slate-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>

          {!sheetCsvUrl && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
              Wala pa mabutangi og Google Sheet CSV URL para sa <strong>{title}</strong>. I-pass lang ang{' '}
              <code className="font-mono">sheetCsvUrl</code> prop sa page component.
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