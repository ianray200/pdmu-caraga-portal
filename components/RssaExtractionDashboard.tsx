'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';

export type DatasetCategory = 'RLIP' | 'LFP';
export type FunctionalityFilter = 'ALL' | 'FUNCTIONAL' | 'NON_FUNCTIONAL';

export interface RssaProjectRecord {
  category: DatasetCategory;
  sourceFileName: string;
  exportedAt: string;
  projectCode: string;
  programType: string;
  projectTitle: string;
  province: string;
  cityMunicipality: string;
  year: string;
  status: string;
  originalSubsidy: number;
  totalProjectCost: number;
  functionalFlag: string;
  operationalFlag: string;
  nonFunctionalReason: string;
}

export interface UploadedFileStatus {
  fileName: string;
  category: DatasetCategory;
  rowCount: number;
  exportedAt: string;
  extractedDate: string;
  savedToDrive: boolean;
  driveNote: string;
  fileUrl?: string | null;
  dateFolder?: string | null;
  uploadedAtLabel: string;
}

interface DriveLatestFilePayload {
  fileId: string;
  fileName: string;
  fileUrl?: string | null;
  dateFolder?: string | null;
  mimeType?: string;
  base64Data: string;
  lastUpdated?: string;
}

const DRIVE_ROOT_FOLDER_ID = '113njC2hA3ZdottlfQF6TooJ2-okKkuaN';

function normalizeHeaderKey(key: string): string {
  return String(key || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getFieldByAliases(rowMap: Record<string, unknown>, aliases: string[]): unknown {
  for (const alias of aliases) {
    const norm = normalizeHeaderKey(alias);
    if (norm in rowMap && rowMap[norm] !== '') {
      return rowMap[norm];
    }
  }
  const keys = Object.keys(rowMap);
  for (const alias of aliases) {
    const norm = normalizeHeaderKey(alias);
    const foundKey = keys.find((k) => k.includes(norm));
    if (foundKey && rowMap[foundKey] !== '') {
      return rowMap[foundKey];
    }
  }
  return '';
}

function isFunctionalRecord(record: RssaProjectRecord): boolean {
  const fUpper = String(record.functionalFlag || '').trim().toUpperCase();
  return fUpper === 'Y' || fUpper === 'YES' || fUpper === 'TRUE' || fUpper === '1';
}

function isNonFunctionalRecord(record: RssaProjectRecord): boolean {
  const fUpper = String(record.functionalFlag || '').trim().toUpperCase();
  const sUpper = String(record.status || '').trim().toUpperCase();
  return (
    fUpper === 'N' ||
    fUpper === 'NO' ||
    fUpper === 'FALSE' ||
    fUpper === '0' ||
    sUpper.includes('NON-FUNCTIONAL') ||
    sUpper.includes('NON FUNCTIONAL') ||
    sUpper.includes('NOT FUNCTIONAL')
  );
}

function isOperationalRecord(record: RssaProjectRecord): boolean {
  const oUpper = String(record.operationalFlag || '').trim().toUpperCase();
  return oUpper === 'Y' || oUpper === 'YES' || oUpper === 'TRUE' || oUpper === '1';
}

function extractDateFromFileName(fileName: string): string {
  const match = fileName.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (match && match[1]) return match[1];

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function extractExportedLabelFromMatrix(
  matrix: unknown[][],
  fileName: string
): {
  exportedAt: string;
  extractedDate: string;
} {
  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const row = matrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      const text = String(row[c] ?? '').replace(/\s+/g, ' ').trim();
      const asOfMatch = text.match(/as\s*of\s*:\s*(.+)$/i);
      if (asOfMatch && asOfMatch[1]) {
        const exportedAt = asOfMatch[1].trim();
        const parsed = new Date(exportedAt);
        if (!isNaN(parsed.getTime())) {
          const yyyy = parsed.getFullYear();
          const mm = String(parsed.getMonth() + 1).padStart(2, '0');
          const dd = String(parsed.getDate()).padStart(2, '0');
          return { exportedAt, extractedDate: `${yyyy}-${mm}-${dd}` };
        }
        return { exportedAt, extractedDate: extractDateFromFileName(fileName) };
      }
    }
  }

  const fallbackDate = extractDateFromFileName(fileName);
  return {
    exportedAt: fallbackDate,
    extractedDate: fallbackDate,
  };
}

function detectCategory(fileName: string, sampleTitleOrProgram = ''): DatasetCategory {
  const upperName = fileName.toUpperCase();
  if (upperName.includes('RLIP')) return 'RLIP';
  if (upperName.includes('RSSA') || upperName.includes('LFP')) return 'LFP';

  const upperSample = sampleTitleOrProgram.toUpperCase();
  if (upperSample.includes('RLIP')) return 'RLIP';
  return 'LFP';
}

function parseNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[₱,\s]/g, '').trim();
    if (!cleaned || cleaned === '-') return 0;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
  }
  return 0;
}

