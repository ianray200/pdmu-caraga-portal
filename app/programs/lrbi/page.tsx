'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

const FALLBACK_LRBI_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSgi-qqDrdgHQWy7zhHMSaIupvX3M3JJW6f4lsy_c-Y73hQm8frROcBEtQyoJCDnw/pub?output=csv';

const PROVINCE_CSV_URLS: Record<string, string> = {
  'Agusan del Norte':
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vSgi-qqDrdgHQWy7zhHMSaIupvX3M3JJW6f4lsy_c-Y73hQm8frROcBEtQyoJCDnw/pub?output=csv',
  'Agusan del Sur': '',
  'Surigao del Norte': '',
  'Surigao del Sur': '',
  'Dinagat Islands': '',
};

const CARAGA_PROVINCES = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Dinagat Islands',
  'Surigao del Norte',
  'Surigao del Sur',
];

const RBIS_ACTION_PLAN_ROWS = [
  { area: 'Butuan City', totalLgus: 1, submitted: 1, rate: '100.00%' },
  { area: 'Agusan del Norte', totalLgus: 12, submitted: 12, rate: '100.00%' },
  { area: 'Agusan del Sur', totalLgus: 15, submitted: 15, rate: '100.00%' },
  { area: 'Surigao del Norte', totalLgus: 22, submitted: 21, rate: '95.45%' },
  { area: 'Surigao del Sur', totalLgus: 20, submitted: 20, rate: '100.00%' },
  { area: 'Dinagat Islands', totalLgus: 8, submitted: 8, rate: '100.00%' },
];

