'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

const LMPC_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRD6woq0SMHGdgLGRbRbOdqf9xX1k4cfF8KVuMFIEwtPNK3PW01zY4hzmA2zt0s5rU_TS1UZgOzB9SW/pub?gid=813057868&single=true&output=csv';

interface LmpcRecord {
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
    rawValue?: string;
  }>;
}

const KNOWN_PROVINCES = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Surigao del Norte',
  'Surigao del Sur',
  'Dinagat Islands',
];

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function cleanCellText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function matchKnownProvince(raw: string): string | null {
  const cleaned = cleanCellText(raw);
  if (!cleaned) return null;
  const k = normalizeKey(cleaned);

  if (k === 'adn' || k.includes('agusan del norte')) return 'Agusan del Norte';
  if (k === 'ads' || k.includes('agusan del sur')) return 'Agusan del Sur';
  if (k === 'sdn' || k.includes('surigao del norte')) return 'Surigao del Norte';
  if (k === 'sds' || k.includes('surigao del sur')) return 'Surigao del Sur';
  if (k === 'pdi' || k.includes('dinagat')) return 'Dinagat Islands';

  return null;
}

function toProperProvinceName(raw: string): string {
  const cleaned = cleanCellText(raw);
  return matchKnownProvince(cleaned) || cleaned;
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
  if (!v) return false;
  if (
    v === 'false' ||
    v === 'no' ||
    v === 'n' ||
    v === '0' ||
    v === '☐' ||
    v === 'unchecked' ||
    v === 'none' ||
    v === 'n/a' ||
    v === 'na' ||
    v === '-'
  ) {
    return false;
  }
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
    v === 'complied' ||
    v === 'completed' ||
    v === 'organized' ||
    v === 'convened' ||
    v === 'active'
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

function looksLikeDateText(text: string): boolean {
  const cleaned = text.trim();
  if (
    /^(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s*\d{4}$/i.test(
      cleaned
    )
  ) {
    return true;
  }
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(cleaned)) {
    return true;
  }
  return false;
}

function looksLikeNonLguText(text: string): boolean {
  const cleaned = cleanCellText(text);
  const lower = cleaned.toLowerCase();
  if (!lower) return true;
  if (/^\d+(\.\d+)?%?$/.test(lower)) return true;
  if (looksLikeDateText(cleaned)) return true;
  if (
    lower === 'lgu' ||
    lower === 'lgus' ||
    lower === 'municipality' ||
    lower === 'city/municipality' ||
    lower === 'province' ||
    lower === 'average' ||
    lower === 'avg' ||
    lower === 'true' ||
    lower === 'false' ||
    lower === 'yes' ||
    lower === 'no' ||
    lower === 'checked' ||
    lower === 'unchecked' ||
    lower === 'lacking' ||
    lower === 'complete' ||
    lower === 'completed' ||
    lower.includes('submission') ||
    lower.includes('recorded') ||
    lower.includes('rpmes') ||
    lower.includes('form ') ||
    lower.startsWith('total') ||
    lower.startsWith('grand total') ||
    lower.startsWith('summary') ||
    lower.startsWith('legend') ||
    lower.startsWith('note')
  ) {
    return true;
  }
  return false;
}

function scoreLguCandidate(text: string): number {
  const cleaned = cleanCellText(text);
  if (!cleaned || looksLikeNonLguText(cleaned)) return -10;
  if (matchKnownProvince(cleaned)) return -5;
  if (cleaned.length > 45) return -5;

  const lower = cleaned.toLowerCase();
  let score = 1;

  if (
    lower.includes('city') ||
    lower.includes('municipality') ||
    lower.includes('plgu') ||
    lower.includes(', adn') ||
    lower.includes(', ads') ||
    lower.includes(', sdn') ||
    lower.includes(', sds') ||
    lower.includes(', pdi')
  ) {
    score += 4;
  }

  // Caraga known LGUs boost
  const knownCaragaLgus = [
    'butuan',
    'cabadbaran',
    'buenavista',
    'carmen',
    'jabonga',
    'kitcharao',
    'las nieves',
    'magallanes',
    'nasipit',
    'remedios t. romualdez',
    'santiago',
    'tubay',
    'bayugan',
    'bunawan',
    'esperanza',
    'la paz',
    'loreto',
    'prosperidad',
    'rosario',
    'san francisco',
    'san luis',
    'santa josefa',
    'sibagat',
    'talacogon',
    'trento',
    'veruela',
    'surigao',
    'alegria',
    'bacuag',
    'burgos',
    'claver',
    'dapa',
    'del carmen',
    'general luna',
    'gigaquit',
    'mainit',
    'malimono',
    'pilar',
    'placer',
    'san benito',
    'san francisco',
    'san isidro',
    'santa monica',
    'sison',
    'socorro',
    'tagana-an',
    'tubod',
    'bislig',
    'tandag',
    'barobo',
    'bayabas',
    'cagwait',
    'cantilan',
    'carrascal',
    'cortes',
    'hinatuan',
    'lanuza',
    'lianga',
    'lingig',
    'madrid',
    'marihatag',
    'san agustin',
    'san miguel',
    'tagbina',
    'tago',
    'basilisa',
    'cagdianao',
    'dinagat',
    'libjo',
    'loreto',
    'san jose',
    'tubajon',
  ];

  if (knownCaragaLgus.some((k) => lower.includes(k))) {
    score += 5;
  }

  return score;
}

function mapCsvToLmpcRecords(csvText: string): LmpcRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  let maxCols = 0;
  for (const r of rows) {
    if (r.length > maxCols) maxCols = r.length;
  }

  // Pick the column with the highest LGU score across rows
  let bestLguCol = 0;
  let bestColScore = -Infinity;

  for (let col = 0; col < maxCols; col++) {
    let colScore = 0;
    for (let r = 0; r < rows.length; r++) {
      const val = cleanCellText(rows[r][col] || '');
      colScore += scoreLguCandidate(val);
    }
    if (colScore > bestColScore) {
      bestColScore = colScore;
      bestLguCol = col;
    }
  }

  // Find header row (row containing indicator/rating/lgu/province headers)
  let headerRowIndex = 0;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const norm = rows[i].map((c) => normalizeKey(c));
    if (
      norm.some(
        (c) =>
          c.includes('lgu') ||
          c.includes('municipality') ||
          c.includes('province') ||
          c.includes('indicator') ||
          c.includes('rating') ||
          c.includes('checklist') ||
          c === '%'
      )
    ) {
      headerRowIndex = i;
      break;
    }
  }

  // Detect province column if any
  let provinceColIndex = -1;
  for (let col = 0; col < maxCols; col++) {
    if (col === bestLguCol) continue;
    let provMatches = 0;
    for (let r = 0; r < rows.length; r++) {
      if (matchKnownProvince(rows[r][col] || '')) {
        provMatches++;
      }
    }
    if (provMatches > 0) {
      provinceColIndex = col;
      break;
    }
  }

  // Detect rating column if any
  let ratingColIndex = -1;
  for (let col = 0; col < maxCols; col++) {
    if (col === bestLguCol || col === provinceColIndex) continue;
    let pctMatches = 0;
    for (let r = headerRowIndex + 1; r < rows.length; r++) {
      if (parsePercentValue(rows[r][col] || '') !== null) {
        pctMatches++;
      }
    }
    if (pctMatches >= 2) {
      ratingColIndex = col;
      break;
    }
  }

  const headerRow = rows[headerRowIndex] || [];
  const candidateCols: number[] = [];

  for (let col = 0; col < maxCols; col++) {
    if (col === bestLguCol || col === provinceColIndex || col === ratingColIndex) {
      continue;
    }
    const h = cleanCellText(headerRow[col] || '');
    const hKey = normalizeKey(h);
    if (
      hKey === 'remarks' ||
      hKey === 'notes' ||
      hKey === 'date' ||
      hKey === 'timestamp'
    ) {
      continue;
    }
    candidateCols.push(col);
  }

  const itemLabels = candidateCols.map((col, idx) => {
    const cleaned = cleanCellText(headerRow[col] || '');
    return cleaned && !/^\d+$/.test(cleaned)
      ? cleaned
      : `LMPC Indicator ${idx + 1}`;
  });

  let currentProvince = 'Agusan del Norte';
  const results: LmpcRecord[] = [];

  for (let r = headerRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];

    // Check if entire row is a province banner/header
    const rowProvBanner = row
      .map((c) => matchKnownProvince(c))
      .find((m): m is string => Boolean(m));

    const nameCell = cleanCellText(row[bestLguCol] || '');
    if (!nameCell) continue;

    if (provinceColIndex !== -1) {
      const pVal = matchKnownProvince(row[provinceColIndex] || '');
      if (pVal) currentProvince = pVal;
    }

    if (rowProvBanner && scoreLguCandidate(nameCell) < 2) {
      currentProvince = rowProvBanner;
      continue;
    }

    // Infer province from LGU name if it has province suffix (e.g. "Carmen, ADN")
    const inferredFromName = matchKnownProvince(nameCell);
    if (inferredFromName) {
      currentProvince = inferredFromName;
    }

    // Only keep actual LGU rows (skip status notes, dates, averages, headers)
    if (scoreLguCandidate(nameCell) <= 0) continue;

    const docStatuses: Array<{
      label: string;
      checked: boolean;
      rawValue?: string;
    }> = [];
    let checkedCount = 0;

    for (let i = 0; i < candidateCols.length; i++) {
      const col = candidateCols[i];
      const cellVal = cleanCellText(row[col] || '');
      const checked = isCheckedCell(cellVal);
      if (checked) checkedCount++;
      docStatuses.push({
        label: itemLabels[i] || `LMPC Indicator ${i + 1}`,
        checked,
        rawValue: cellVal || undefined,
      });
    }

    const totalChecks = Math.max(docStatuses.length, 1);
    const lackingCount = Math.max(0, totalChecks - checkedCount);

    let parsedRating: number | null =
      ratingColIndex >= 0 ? parsePercentValue(row[ratingColIndex] || '') : null;

    if (parsedRating === null) {
      for (let col = 0; col < row.length; col++) {
        if (col === bestLguCol || col === provinceColIndex) continue;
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
  const [records, setRecords] = useState<LmpcRecord[]>([]);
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
  const [selectedRecord, setSelectedRecord] = useState<LmpcRecord | null>(null);

  const loadLmpcSheet = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingSheet(true);
    }
    setSheetNotice(null);
    try {
      const cacheBust = `&_t=${Date.now()}&r=${Math.random().toString(36).slice(2, 8)}`;
      const response = await fetch(`${LMPC_CSV_URL}${cacheBust}`, {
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
      const mapped = mapCsvToLmpcRecords(csvText);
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
        setSheetNotice('No LGU rows found in the published LMPC CSV.');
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

  useEffect(() => {
    loadLmpcSheet(false);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadLmpcSheet(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadLmpcSheet]);

  const provinces = useMemo(() => {
    const fromRecords = Array.from(
      new Set(records.map((r) => r.province))
    ).filter(Boolean);
    const merged = Array.from(new Set([...fromRecords, ...KNOWN_PROVINCES]));
    return ['All', ...merged];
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
      title="LMPC"
      subtitle="Local Project Monitoring Committee compliance, lacking submissions, and LGU ratings across Caraga Region."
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
              LMPC Tracker (Detail 2026)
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
            onClick={() => loadLmpcSheet(false)}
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
                htmlFor="lmpc-search"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Search LGU or Province
              </label>
              <input
                id="lmpc-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Cabadbaran City, Agusan del Norte..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              />
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="lmpc-province"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Province
              </label>
              <select
                id="lmpc-province"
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
                htmlFor="lmpc-municipality"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Municipality / City
              </label>
              <select
                id="lmpc-municipality"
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
                  LMPC Submission &amp; Rating Tracker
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
                          ? 'Loading LMPC records from Google Sheet...'
                          : 'No LMPC records match the selected filters.'}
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
              LMPC Checklist Breakdown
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
