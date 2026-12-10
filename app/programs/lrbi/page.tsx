'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

const LRBI_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSgi-qqDrdgHQWy7zhHMSaIupvX3M3JJW6f4lsy_c-Y73hQm8frROcBEtQyoJCDnw/pub?output=csv';

const PAGE_SIZE = 15;

const CARAGA_PROVINCES = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Surigao del Norte',
  'Surigao del Sur',
  'Dinagat Islands',
];

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (char === '\r' && nextChar === '\n') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (char === '\n' || char === '\r') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.length > 0));
}

function extractProvinceName(text: string): string {
  const cleaned = text.trim();
  if (!cleaned) return '';

  for (const prov of CARAGA_PROVINCES) {
    if (cleaned.toLowerCase().includes(prov.toLowerCase())) {
      return prov;
    }
  }

  const provinceMatch = cleaned.match(
    /(?:province of\s+)?([a-zA-Z\s]+?)(?:\s*\(|$)/i
  );
  if (provinceMatch && provinceMatch[1]) {
    const candidate = provinceMatch[1].trim();
    if (candidate.toLowerCase().includes('agusan del norte')) return 'Agusan del Norte';
    if (candidate.toLowerCase().includes('agusan del sur')) return 'Agusan del Sur';
    if (candidate.toLowerCase().includes('surigao del norte')) return 'Surigao del Norte';
    if (candidate.toLowerCase().includes('surigao del sur')) return 'Surigao del Sur';
    if (candidate.toLowerCase().includes('dinagat')) return 'Dinagat Islands';
  }

  return cleaned;
}

export default function Page() {
  const [rows, setRows] = useState<string[][]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState('All');
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState(1);

  const loadLrbiSheet = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setError(null);

    try {
      const separator = LRBI_CSV_URL.includes('?') ? '&' : '?';
      const cacheBust = `${separator}_t=${Date.now()}&r=${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch(`${LRBI_CSV_URL}${cacheBust}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const csvText = await res.text();
      const parsed = parseCsvRows(csvText);
      setRows(parsed);
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch {
      setRows([]);
      setError('Unable to load LRBI data from Google Sheet.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLrbiSheet(false);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadLrbiSheet(true);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadLrbiSheet]);

  const parsedTable = useMemo(() => {
    if (rows.length === 0) {
      return {
        headers: [] as string[],
        records: [] as { province: string; municipality: string; cells: string[] }[],
        provinceColIndex: -1,
        municipalityColIndex: -1,
      };
    }

    const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 0);

    // Detect if row 1 is a sub-header row (like "City/ Municipality" or "Total No. of Road Section")
    const firstRow = rows[0] || [];
    const secondRow = rows[1] || [];
    const secondRowLooksLikeSubheader =
      secondRow.length > 0 &&
      secondRow.some((cell) => {
        const c = cell.toLowerCase();
        return (
          c.includes('city/') ||
          c.includes('municipality') ||
          c.includes('total no.') ||
          c.includes('total road') ||
          c.includes('road classification')
        );
      });

    let headers: string[] = [];
    let dataStartIndex = 1;
    let headerBannerProvince = '';

    if (secondRowLooksLikeSubheader) {
      dataStartIndex = 2;
      headerBannerProvince = extractProvinceName(firstRow.join(' '));

      headers = Array.from({ length: maxCols }, (_, idx) => {
        const top = (firstRow[idx] || '').trim();
        const sub = (secondRow[idx] || '').trim();
        if (sub) return sub;
        if (top && !top.toLowerCase().includes('region xiii')) return top;
        return idx === 0 ? 'Province / Classification' : `Column ${idx + 1}`;
      });
    } else {
      const foundIdx = rows.findIndex(
        (r) => r.filter((cell) => cell.trim().length > 0).length >= 2
      );
      const hIdx = foundIdx >= 0 ? foundIdx : 0;
      dataStartIndex = hIdx + 1;
      const rawHeaders = rows[hIdx] || [];
      headers = Array.from({ length: maxCols }, (_, idx) => {
        const h = (rawHeaders[idx] || '').trim();
        return h || `Column ${idx + 1}`;
      });
    }

    const provinceColIndex = headers.findIndex((h) =>
      h.toLowerCase().includes('province')
    );

    const municipalityColIndex = headers.findIndex((h) => {
      const lower = h.toLowerCase();
      return (
        lower.includes('municipality') ||
        lower.includes('city/ municipality') ||
        lower.includes('city/municipality') ||
        lower.includes('city_municipality') ||
        lower.includes('lgu') ||
        lower === 'city'
      );
    });

    let currentGroupProvince = headerBannerProvince;

    const records = rows
      .slice(dataStartIndex)
      .map((rawRow) => {
        const cells = Array.from({ length: maxCols }, (_, idx) =>
          (rawRow[idx] || '').trim()
        );

        const joinedRow = cells.join(' ');
        const matchedBannerProv = extractProvinceName(joinedRow);

        const isGroupHeaderRow =
          matchedBannerProv &&
          CARAGA_PROVINCES.some(
            (p) => p.toLowerCase() === matchedBannerProv.toLowerCase()
          ) &&
          cells.filter((c) => c.length > 0).length <= 2 &&
          (!municipalityColIndex ||
            municipalityColIndex === -1 ||
            !(cells[municipalityColIndex] || '').trim());

        if (isGroupHeaderRow) {
          currentGroupProvince = matchedBannerProv;
          return null;
        }

        const rowProvince =
          provinceColIndex !== -1 && (cells[provinceColIndex] || '').trim()
            ? extractProvinceName(cells[provinceColIndex])
            : currentGroupProvince;

        const rowMunicipality =
          municipalityColIndex !== -1
            ? (cells[municipalityColIndex] || '').trim()
            : '';

        const hasAnyMeaningfulCell = cells.some(
          (c) => c.length > 0 && c.toLowerCase() !== 'n/a'
        );
        if (!hasAnyMeaningfulCell && !rowMunicipality) {
          return null;
        }

        return {
          province: rowProvince || 'Unassigned',
          municipality: rowMunicipality,
          cells,
        };
      })
      .filter(
        (item): item is { province: string; municipality: string; cells: string[] } =>
          item !== null
      );

    return {
      headers,
      records,
      provinceColIndex,
      municipalityColIndex,
    };
  }, [rows]);

  const { headers, records, municipalityColIndex } = parsedTable;

  const provinces = useMemo(() => {
    const unique = Array.from(
      new Set(records.map((r) => r.province).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    return ['All', ...unique];
  }, [records]);

  const municipalities = useMemo(() => {
    const scoped =
      selectedProvince === 'All'
        ? records
        : records.filter(
            (r) => r.province.toLowerCase() === selectedProvince.toLowerCase()
          );

    const unique = Array.from(
      new Set(scoped.map((r) => r.municipality).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    return ['All', ...unique];
  }, [records, selectedProvince]);

  const handleProvinceChange = (nextProvince: string) => {
    setSelectedProvince(nextProvince);
    setSelectedMunicipality('All');
    setCurrentPage(1);
    setSelectedRowIndex(0);
  };

  const handleMunicipalityChange = (nextMunicipality: string) => {
    setSelectedMunicipality(nextMunicipality);
    setCurrentPage(1);
    setSelectedRowIndex(0);
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      const matchesProvince =
        selectedProvince === 'All' ||
        rec.province.toLowerCase() === selectedProvince.toLowerCase();

      const matchesMunicipality =
        selectedMunicipality === 'All' ||
        rec.municipality.toLowerCase() === selectedMunicipality.toLowerCase();

      const matchesSearch =
        !q ||
        rec.province.toLowerCase().includes(q) ||
        rec.municipality.toLowerCase().includes(q) ||
        rec.cells.some((cell) => cell.toLowerCase().includes(q));

      return matchesProvince && matchesMunicipality && matchesSearch;
    });
  }, [records, searchQuery, selectedProvince, selectedMunicipality]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedRowIndex(0);
  }, [searchQuery, records.length]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedRecords = useMemo(
    () => filteredRecords.slice(startIndex, startIndex + PAGE_SIZE),
    [filteredRecords, startIndex]
  );

  const activeRecord =
    filteredRecords[selectedRowIndex] || paginatedRecords[0] || null;

  const hasMunicipality =
    municipalityColIndex !== -1 || municipalities.length > 1;

  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="LRBI"
      subtitle="Local Road and Bridge Inventory (LRBI) records, status, and LGU monitoring across Caraga Region."
    >
      <div className="mx-auto w-full max-w-[1600px] space-y-6">
        {/* Top Status & Sync Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${
                records.length > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              Source: {records.length > 0 ? 'Live Google Sheet' : 'No Data'}
            </span>
            <span className="text-xs text-slate-500">LRBI Monitoring Sheet</span>
            {lastSyncedAt && (
              <span className="text-xs text-slate-500">
                &bull; Synced at {lastSyncedAt}
              </span>
            )}
            {error && (
              <span className="text-xs font-medium text-rose-700">
                &bull; {error}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => loadLrbiSheet(false)}
            disabled={isLoading}
            className="cursor-pointer rounded-xl bg-[#061534] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0d2558] disabled:opacity-60"
          >
            {isLoading ? 'Syncing Sheet...' : 'Sync Sheet'}
          </button>
        </div>

        {/* Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total LRBI Records
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {records.length}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                All Entries
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Filtered Results
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {filteredRecords.length}
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                {selectedProvince !== 'All' || selectedMunicipality !== 'All'
                  ? 'Filtered View'
                  : 'Matching View'}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Active Area Scope
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <span className="truncate text-lg font-black text-emerald-800">
                {selectedMunicipality !== 'All'
                  ? selectedMunicipality
                  : selectedProvince !== 'All'
                  ? selectedProvince
                  : 'All Areas'}
              </span>
              <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                {headers.length} Cols
              </span>
            </div>
          </div>
        </section>

        {/* Search & Province / Municipality Filter Controls */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
            <div
              className={
                hasMunicipality ? 'md:col-span-5' : 'md:col-span-7'
              }
            >
              <label
                htmlFor="lrbi-search"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Search LRBI Records
              </label>
              <input
                id="lrbi-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search LGU, province, municipality, road/bridge name, or status..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="lrbi-province"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Province
              </label>
              <select
                id="lrbi-province"
                value={selectedProvince}
                onChange={(e) => handleProvinceChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {provinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov === 'All' ? 'All Provinces' : prov}
                  </option>
                ))}
              </select>
            </div>

            {hasMunicipality && (
              <div className="md:col-span-2">
                <label
                  htmlFor="lrbi-municipality"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
                >
                  Municipality / City
                </label>
                <select
                  id="lrbi-municipality"
                  value={selectedMunicipality}
                  onChange={(e) => handleMunicipalityChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                >
                  {municipalities.map((muni) => (
                    <option key={muni} value={muni}>
                      {muni === 'All' ? 'All Municipalities' : muni}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedProvince('All');
                  setSelectedMunicipality('All');
                  setCurrentPage(1);
                  setSelectedRowIndex(0);
                }}
                className="w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Reset Filters
              </button>
            </div>
          </div>
        </section>

        {/* Data Table + Row Inspector */}
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-black text-[#061534]">
                  LRBI Masterlist &amp; Monitoring Table
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {paginatedRecords.length} of {filteredRecords.length}{' '}
                  records &bull; Page {safePage} of {totalPages}
                </p>
              </div>
              <span className="rounded-full bg-[#061534]/10 px-3 py-1 text-[11px] font-bold text-[#061534]">
                {PAGE_SIZE} per page
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    {headers.map((header, idx) => (
                      <th key={`th-${idx}`} className="whitespace-nowrap px-4 py-3.5">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedRecords.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, headers.length)}
                        className="px-4 py-10 text-center text-sm text-slate-500"
                      >
                        {isLoading
                          ? 'Loading LRBI records from Google Sheet...'
                          : 'No LRBI records match the selected filters.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedRecords.map((rec, rowOffset) => {
                      const globalIdx = startIndex + rowOffset;
                      const isSelected = globalIdx === selectedRowIndex;
                      return (
                        <tr
                          key={`row-${globalIdx}`}
                          onClick={() => setSelectedRowIndex(globalIdx)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          {rec.cells.map((cell, cellIdx) => (
                            <td
                              key={`cell-${globalIdx}-${cellIdx}`}
                              className={`px-4 py-3 align-top text-xs ${
                                cellIdx === 0
                                  ? 'font-bold text-slate-900'
                                  : 'text-slate-700'
                              }`}
                            >
                              {cell || '—'}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredRecords.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
                <p className="text-xs font-medium text-slate-600">
                  Showing{' '}
                  <span className="font-bold text-slate-900">
                    {startIndex + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-bold text-slate-900">
                    {Math.min(startIndex + PAGE_SIZE, filteredRecords.length)}
                  </span>{' '}
                  of{' '}
                  <span className="font-bold text-slate-900">
                    {filteredRecords.length}
                  </span>{' '}
                  entries
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                    (pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`min-w-[34px] cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                          pageNum === safePage
                            ? 'bg-[#061534] text-white'
                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {pageNum}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    disabled={safePage >= totalPages}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Selected Row Details */}
          <div className="self-start rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Record Details
            </p>

            {activeRecord ? (
              <div className="mt-3 space-y-2.5">
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Province
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-slate-900">
                    {activeRecord.province || '—'}
                  </p>
                </div>

                {headers.map((header, idx) => (
                  <div
                    key={`detail-${idx}`}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {header}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-slate-900 break-words">
                      {activeRecord.cells[idx] || '—'}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Select a row from the table to inspect full details.
              </p>
            )}
          </div>
        </section>
      </div>
    </PortalPageShell>
  );
}