const ADN_ROAD_INVENTORY_ROWS = [
  {
    classification: 'Provincial Road',
    lgu: 'N/A',
    enrolledKm: '251.83',
    compliance: '100.00%',
    badgeTone: 'sky',
  },
  {
    classification: 'City Road',
    lgu: 'City of Butuan',
    enrolledKm: '145.472',
    compliance: '100.00%',
    badgeTone: 'amber',
  },
  {
    classification: 'City Road',
    lgu: 'City of Cabadbaran',
    enrolledKm: '23.846',
    compliance: '89.91%',
    badgeTone: 'amber',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Buenavista',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Carmen',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Jabonga',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Kitcharao',
    enrolledKm: '8.689',
    compliance: '58.80%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Las Nieves',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Magallanes',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Nasipit',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Santiago',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'Tubay',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
  {
    classification: 'Municipal Road',
    lgu: 'RTR',
    enrolledKm: 'No Inventory Enrolled',
    compliance: '0.00%',
    badgeTone: 'emerald',
  },
];

const PAGE_SIZE = 15;

interface LrbiRecord {
  province: string;
  municipality: string;
  enrolledLength: string;
  targetRoadLength: string;
  cells: string[];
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

function extractProvinceName(text: string): string {
  const cleaned = text.trim();
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  if (lower.includes('agusan del norte')) return 'Agusan del Norte';
  if (lower.includes('agusan del sur')) return 'Agusan del Sur';
  if (lower.includes('surigao del norte')) return 'Surigao del Norte';
  if (lower.includes('surigao del sur')) return 'Surigao del Sur';
  if (lower.includes('dinagat')) return 'Dinagat Islands';

  return cleaned;
}

function parseNumericValue(val: string): number {
  if (!val) return 0;
  const cleaned = val.replace(/,/g, '').replace(/[^0-9.-]/g, '').trim();
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatKm(num: number): string {
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

function findLastMatchingColumn(
  headers: string[],
  predicate: (lowerHeader: string) => boolean
): number {
  for (let i = headers.length - 1; i >= 0; i--) {
    if (predicate((headers[i] || '').toLowerCase())) {
      return i;
    }
  }
  return -1;
}

function parseSheetCsv(
  csvText: string,
  forcedProvince?: string
): {
  headers: string[];
  records: LrbiRecord[];
  enrolledColIndex: number;
  targetColIndex: number;
  municipalityColIndex: number;
} {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    return {
      headers: [],
      records: [],
      enrolledColIndex: -1,
      targetColIndex: -1,
      municipalityColIndex: -1,
    };
  }

  const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 0);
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
        c.includes('target road') ||
        c.includes('overall length') ||
        c.includes('road classification')
      );
    });

  let headers: string[] = [];
  let dataStartIndex = 1;
  let headerBannerProvince = forcedProvince || '';

  if (secondRowLooksLikeSubheader) {
    dataStartIndex = 2;
    const detectedBanner = extractProvinceName(firstRow.join(' '));
    if (detectedBanner && CARAGA_PROVINCES.includes(detectedBanner)) {
      headerBannerProvince = detectedBanner;
    }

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

  const enrolledColIndex = findLastMatchingColumn(headers, (lower) =>
    lower.includes('total overall length enrolled')
  );

  const exactTargetColIndex = findLastMatchingColumn(
    headers,
    (lower) =>
      lower.includes('target road length (km)') ||
      lower === 'target road length'
  );
  const targetColIndex =
    exactTargetColIndex !== -1
      ? exactTargetColIndex
      : findLastMatchingColumn(headers, (lower) =>
          lower.includes('target road length')
        );

  let currentGroupProvince = headerBannerProvince;

  const records: LrbiRecord[] = rows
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
        (municipalityColIndex === -1 ||
          !(cells[municipalityColIndex] || '').trim());

      if (isGroupHeaderRow) {
        currentGroupProvince = matchedBannerProv;
        return null;
      }

      const rowProvince =
        forcedProvince ||
        (provinceColIndex !== -1 && (cells[provinceColIndex] || '').trim()
          ? extractProvinceName(cells[provinceColIndex])
          : currentGroupProvince);

      const rowMunicipality =
        municipalityColIndex !== -1
          ? (cells[municipalityColIndex] || '').trim()
          : '';

      const enrolledLength =
        enrolledColIndex !== -1 ? (cells[enrolledColIndex] || '').trim() : '';

      const targetRoadLength =
        targetColIndex !== -1 ? (cells[targetColIndex] || '').trim() : '';

      const hasAnyMeaningfulCell = cells.some(
        (c) => c.length > 0 && c.toLowerCase() !== 'n/a'
      );
      if (!hasAnyMeaningfulCell && !rowMunicipality) {
        return null;
      }

      return {
        province: rowProvince || 'Unassigned',
        municipality: rowMunicipality,
        enrolledLength,
        targetRoadLength,
        cells,
      };
    })
    .filter((item): item is LrbiRecord => item !== null);

  return {
    headers,
    records,
    enrolledColIndex,
    targetColIndex,
    municipalityColIndex,
  };
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '');
  if (safe.includes('"') || safe.includes(',') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export default function Page() {
  const [headers, setHeaders] = useState<string[]>([]);
  const [records, setRecords] = useState<LrbiRecord[]>([]);
  const [keyColIndices, setKeyColIndices] = useState<{
    municipality: number;
    enrolled: number;
    target: number;
  }>({ municipality: -1, enrolled: -1, target: -1 });

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState('All');
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [showAllDetailFields, setShowAllDetailFields] = useState(false);
  const [copiedAi, setCopiedAi] = useState(false);

  const loadLrbiData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setError(null);

    try {
      const configuredSources = CARAGA_PROVINCES.map((prov) => ({
        province: prov,
        url: (PROVINCE_CSV_URLS[prov] || '').trim(),
      })).filter((entry) => entry.url.length > 0);

      const sourcesToFetch =
        configuredSources.length > 0
          ? configuredSources
          : [{ province: '', url: FALLBACK_LRBI_CSV_URL }];

      const results = await Promise.all(
        sourcesToFetch.map(async (src) => {
          const separator = src.url.includes('?') ? '&' : '?';
          const cacheBust = `${separator}_t=${Date.now()}&r=${Math.random()
            .toString(36)
            .slice(2, 8)}`;
          const res = await fetch(`${src.url}${cacheBust}`, {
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
          return parseSheetCsv(csvText, src.province || undefined);
        })
      );

      const firstWithHeaders = results.find((r) => r.headers.length > 0);
      const mergedRecords = results.flatMap((r) => r.records);

      setHeaders(firstWithHeaders ? firstWithHeaders.headers : []);
      setKeyColIndices({
        municipality: firstWithHeaders ? firstWithHeaders.municipalityColIndex : -1,
        enrolled: firstWithHeaders ? firstWithHeaders.enrolledColIndex : -1,
        target: firstWithHeaders ? firstWithHeaders.targetColIndex : -1,
      });
      setRecords(mergedRecords);
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch {
      setHeaders([]);
      setRecords([]);
      setError('Unable to load LRBI data from Google Sheet.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLrbiData(false);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadLrbiData(true);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadLrbiData]);

  const provinces = useMemo(() => {
    const fromData = records
      .map((r) => r.province)
      .filter((p) => Boolean(p) && p !== 'Unassigned');
    return ['All', ...Array.from(new Set([...CARAGA_PROVINCES, ...fromData]))];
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
    );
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

  const totals = useMemo(() => {
    let enrolledSum = 0;
    let targetSum = 0;

    for (const rec of filteredRecords) {
      enrolledSum += parseNumericValue(rec.enrolledLength);
      targetSum += parseNumericValue(rec.targetRoadLength);
    }

    return {
      enrolledSum,
      targetSum,
    };
  }, [filteredRecords]);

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

  const detailItems = useMemo(() => {
    if (!activeRecord) return [];
    return headers
      .map((header, idx) => ({
        header,
        value: (activeRecord.cells[idx] || '').trim(),
      }))
      .filter((item) => {
        if (showAllDetailFields) return true;
        return item.value.length > 0 && item.value !== '—';
      });
  }, [activeRecord, headers, showAllDetailFields]);

  const aiSummaryText = useMemo(() => {
    const scopeLabel =
      selectedMunicipality !== 'All'
        ? `${selectedMunicipality} (${selectedProvince !== 'All' ? selectedProvince : 'Caraga'})`
        : selectedProvince !== 'All'
        ? selectedProvince
        : 'Caraga Region (All LGUs)';

    const noInventoryLgus = ADN_ROAD_INVENTORY_ROWS.filter(
      (r) => r.enrolledKm.toLowerCase() === 'no inventory enrolled'
    ).map((r) => r.lgu);

    return [
      `LRBI & RBIS Executive Summary (${scopeLabel}) — As of December 10, 2026`,
      `• RBIS Action Plan Submission: 77 out of 78 trained LGUs (98.72%) across Caraga submitted Action Plans; only Placer (Surigao del Norte) remains pending.`,
      `• Filtered Sheet Scope: ${filteredRecords.length} record(s) with ${formatKm(
        totals.enrolledSum
      )} Km total enrolled length vs. ${formatKm(totals.targetSum)} Km target road length.`,
      `• Agusan del Norte & Butuan City Road Inventory Highlights: Provincial Road (N/A) at 251.83 Km (100.00%), City of Butuan at 145.472 Km (100.00%), City of Cabadbaran at 23.846 Km (89.91%), and Kitcharao at 8.689 Km (58.80%).`,
      `• LGUs with No Inventory Enrolled (ADN Municipal Roads): ${noInventoryLgus.join(', ')}.`,
    ].join('\n');
  }, [selectedProvince, selectedMunicipality, filteredRecords.length, totals]);

  const handleCopyAiSummary = async () => {
    try {
      await navigator.clipboard.writeText(aiSummaryText);
      setCopiedAi(true);
      setTimeout(() => setCopiedAi(false), 2000);
    } catch {
      setCopiedAi(false);
    }
  };

  const handleExportCsv = () => {
    const lines: string[] = [];

    lines.push('SUMMARY OF RBIS ACTION PLAN SUBMISSION (AS OF DECEMBER 10, 2026)');
    lines.push('Province / City,Total No. of LGUs,Action Plan Submitted,Submission Rate');
    for (const row of RBIS_ACTION_PLAN_ROWS) {
      lines.push(
        [
          escapeCsvCell(row.area),
          escapeCsvCell(String(row.totalLgus)),
          escapeCsvCell(String(row.submitted)),
          escapeCsvCell(row.rate),
        ].join(',')
      );
    }
    lines.push('Total,78,77,98.72%');
    lines.push('');

    lines.push('AGUSAN DEL NORTE & BUTUAN CITY ROAD INVENTORY UPDATING');
    lines.push(
      'Road Classification,City/Municipality,Actual Accomplished Overall Length (km),Compliance Rating'
    );
    for (const row of ADN_ROAD_INVENTORY_ROWS) {
      lines.push(
        [
          escapeCsvCell(row.classification),
          escapeCsvCell(row.lgu),
          escapeCsvCell(row.enrolledKm),
          escapeCsvCell(row.compliance),
        ].join(',')
      );
    }
    lines.push('');

    if (headers.length > 0 && filteredRecords.length > 0) {
      lines.push('FILTERED LRBI MONITORING SHEET RECORDS');
      lines.push(headers.map((h) => escapeCsvCell(h)).join(','));
      for (const rec of filteredRecords) {
        lines.push(rec.cells.map((c) => escapeCsvCell(c)).join(','));
      }
    }

    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lrbi-rbis-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="LRBI"
      subtitle="Local Roads & Bridges Inventory (LRBI) — RBIS Action Plan submission, road inventory accomplishment, AI brief, and export."
    >
      <div className="mx-auto w-full max-w-[1600px] space-y-6">
        {/* Top Status, AI Export & Sync Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${
                records.length > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              Source: {records.length > 0 ? 'Live Google Sheet' : 'Summary & Sheet'}
            </span>
            <span className="text-xs text-slate-500">
              Update as of December 10, 2026
              {selectedProvince !== 'All' ? ` • ${selectedProvince}` : ''}
              {selectedMunicipality !== 'All' ? ` • ${selectedMunicipality}` : ''}
            </span>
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
            >
              Export / Print PDF
            </button>
            <button
              type="button"
              onClick={() => loadLrbiData(false)}
              disabled={isLoading}
              className="cursor-pointer rounded-xl bg-[#061534] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0d2558] disabled:opacity-60"
            >
              {isLoading ? 'Syncing Sheet...' : 'Sync Sheet'}
            </button>
          </div>
        </div>

        {/* Summary of RBIS Action Plan Submission + AI Brief Card */}
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-7">
            <div className="border-b border-slate-200 bg-[#061534] px-6 py-4 text-white">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Local Roads &amp; Bridges Inventory • Update as of December 10, 2026
              </p>
              <h2 className="mt-0.5 text-lg font-black">
                Summary of RBIS Action Plan Submission
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Province / City</th>
                    <th className="px-4 py-3 text-center">Total No. of LGUs</th>
                    <th className="px-4 py-3 text-center">
                      Action Plan Submitted of Trained LGUs
                    </th>
                    <th className="px-4 py-3 text-right">Submission %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {RBIS_ACTION_PLAN_ROWS.map((item) => (
                    <tr key={item.area} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold text-[#061534]">
                        {item.area}
                      </td>
                      <td className="px-4 py-2.5 text-center font-semibold text-slate-800">
                        {item.totalLgus}
                      </td>
                      <td className="px-4 py-2.5 text-center font-semibold text-slate-800">
                        {item.submitted}
                      </td>
                      <td className="px-4 py-2.5 text-right font-black text-emerald-800">
                        {item.rate}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-300 bg-amber-50/70 font-black text-[#061534]">
                    <td className="px-4 py-3">Total</td>
                    <td className="px-4 py-3 text-center">78</td>
                    <td className="px-4 py-3 text-center">77</td>
                    <td className="px-4 py-3 text-right text-emerald-900">98.72%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: RBIS Training Note + AI Summary Generator */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-5">
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <p className="text-xs font-semibold leading-relaxed text-[#061534]">
                  All <span className="font-black">78 LGUs</span> in the Caraga
                  Region have undergone training on the use of the Local Roads and
                  Bridges Information System (LRBIS).
                </p>
                <p className="mt-2.5 text-xs font-semibold leading-relaxed text-slate-800">
                  However, the following LGU in the{' '}
                  <span className="font-bold text-[#061534]">
                    Province of Surigao del Norte
                  </span>{' '}
                  has yet to submit its respective Action Plan:
                </p>
                <ul className="mt-1.5 list-disc pl-5 text-sm font-black text-[#061534]">
                  <li>Placer</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-[#061534] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    AI Executive Summary
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAiSummary}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100"
                  >
                    {copiedAi ? 'Copied!' : 'Copy AI Brief'}
                  </button>
                </div>
                <pre className="mt-2.5 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                  {aiSummaryText}
                </pre>
              </div>
            </div>
          </div>
        </section>

        {/* Consolidated Accomplishment Report on Road Inventory Updating (ADN & Butuan City) */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                Consolidated Accomplishment Report on Road Inventory Updating
              </p>
              <h2 className="mt-0.5 text-lg font-black text-[#061534]">
                Agusan del Norte &amp; Butuan City (As of December 10, 2026)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="text-slate-500">Legend:</span>
              <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-sky-900">
                Provincial Road
              </span>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-amber-900">
                City Road
              </span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-900">
                Municipal Road
              </span>
              <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-rose-900">
                Barangay Road
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-[#061534] text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="px-4 py-3">Road Classification</th>
                  <th className="px-4 py-3">City / Municipality</th>
                  <th className="px-4 py-3 text-right">
                    Actual Accomplished Overall Length (km) Enrolled as of Dec 3, 2026
                  </th>
                  <th className="px-4 py-3 text-right">Compliance Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {ADN_ROAD_INVENTORY_ROWS.map((row) => {
                  const rowBg =
                    row.badgeTone === 'sky'
                      ? 'bg-sky-50/40'
                      : row.badgeTone === 'amber'
                      ? 'bg-amber-50/40'
                      : 'bg-emerald-50/25';

                  return (
                    <tr key={`${row.classification}-${row.lgu}`} className={rowBg}>
                      <td className="px-4 py-2.5 font-bold text-[#061534]">
                        {row.classification}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {row.lgu}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-800">
                        {row.enrolledKm}
                      </td>
                      <td className="px-4 py-2.5 text-right font-black text-[#061534]">
                        {row.compliance}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* KPI Cards from Live Sheet */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Filtered LGUs / Records
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {filteredRecords.length}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                of {records.length} Total
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Total Overall Length Enrolled (Nov 30, 2026)
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <span className="text-2xl font-black text-emerald-800">
                {formatKm(totals.enrolledSum)}
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                Km
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Target Road Length (Km)
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <span className="text-2xl font-black text-[#061534]">
                {formatKm(totals.targetSum)}
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                Km Target
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Area Scope
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <span className="truncate text-lg font-black text-[#061534]">
                {selectedMunicipality !== 'All'
                  ? selectedMunicipality
                  : selectedProvince !== 'All'
                  ? selectedProvince
                  : 'All Areas'}
              </span>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                {headers.length} Cols
              </span>
            </div>
          </div>
        </section>

        {/* Search & Province / Municipality Filter Controls */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
            <div className="md:col-span-5">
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
                placeholder="Search municipality, province, road length, or status..."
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

            <div className="md:col-span-2">
              <label
                htmlFor="lrbi-municipality"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                City / Municipality
              </label>
              <select
                id="lrbi-municipality"
                value={selectedMunicipality}
                onChange={(e) => handleMunicipalityChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {municipalities.map((muni) => (
                  <option key={muni} value={muni}>
                    {muni === 'All' ? 'All Cities / Mun.' : muni}
                  </option>
                ))}
              </select>
            </div>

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
                    {headers.map((header, idx) => {
                      const isKeyCol =
                        idx === keyColIndices.municipality ||
                        idx === keyColIndices.enrolled ||
                        idx === keyColIndices.target;
                      return (
                        <th
                          key={`th-${idx}`}
                          className={`whitespace-nowrap px-4 py-3.5 ${
                            isKeyCol
                              ? 'bg-amber-50/90 text-[#061534] underline decoration-amber-400 decoration-2 underline-offset-4'
                              : ''
                          }`}
                        >
                          {header}
                        </th>
                      );
                    })}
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
                            isSelected ? 'bg-amber-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          {rec.cells.map((cell, cellIdx) => {
                            const isEnrolled = cellIdx === keyColIndices.enrolled;
                            const isTarget = cellIdx === keyColIndices.target;
                            const isMuni = cellIdx === keyColIndices.municipality;
                            return (
                              <td
                                key={`cell-${globalIdx}-${cellIdx}`}
                                className={`px-4 py-3 align-top text-xs ${
                                  isMuni || cellIdx === 0
                                    ? 'font-bold text-slate-900'
                                    : isEnrolled
                                    ? 'bg-emerald-50/40 font-bold text-emerald-800'
                                    : isTarget
                                    ? 'bg-amber-50/40 font-bold text-[#061534]'
                                    : 'text-slate-700'
                                }`}
                              >
                                {cell || '—'}
                              </td>
                            );
                          })}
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

          <div className="self-start rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                Record Details
              </p>
              {activeRecord && (
                <button
                  type="button"
                  onClick={() => setShowAllDetailFields((prev) => !prev)}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  {showAllDetailFields ? 'Filled Only' : `All (${headers.length})`}
                </button>
              )}
            </div>

            {activeRecord ? (
              <div className="mt-3 max-h-[680px] space-y-1.5 overflow-y-auto pr-1">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/50 px-3 py-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Province
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    {activeRecord.province || '—'}
                  </span>
                </div>

                {detailItems.map((item, idx) => (
                  <div
                    key={`detail-${idx}`}
                    className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {item.header}
                    </p>
                    <p className="mt-0.5 break-words text-xs font-semibold text-slate-900">
                      {item.value || '—'}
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