function extractRowsFromSheet(
  sheet: XLSX.WorkSheet,
  fileName: string
): {
  rows: Record<string, unknown>[];
  exportedAt: string;
  extractedDate: string;
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (!Array.isArray(matrix) || matrix.length === 0) {
    const fallbackDate = extractDateFromFileName(fileName);
    return { rows: [], exportedAt: fallbackDate, extractedDate: fallbackDate };
  }

  const { exportedAt, extractedDate } = extractExportedLabelFromMatrix(matrix, fileName);

  let headerRowIndex = -1;
  for (let i = 0; i < Math.min(matrix.length, 30); i++) {
    const row = matrix[i] || [];
    const joined = row.map((cell) => normalizeHeaderKey(String(cell || ''))).join(' | ');
    if (joined.includes('project code') || joined.includes('project title')) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex === -1) {
    return { rows: [], exportedAt, extractedDate };
  }

  const rawHeaders = (matrix[headerRowIndex] || []).map((h, idx) => {
    const clean = String(h || '').replace(/\s+/g, ' ').trim();
    return clean || `col_${idx}`;
  });

  const dataRows: Record<string, unknown>[] = [];
  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const cells = matrix[r] || [];
    const hasAnyValue = cells.some((c) => String(c ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const normalizedRow: Record<string, unknown> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      const normKey = normalizeHeaderKey(rawHeaders[c]);
      normalizedRow[normKey] = cells[c] ?? '';
    }
    dataRows.push(normalizedRow);
  }

  return { rows: dataRows, exportedAt, extractedDate };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function parseWorkbookBuffer(
  buffer: ArrayBuffer,
  fileName: string
): {
  records: RssaProjectRecord[];
  category: DatasetCategory;
  exportedAt: string;
  extractedDate: string;
} {
  const workbook = XLSX.read(buffer, { type: 'array' });

  let allRows: Record<string, unknown>[] = [];
  let exportedAt = extractDateFromFileName(fileName);
  let extractedDate = extractDateFromFileName(fileName);

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const result = extractRowsFromSheet(sheet, fileName);
    exportedAt = result.exportedAt;
    extractedDate = result.extractedDate;
    if (result.rows.length > 0) {
      allRows = result.rows;
      break;
    }
  }

  const firstCode = String(
    allRows[0] ? getFieldByAliases(allRows[0], ['project code']) : ''
  );
  const category = detectCategory(fileName, firstCode);

  const records: RssaProjectRecord[] = [];
  for (const row of allRows) {
    const projectCode = String(getFieldByAliases(row, ['project code', 'code'])).trim();
    const projectTitle = String(getFieldByAliases(row, ['project title', 'title'])).trim();

    if (!projectCode && !projectTitle) continue;
    if (/^total\b/i.test(projectCode) || /^total\b/i.test(projectTitle)) continue;

    const program = String(getFieldByAliases(row, ['program'])).trim();
    const typeOfProject = String(
      getFieldByAliases(row, ['type of project', 'program / type', 'project type'])
    ).trim();
    const programType =
      [program, typeOfProject].filter(Boolean).join(' • ') || typeOfProject || program;

    const province = String(getFieldByAliases(row, ['province'])).trim();
    const cityMunicipality = String(
      getFieldByAliases(row, ['city/ municipality', 'city / municipality', 'municipality', 'city'])
    ).trim();
    const year = String(getFieldByAliases(row, ['funding year', 'year'])).trim();
    const status = String(getFieldByAliases(row, ['status'])).trim();

    const nationalSubsidy = parseNumber(
      getFieldByAliases(row, [
        'national subsidy (original allocation)',
        'original subsidy',
        'national subsidy',
      ])
    );
    const lguCounterpart = parseNumber(
      getFieldByAliases(row, ['lgu counterpart (original allocation)', 'lgu counterpart'])
    );
    const explicitTotalCost = parseNumber(
      getFieldByAliases(row, ['total project cost', 'project cost'])
    );
    const totalProjectCost =
      explicitTotalCost > 0 ? explicitTotalCost : nationalSubsidy + lguCounterpart;

    const functionalFlag = String(getFieldByAliases(row, ['functional', 'is functional'])).trim();
    const operationalFlag = String(
      getFieldByAliases(row, ['operational', 'is operational'])
    ).trim();

    const nonFunctionalReason = String(
      getFieldByAliases(row, [
        'non-functional reason',
        'non functional reason',
        'reason for non-functional',
        'reason',
        'remarks',
        'status remarks',
        'issues',
        'findings',
        'notes',
      ])
    ).trim();

    records.push({
      category,
      sourceFileName: fileName,
      exportedAt,
      projectCode,
      programType,
      projectTitle,
      province,
      cityMunicipality,
      year,
      status,
      originalSubsidy: nationalSubsidy,
      totalProjectCost,
      functionalFlag,
      operationalFlag,
      nonFunctionalReason,
    });
  }

  return { records, category, exportedAt, extractedDate };
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

function getPageNumbers(currentPage: number, totalPages: number): (number | '...')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: (number | '...')[] = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('...');
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);

  return pages;
}

