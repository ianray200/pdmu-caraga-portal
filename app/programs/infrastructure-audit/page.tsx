'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

const AUDIT_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSzbruwwYkkUFJ8SYzgehDZ38wqQ9-x8oXFymrbBWQCMcAUuOznV6P8fuUOt5rFAQ/pub?gid=1303941226&single=true&output=csv';

interface LguChecklistRecord {
  id: string;
  province: string;
  lgu: string;
  checkedCount: number;
  totalChecks: number;
  lackingCount: number;
  ratingPercent: number;
  hasSubmission: boolean;
  docStatuses: Array<{
    label: string;
    checked: boolean;
  }>;
}

const KNOWN_PROVINCES = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Surigao del Norte',
  'Surigao del Sur',
  'Dinagat Islands',
];

const DEFAULT_DOC_LABELS = [
  'Inventory of LGUs Infrastructure for Infra Audit',
  'Executive Order (End of FY 2025 3rd Qtr)',
  'Work Plan',
  'Form 1',
  'Form 2A',
  'Form 2B',
];

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function cleanHeaderLabel(raw: string, fallbackIndex: number): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed && !/^\d+$/.test(collapsed)) {
    return collapsed;
  }
  return DEFAULT_DOC_LABELS[fallbackIndex] || `Document ${fallbackIndex + 1}`;
}

function toProperProvinceName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  const matched = KNOWN_PROVINCES.find(
    (p) => normalizeKey(p) === normalizeKey(cleaned)
  );
  return matched || cleaned;
}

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

function isCheckedCell(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return (
    v === 'true' ||
    v === 'yes' ||
    v === 'y' ||
    v === '1' ||
    v === '✓' ||
    v === '✔' ||
    v === '☑' ||
    v === 'checked' ||
    v === 'submitted' ||
    v === 'complied'
  );
}

function parsePercentValue(raw: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.includes('%')) return null;
  const num = parseFloat(trimmed.replace('%', '').trim());
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Number(num.toFixed(2))));
}

function mapCsvToLguRecords(csvText: string): LguChecklistRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  let docHeaderRowIndex = -1;
  let docStartCol = -1;
  let docEndCol = -1;
  let ratingColIndex = -1;

  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const row = rows[i];
    const norm = row.map((c) => normalizeKey(c));

    const invIdx = norm.findIndex((c) => c.includes('inventory'));
    const eoIdx = norm.findIndex((c) => c.includes('executive order'));
    const wpIdx = norm.findIndex((c) => c.includes('work plan'));
    const f1Idx = norm.findIndex((c) => c.includes('form 1'));

    const candidateStart = [invIdx, eoIdx, wpIdx, f1Idx].filter(
      (idx) => idx !== -1
    );

    if (candidateStart.length > 0) {
      docHeaderRowIndex = i;
      docStartCol = Math.min(...candidateStart);

      const ratingIdx = norm.findIndex(
        (c, idx) =>
          idx > docStartCol &&
          (c.includes('rating') || c.includes('percent') || c === '%')
      );
      if (ratingIdx !== -1) {
        ratingColIndex = ratingIdx;
        docEndCol = Math.min(ratingIdx, docStartCol + 6);
      } else {
        docEndCol = Math.min(row.length, docStartCol + 6);
      }
      break;
    }
  }

  let lguColIndex = -1;
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const norm = rows[i].map((c) => normalizeKey(c));
    const foundLgu = norm.findIndex(
      (c) =>
        c.includes('province city') ||
        c.includes('municipality') ||
        c.includes('lgu') ||
        c === 'province' ||
        c === 'city'
    );
    if (foundLgu !== -1) {
      lguColIndex = foundLgu;
      if (ratingColIndex === -1) {
        const foundRating = norm.findIndex(
          (c) => c.includes('rating') || c.includes('percent') || c === '%'
        );
        if (foundRating !== -1) ratingColIndex = foundRating;
      }
      if (docHeaderRowIndex === -1) {
        docHeaderRowIndex = i;
        docStartCol = foundLgu + 1;
        docEndCol =
          ratingColIndex > docStartCol
            ? Math.min(ratingColIndex, docStartCol + 6)
            : Math.min(rows[i].length, docStartCol + 6);
      }
      break;
    }
  }

  if (docHeaderRowIndex === -1) {
    docHeaderRowIndex = 0;
    lguColIndex = 0;
    docStartCol = 1;
    docEndCol = Math.min(rows[0].length, 7);
  }

  if (lguColIndex === -1) {
    lguColIndex = Math.max(0, docStartCol - 1);
  }

  const headerRow = rows[docHeaderRowIndex] || [];
  const docLabels: string[] = [];
  for (let col = docStartCol; col < docEndCol; col++) {
    const idx = col - docStartCol;
    docLabels.push(cleanHeaderLabel(headerRow[col] || '', idx));
  }

  let currentProvince = 'Caraga Region';
  const results: LguChecklistRecord[] = [];

  for (let r = docHeaderRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    const nameCell = (row[lguColIndex] || '').replace(/\s+/g, ' ').trim();
    if (!nameCell) continue;

    const otherCellsText = row
      .filter((_, idx) => idx !== lguColIndex)
      .join('')
      .trim();

    const isProvinceHeader =
      KNOWN_PROVINCES.some(
        (p) => normalizeKey(p) === normalizeKey(nameCell)
      ) ||
      (nameCell === nameCell.toUpperCase() &&
        !nameCell.toLowerCase().includes('plgu') &&
        !nameCell.toLowerCase().includes('city') &&
        otherCellsText.length === 0);

    if (isProvinceHeader) {
      currentProvince = toProperProvinceName(nameCell);
      continue;
    }

    const docStatuses: Array<{ label: string; checked: boolean }> = [];
    let checkedCount = 0;

    for (let col = docStartCol; col < docEndCol; col++) {
      const idx = col - docStartCol;
      const cellVal = row[col] || '';
      const checked = isCheckedCell(cellVal);
      if (checked) checkedCount++;
      docStatuses.push({
        label: docLabels[idx] || DEFAULT_DOC_LABELS[idx] || `Item ${idx + 1}`,
        checked,
      });
    }

    const totalChecks = Math.max(docStatuses.length, 1);
    const lackingCount = Math.max(0, totalChecks - checkedCount);

    let parsedRating: number | null =
      ratingColIndex >= 0 ? parsePercentValue(row[ratingColIndex] || '') : null;

    if (parsedRating === null) {
      for (let col = docEndCol; col < row.length; col++) {
        const pct = parsePercentValue(row[col] || '');
        if (pct !== null) {
          parsedRating = pct;
          break;
        }
      }
    }

    const computedPercent =
      parsedRating !== null
        ? parsedRating
        : Number(((checkedCount / totalChecks) * 100).toFixed(2));

    const hasSubmission = checkedCount > 0 || computedPercent > 0;

    results.push({
      id: `${normalizeKey(currentProvince)}-${normalizeKey(nameCell)}-${r}`,
      province: currentProvince,
      lgu: nameCell,
      checkedCount,
      totalChecks,
      lackingCount,
      ratingPercent: computedPercent,
      hasSubmission,
      docStatuses,
    });
  }

  return results;
}