export default function RssaExtractionDashboard() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [records, setRecords] = useState<RssaProjectRecord[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileStatus[]>([]);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isLoadingDrive, setIsLoadingDrive] = useState<boolean>(true);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | DatasetCategory>('ALL');
  const [functionalityFilter, setFunctionalityFilter] = useState<FunctionalityFilter>('ALL');
  const [provinceFilter, setProvinceFilter] = useState<string>('ALL');
  const [cityFilter, setCityFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  function resetFilters() {
    setCategoryFilter('ALL');
    setFunctionalityFilter('ALL');
    setProvinceFilter('ALL');
    setCityFilter('ALL');
    setYearFilter('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
    setCurrentPage(1);
  }

  async function fetchLatestFromGoogleDrive() {
    setIsLoadingDrive(true);
    try {
      const res = await fetch(
        `/api/rssa-drive-upload?folderId=${encodeURIComponent(DRIVE_ROOT_FOLDER_ID)}`,
        {
          method: 'GET',
          cache: 'no-store',
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok || !Array.isArray(data.files) || data.files.length === 0) {
        return;
      }

      const driveFiles = data.files as DriveLatestFilePayload[];
      const combinedRecords: RssaProjectRecord[] = [];
      const fileStatuses: UploadedFileStatus[] = [];

      for (const df of driveFiles) {
        if (!df.base64Data) continue;
        const buffer = base64ToArrayBuffer(df.base64Data);
        const parsed = parseWorkbookBuffer(buffer, df.fileName);
        combinedRecords.push(...parsed.records);

        const folderLabel = df.dateFolder || parsed.extractedDate;
        fileStatuses.push({
          fileName: df.fileName,
          category: parsed.category,
          rowCount: parsed.records.length,
          exportedAt: parsed.exportedAt,
          extractedDate: parsed.extractedDate,
          savedToDrive: true,
          driveNote: `Latest in Google Drive (${folderLabel})`,
          fileUrl: df.fileUrl ?? null,
          dateFolder: folderLabel,
          uploadedAtLabel: df.lastUpdated
            ? new Date(df.lastUpdated).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
                second: '2-digit',
              })
            : 'Latest',
        });
      }

      setRecords(combinedRecords);
      setUploadedFiles(fileStatuses);
      setCurrentPage(1);
      setStatusBanner(
        `Loaded ${combinedRecords.length.toLocaleString()} records from the latest Google Drive file(s) (${fileStatuses.length} file(s)).`
      );
    } catch (err) {
      console.error('Failed to fetch latest file from Google Drive:', err);
    } finally {
      setIsLoadingDrive(false);
    }
  }

  useEffect(() => {
    fetchLatestFromGoogleDrive();
  }, []);

  const dataExportedSummary = useMemo(() => {
    if (uploadedFiles.length === 0) return '';
    const uniqueExported = Array.from(
      new Set(uploadedFiles.map((f) => f.exportedAt).filter(Boolean))
    );
    return uniqueExported.join(' | ');
  }, [uploadedFiles]);

  async function handleFilesChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (selected.length === 0) return;

    setIsProcessing(true);
    setStatusBanner('');

    try {
      const batchRecords: RssaProjectRecord[] = [];
      const batchFileStatuses: UploadedFileStatus[] = [];
      let savedCount = 0;

      for (const file of selected) {
        const buffer = await file.arrayBuffer();
        const parsed = parseWorkbookBuffer(buffer, file.name);
        batchRecords.push(...parsed.records);

        const base64Data = await fileToBase64(file);
        const uploadedAtLabel = new Date().toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
        });

        try {
          const res = await fetch('/api/rssa-drive-upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: file.name,
              mimeType:
                file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              base64Data,
              folderId: DRIVE_ROOT_FOLDER_ID,
              extractedDate: parsed.extractedDate,
            }),
          });

          const data = await res.json();
          if (res.ok && data.ok) {
            savedCount += 1;
            const resolvedFolder = data.dateFolder || parsed.extractedDate;
            batchFileStatuses.push({
              fileName: file.name,
              category: parsed.category,
              rowCount: parsed.records.length,
              exportedAt: parsed.exportedAt,
              extractedDate: parsed.extractedDate,
              savedToDrive: true,
              driveNote: `Saved to Google Drive (${resolvedFolder})`,
              fileUrl: data.fileUrl ?? null,
              dateFolder: resolvedFolder,
              uploadedAtLabel,
            });
          } else {
            batchFileStatuses.push({
              fileName: file.name,
              category: parsed.category,
              rowCount: parsed.records.length,
              exportedAt: parsed.exportedAt,
              extractedDate: parsed.extractedDate,
              savedToDrive: false,
              driveNote: `Drive error: ${data.error || 'Upload failed'}`,
              uploadedAtLabel,
            });
          }
        } catch (err) {
          batchFileStatuses.push({
            fileName: file.name,
            category: parsed.category,
            rowCount: parsed.records.length,
            exportedAt: parsed.exportedAt,
            extractedDate: parsed.extractedDate,
            savedToDrive: false,
            driveNote: `Drive error: ${err instanceof Error ? err.message : 'Network error'}`,
            uploadedAtLabel,
          });
        }
      }

      const nextBanner = `Extracted ${batchRecords.length.toLocaleString()} records from ${selected.length} file(s) • Drive archive: ${savedCount}/${selected.length} saved.`;

      setRecords(batchRecords);
      setUploadedFiles(batchFileStatuses);
      setStatusBanner(nextBanner);
      resetFilters();
    } finally {
      setIsProcessing(false);
    }
  }

  function handleClearData() {
    setRecords([]);
    setUploadedFiles([]);
    setStatusBanner('');
    resetFilters();
  }

  const provinces = useMemo(
    () => Array.from(new Set(records.map((r) => r.province).filter(Boolean))).sort(),
    [records]
  );
  const cities = useMemo(
    () =>
      Array.from(
        new Set(
          records
            .filter((r) => provinceFilter === 'ALL' || r.province === provinceFilter)
            .map((r) => r.cityMunicipality)
            .filter(Boolean)
        )
      ).sort(),
    [records, provinceFilter]
  );
  const years = useMemo(
    () => Array.from(new Set(records.map((r) => r.year).filter(Boolean))).sort().reverse(),
    [records]
  );
  const statuses = useMemo(
    () => Array.from(new Set(records.map((r) => r.status).filter(Boolean))).sort(),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      if (functionalityFilter === 'FUNCTIONAL' && !isFunctionalRecord(r)) return false;
      if (functionalityFilter === 'NON_FUNCTIONAL' && !isNonFunctionalRecord(r)) return false;
      if (provinceFilter !== 'ALL' && r.province !== provinceFilter) return false;
      if (cityFilter !== 'ALL' && r.cityMunicipality !== cityFilter) return false;
      if (yearFilter !== 'ALL' && r.year !== yearFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.projectCode.toLowerCase().includes(q) ||
        r.projectTitle.toLowerCase().includes(q) ||
        r.cityMunicipality.toLowerCase().includes(q) ||
        r.province.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.nonFunctionalReason.toLowerCase().includes(q)
      );
    });
  }, [
    records,
    categoryFilter,
    functionalityFilter,
    provinceFilter,
    cityFilter,
    yearFilter,
    statusFilter,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safePage - 1) * pageSize;
  const pageEndIndex = Math.min(pageStartIndex + pageSize, filteredRecords.length);

  const paginatedRecords = useMemo(
    () => filteredRecords.slice(pageStartIndex, pageEndIndex),
    [filteredRecords, pageStartIndex, pageEndIndex]
  );

  const pageNumbers = useMemo(
    () => getPageNumbers(safePage, totalPages),
    [safePage, totalPages]
  );

  const totals = useMemo(() => {
    let subsidy = 0;
    let cost = 0;
    let functional = 0;
    let nonFunctional = 0;
    let operational = 0;

    for (const r of filteredRecords) {
      subsidy += r.originalSubsidy;
      cost += r.totalProjectCost;

      if (isFunctionalRecord(r)) {
        functional += 1;
      } else if (isNonFunctionalRecord(r)) {
        nonFunctional += 1;
      }

      if (isOperationalRecord(r)) {
        operational += 1;
      }
    }

    return { subsidy, cost, functional, nonFunctional, operational };
  }, [filteredRecords]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                SUBAYBAYAN LFP &amp; RLIP EXTRACTOR
              </span>
              {dataExportedSummary && (
                <span className="inline-block rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                  Date Exported: {dataExportedSummary}
                </span>
              )}
              {(isLoadingDrive || isProcessing) && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  <span className="h-2 w-2 animate-ping rounded-full bg-blue-600" />
                  {isProcessing
                    ? 'Uploading & extracting file(s)...'
                    : 'Fetching latest file from Google Drive...'}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              Upload Exported Subaybayan File (.xlsx / .csv)
            </h2>
            <p className="text-sm text-slate-600">
              Uploads are archived to the extracted date folder in Google Drive, and reloading the page fetches the latest file from Google Drive.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              multiple
              className="hidden"
              onChange={handleFilesChange}
            />
            <button
              type="button"
              disabled={isProcessing || isLoadingDrive}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isProcessing ? 'Uploading...' : 'Upload Subaybayan File(s)'}
            </button>
            <button
              type="button"
              disabled={isLoadingDrive || isProcessing}
              onClick={fetchLatestFromGoogleDrive}
              className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
              {isLoadingDrive ? 'Fetching...' : 'Sync Latest Drive File'}
            </button>
            <button
              type="button"
              onClick={handleClearData}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear View
            </button>
          </div>
        </div>

        {(isLoadingDrive || isProcessing) && (
          <div className="mt-4 flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-800">
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-blue-700 border-t-transparent" />
            <span>
              {isProcessing
                ? 'Uploading and extracting your file(s)... Please wait.'
                : 'Fetching the latest data from Google Drive... Please wait.'}
            </span>
          </div>
        )}

        {!isLoadingDrive && !isProcessing && statusBanner && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {statusBanner}
          </div>
        )}

        {uploadedFiles.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {uploadedFiles.map((f, idx) => (
              <div
                key={`${f.fileName}-${f.uploadedAtLabel}-${idx}`}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
              >
                <span className="font-semibold text-slate-900">{f.fileName}</span> •{' '}
                <span className="font-semibold text-blue-700">{f.category}</span> • {f.rowCount}{' '}
                rows • <span className="font-medium text-amber-800">Exported: {f.exportedAt}</span> •{' '}
                <span
                  className={
                    f.savedToDrive ? 'font-medium text-emerald-700' : 'font-medium text-red-600'
                  }
                >
                  {f.driveNote}
                </span>
                {f.fileUrl && (
                  <>
                    {' • '}
                    <a
                      href={f.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 underline"
                    >
                      Open in Drive
                    </a>
                  </>
                )}{' '}
                ({f.uploadedAtLabel})
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-slate-500">Filtered Projects</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {isLoadingDrive ? 'Fetching...' : filteredRecords.length.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-slate-500">Original Subsidy</div>
          <div className="mt-1 text-xl font-bold text-slate-900">
            {isLoadingDrive
              ? 'Fetching...'
              : `₱${totals.subsidy.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`}
          </div>
        </div>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-slate-500">Total Project Cost</div>
          <div className="mt-1 text-xl font-bold text-slate-900">
            {isLoadingDrive
              ? 'Fetching...'
              : `₱${totals.cost.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`}
          </div>
        </div>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-slate-500">Functional (Y)</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            {isLoadingDrive ? 'Fetching...' : totals.functional.toLocaleString()}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setFunctionalityFilter((prev) =>
              prev === 'NON_FUNCTIONAL' ? 'ALL' : 'NON_FUNCTIONAL'
            );
            setCurrentPage(1);
          }}
          className={`rounded-xl border p-4 text-left shadow-sm transition ${
            functionalityFilter === 'NON_FUNCTIONAL'
              ? 'border-rose-400 bg-rose-50/60 ring-2 ring-rose-300'
              : 'bg-white hover:border-rose-200'
          }`}
          title="Click to filter Non-Functional projects"
        >
          <div className="text-xs font-semibold uppercase text-slate-500">Non-Functional (N)</div>
          <div className="mt-1 text-2xl font-bold text-rose-600">
            {isLoadingDrive ? 'Fetching...' : totals.nonFunctional.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-rose-700">
            {functionalityFilter === 'NON_FUNCTIONAL'
              ? 'Showing Non-Functional (Click to show all)'
              : 'Click to view Non-Functional list'}
          </div>
        </button>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-slate-500">Operational (Y)</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">
            {isLoadingDrive ? 'Fetching...' : totals.operational.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Filter Records
          </h3>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-blue-600 hover:underline"
          >
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as 'ALL' | DatasetCategory);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="ALL">All Categories (RLIP &amp; LFP)</option>
            <option value="RLIP">RLIP</option>
            <option value="LFP">LFP</option>
          </select>

          <select
            value={functionalityFilter}
            onChange={(e) => {
              setFunctionalityFilter(e.target.value as FunctionalityFilter);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="ALL">All Functionality</option>
            <option value="FUNCTIONAL">Functional (Y)</option>
            <option value="NON_FUNCTIONAL">Non-Functional (N)</option>
          </select>

          <select
            value={provinceFilter}
            onChange={(e) => {
              setProvinceFilter(e.target.value);
              setCityFilter('ALL');
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="ALL">All Provinces</option>
            {provinces.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="ALL">All Cities / Municipalities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="ALL">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="ALL">All Statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Code, title, reason..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900">
              Extracted Projects ({filteredRecords.length.toLocaleString()})
            </h3>
            {!isLoadingDrive && filteredRecords.length > 0 && (
              <span className="text-xs text-slate-500">
                Showing {(pageStartIndex + 1).toLocaleString()}–{pageEndIndex.toLocaleString()} of{' '}
                {filteredRecords.length.toLocaleString()}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {dataExportedSummary && (
              <span className="text-xs font-medium text-slate-500">
                Data Exported: <strong className="text-slate-700">{dataExportedSummary}</strong>
              </span>
            )}

            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Rows:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="rounded-md border border-slate-300 px-2 py-1 text-xs"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Project Code</th>
                <th className="px-3 py-2">Program / Type</th>
                <th className="px-3 py-2">Project Title</th>
                <th className="px-3 py-2">Province</th>
                <th className="px-3 py-2">City / Municipality</th>
                <th className="px-3 py-2">Year</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Reason / Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoadingDrive ? (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-blue-700">
                    <div className="inline-flex items-center gap-2 font-medium">
                      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-blue-700 border-t-transparent" />
                      <span>Fetching the latest file from Google Drive...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                    No extracted records match the current filter.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((r, idx) => {
                  const nonFunc = isNonFunctionalRecord(r);
                  const reasonText =
                    r.nonFunctionalReason ||
                    (nonFunc ? 'No reason/remarks recorded in sheet' : '—');

                  return (
                    <tr
                      key={`${r.category}-${r.projectCode}-${pageStartIndex + idx}`}
                      className={nonFunc ? 'bg-rose-50/40 hover:bg-rose-50/80' : 'hover:bg-slate-50'}
                    >
                      <td className="px-3 py-2 font-semibold text-blue-700">{r.category}</td>
                      <td className="px-3 py-2">{r.projectCode}</td>
                      <td className="px-3 py-2">{r.programType}</td>
                      <td className="px-3 py-2">{r.projectTitle}</td>
                      <td className="px-3 py-2">{r.province}</td>
                      <td className="px-3 py-2">{r.cityMunicipality}</td>
                      <td className="px-3 py-2">{r.year}</td>
                      <td className="px-3 py-2">
                        <span
                          className={
                            nonFunc ? 'font-semibold text-rose-700' : 'text-slate-700'
                          }
                        >
                          {r.status || (nonFunc ? 'Non-Functional' : '')}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2 ${
                          nonFunc
                            ? r.nonFunctionalReason
                              ? 'font-medium text-rose-800'
                              : 'italic text-rose-500'
                            : 'text-slate-500'
                        }`}
                      >
                        {reasonText}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!isLoadingDrive && filteredRecords.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs">
            <div className="text-slate-600">
              Page <strong className="text-slate-900">{safePage}</strong> of{' '}
              <strong className="text-slate-900">{totalPages}</strong>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              {pageNumbers.map((pageItem, index) =>
                pageItem === '...' ? (
                  <span key={`dots-${index}`} className="px-2 py-1 text-slate-400">
                    ...
                  </span>
                ) : (
                  <button
                    key={pageItem}
                    type="button"
                    onClick={() => setCurrentPage(pageItem)}
                    className={`rounded-md border px-3 py-1.5 font-medium ${
                      pageItem === safePage
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {pageItem}
                  </button>
                )
              )}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