export default function Page() {
  const [records, setRecords] = useState<LguChecklistRecord[]>([]);
  const [isLoadingSheet, setIsLoadingSheet] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [dataSourceLabel, setDataSourceLabel] = useState<
    'Live Google Sheet' | 'No Data'
  >('No Data');
  const [sheetNotice, setSheetNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState('All');
  const [submissionFilter, setSubmissionFilter] = useState<
    'All' | 'Submitted' | 'With Lacking' | 'No Submission'
  >('All');
  const [selectedRecord, setSelectedRecord] =
    useState<LguChecklistRecord | null>(null);

  const loadAuditSheet = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingSheet(true);
    }
    setSheetNotice(null);
    try {
      const cacheBust = `&_t=${Date.now()}&r=${Math.random().toString(36).slice(2, 8)}`;
      const response = await fetch(`${AUDIT_CSV_URL}${cacheBust}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const csvText = await response.text();
      const mapped = mapCsvToLguRecords(csvText);
      setLastSyncedAt(new Date().toLocaleTimeString());

      if (mapped.length > 0) {
        setRecords(mapped);
        setDataSourceLabel('Live Google Sheet');
        setSelectedRecord((prev) => {
          if (!prev) return mapped[0];
          const match = mapped.find(
            (m) =>
              normalizeKey(m.province) === normalizeKey(prev.province) &&
              normalizeKey(m.lgu) === normalizeKey(prev.lgu)
          );
          return match || mapped[0];
        });
      } else {
        setRecords([]);
        setDataSourceLabel('No Data');
        setSelectedRecord(null);
        setSheetNotice('No LGU rows found in the published CSV.');
      }
    } catch {
      setRecords([]);
      setDataSourceLabel('No Data');
      setSelectedRecord(null);
      setSheetNotice('Unable to load CSV data from Google Sheet.');
    } finally {
      if (!silent) {
        setIsLoadingSheet(false);
      }
    }
  }, []);

  // Fetch fresh sheet data immediately on page load / refresh and when tab becomes visible
  useEffect(() => {
    loadAuditSheet(false);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadAuditSheet(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadAuditSheet]);

  const provinces = useMemo(() => {
    const unique = Array.from(new Set(records.map((r) => r.province))).filter(
      Boolean
    );
    return ['All', ...unique];
  }, [records]);

  const municipalities = useMemo(() => {
    const filteredByProv =
      selectedProvince === 'All'
        ? records
        : records.filter(
            (r) =>
              normalizeKey(r.province) === normalizeKey(selectedProvince)
          );
    const unique = Array.from(new Set(filteredByProv.map((r) => r.lgu))).filter(
      Boolean
    );
    return ['All', ...unique];
  }, [records, selectedProvince]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      const matchesProvince =
        selectedProvince === 'All' ||
        normalizeKey(item.province) === normalizeKey(selectedProvince);
      const matchesMunicipality =
        selectedMunicipality === 'All' ||
        normalizeKey(item.lgu) === normalizeKey(selectedMunicipality);
      const matchesSubmission =
        submissionFilter === 'All' ||
        (submissionFilter === 'Submitted' && item.hasSubmission) ||
        (submissionFilter === 'With Lacking' && item.lackingCount > 0) ||
        (submissionFilter === 'No Submission' && !item.hasSubmission);
      const matchesQuery =
        !q ||
        item.lgu.toLowerCase().includes(q) ||
        item.province.toLowerCase().includes(q);

      return (
        matchesProvince &&
        matchesMunicipality &&
        matchesSubmission &&
        matchesQuery
      );
    });
  }, [
    records,
    searchQuery,
    selectedProvince,
    selectedMunicipality,
    submissionFilter,
  ]);

  useEffect(() => {
    if (filteredRecords.length === 0) {
      setSelectedRecord(null);
      return;
    }

    setSelectedRecord((prev) => {
      if (
        prev &&
        filteredRecords.some((item) => item.id === prev.id) &&
        selectedMunicipality === 'All' &&
        selectedProvince === 'All' &&
        !searchQuery.trim()
      ) {
        return prev;
      }
      return filteredRecords[0];
    });
  }, [
    filteredRecords,
    selectedMunicipality,
    selectedProvince,
    searchQuery,
    submissionFilter,
  ]);

  const stats = useMemo(() => {
    const totalLgus = filteredRecords.length;
    const submittedCount = filteredRecords.filter((r) => r.hasSubmission).length;
    const totalLackingItems = filteredRecords.reduce(
      (acc, r) => acc + r.lackingCount,
      0
    );
    const zeroSubmissionLgus = filteredRecords.filter(
      (r) => !r.hasSubmission
    ).length;
    const avgRating =
      totalLgus > 0
        ? (
            filteredRecords.reduce((acc, r) => acc + r.ratingPercent, 0) /
            totalLgus
          ).toFixed(2)
        : '0.00';

    return {
      totalLgus,
      submittedCount,
      totalLackingItems,
      zeroSubmissionLgus,
      avgRating,
    };
  }, [filteredRecords]);

  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="Infrastructure Audit"
      subtitle="LGU checklist compliance, lacking submissions, and audit ratings across Caraga Region."
    >
      <div className="w-full max-w-[1600px] mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                dataSourceLabel === 'Live Google Sheet'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border border-amber-200'
              }`}
            >
              Source: {dataSourceLabel}
            </span>
            <span className="text-xs text-slate-500">
              Infra Audit Forms Tracker
            </span>
            {lastSyncedAt && (
              <span className="text-xs text-slate-500">
                &bull; Auto-loaded on refresh at {lastSyncedAt}
              </span>
            )}
            {sheetNotice && (
              <span className="text-xs font-medium text-amber-800">
                &bull; {sheetNotice}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => loadAuditSheet(false)}
            disabled={isLoadingSheet}
            className="rounded-xl bg-[#061534] hover:bg-[#0d2558] disabled:opacity-60 text-white px-4 py-2 text-xs font-bold transition cursor-pointer"
          >
            {isLoadingSheet ? 'Syncing Sheet...' : 'Sync Sheet'}
          </button>
        </div>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              LGUs in Scope
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {stats.totalLgus}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                Avg {stats.avgRating}% Rating
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              With Submission
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-emerald-700">
                {stats.submittedCount}
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                Active Entries
              </span>
            </div>
          </div>

          <div
            onClick={() =>
              setSubmissionFilter((prev) =>
                prev === 'With Lacking' ? 'All' : 'With Lacking'
              )
            }
            className={`cursor-pointer rounded-2xl border p-5 shadow-sm transition ${
              submissionFilter === 'With Lacking'
                ? 'border-rose-400 bg-rose-50/40'
                : 'border-slate-200 bg-white hover:border-rose-200'
            }`}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Lacking Submissions
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-rose-700">
                {stats.totalLackingItems}
              </span>
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                {stats.zeroSubmissionLgus} Zero-Sub LGUs
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#061534]">
              Average LGU Rating
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {stats.avgRating}%
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                Checklist Score
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12 xl:items-end">
            <div className="xl:col-span-4">
              <label
                htmlFor="audit-search"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Search LGU or Province
              </label>
              <input
                id="audit-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Cabadbaran City, Agusan del Norte..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              />
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="audit-province"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Province
              </label>
              <select
                id="audit-province"
                value={selectedProvince}
                onChange={(e) => {
                  setSelectedProvince(e.target.value);
                  setSelectedMunicipality('All');
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {provinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov === 'All' ? 'All Provinces' : prov}
                  </option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="audit-municipality"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Municipality / City
              </label>
              <select
                id="audit-municipality"
                value={selectedMunicipality}
                onChange={(e) => setSelectedMunicipality(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {municipalities.map((muni) => (
                  <option key={muni} value={muni}>
                    {muni === 'All' ? 'All Municipalities / Cities' : muni}
                  </option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-2 flex items-center gap-2">
              <select
                aria-label="Submission Status"
                value={submissionFilter}
                onChange={(e) =>
                  setSubmissionFilter(
                    e.target.value as
                      | 'All'
                      | 'Submitted'
                      | 'With Lacking'
                      | 'No Submission'
                  )
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                <option value="All">All LGUs</option>
                <option value="Submitted">Submitted Only</option>
                <option value="With Lacking">With Lacking Docs</option>
                <option value="No Submission">No Submission (0%)</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedProvince('All');
                  setSelectedMunicipality('All');
                  setSubmissionFilter('All');
                }}
                className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-black text-[#061534]">
                  LGU Submission &amp; Rating Tracker
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {filteredRecords.length} of {records.length} LGUs from
                  Google Sheet
                </p>
              </div>
              <span className="rounded-full bg-[#061534]/10 px-3 py-1 text-[11px] font-bold text-[#061534]">
                Auto-syncs on refresh &amp; filter
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-3.5 px-4">LGU / Province</th>
                    <th className="py-3.5 px-4">Checklist Progress</th>
                    <th className="py-3.5 px-4">Rating</th>
                    <th className="py-3.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-10 px-4 text-center text-sm text-slate-500"
                      >
                        {isLoadingSheet
                          ? 'Loading LGU records from Google Sheet...'
                          : 'No LGU records match the selected filters.'}
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((item) => {
                      const isSelected = selectedRecord?.id === item.id;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedRecord(item)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-amber-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3.5 px-4 align-top">
                            <p className="font-bold text-slate-900">{item.lgu}</p>
                            <p className="text-xs text-slate-500">
                              {item.province}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <p className="text-xs font-bold text-slate-800 mb-1">
                              {item.checkedCount} / {item.totalChecks} completed
                              {item.lackingCount > 0 && (
                                <span className="ml-1.5 text-rose-700">
                                  ({item.lackingCount} lacking)
                                </span>
                              )}
                            </p>
                            <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-[#061534]"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    item.ratingPercent
                                  )}%`,
                                }}
                              />
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top font-bold text-[#061534]">
                            {item.ratingPercent.toFixed(2)}%
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <span
                              className={`inline-block rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                                !item.hasSubmission
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : item.lackingCount > 0
                                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {!item.hasSubmission
                                ? 'No Submission'
                                : item.lackingCount > 0
                                  ? `${item.lackingCount} Lacking`
                                  : 'Complete'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="xl:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm self-start">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              LGU Checklist Breakdown
            </p>

            {selectedRecord ? (
              <div className="mt-2 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-lg font-black text-[#061534]">
                      {selectedRecord.lgu}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {selectedRecord.province} &bull;{' '}
                      <span className="font-semibold text-rose-700">
                        {selectedRecord.lackingCount} lacking
                      </span>
                    </p>
                  </div>
                  <span className="rounded-full bg-[#061534] text-white px-3 py-1 text-xs font-black">
                    {selectedRecord.ratingPercent.toFixed(2)}%
                  </span>
                </div>

                <div className="space-y-2">
                  {selectedRecord.docStatuses.map((doc, idx) => (
                    <div
                      key={`${selectedRecord.id}-doc-${idx}`}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                        doc.checked
                          ? 'border-emerald-200 bg-emerald-50/50 text-emerald-950'
                          : 'border-rose-200 bg-rose-50/40 text-rose-950'
                      }`}
                    >
                      <span className="font-semibold leading-snug">
                        {doc.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          doc.checked
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {doc.checked ? 'Checked' : 'Lacking'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Select an LGU from the table to view checklist items.
              </p>
            )}
          </div>
        </section>
      </div>
    </PortalPageShell>
  );
}
