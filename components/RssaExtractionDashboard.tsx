'use client';

import React, { useMemo, useState } from 'react';

export interface RssaRecord {
  id: string;
  sourceFile: string;
  sourceType: 'RSSA' | 'RLIP' | 'OTHER';
  program: string;
  projectType: string;
  projectCode: string;
  projectTitle: string;
  region: string;
  province: string;
  municipality: string;
  fundingYear: string;
  categoryOfProject: string;
  status: string;
  originalSubsidy: number;
  revisedSubsidy: number;
  totalProjectCost: number;
  implementingUnit: string;
  isFunctional: string;
  isOperational: string;
  raw: Record<string, string>;
}

interface UploadedFileSummary {
  name: string;
  rowsParsed: number;
  sourceType: string;
  uploadedAt: string;
  driveStatus: string;
  driveUrl?: string | null;
}

function cleanCellText(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, ' ').trim();
}

function parseMoneyNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).replace(/[₱,\s]/g, '').trim();
  if (
    !cleaned ||
    cleaned === '-' ||
    cleaned.toLowerCase() === 'n/a' ||
    cleaned.toLowerCase() === 'nan'
  ) {
    return 0;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatPeso(amount: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function pickField(rowMap: Record<string, string>, candidates: string[]): string {
  for (const key of candidates) {
    const normalizedTarget = key.replace(/\s+/g, ' ').trim().toUpperCase();
    for (const [k, v] of Object.entries(rowMap)) {
      if (k.replace(/\s+/g, ' ').trim().toUpperCase() === normalizedTarget && v !== '') {
        return v;
      }
    }
  }
  for (const key of candidates) {
    const normalizedTarget = key.replace(/\s+/g, ' ').trim().toUpperCase();
    for (const [k, v] of Object.entries(rowMap)) {
      if (k.replace(/\s+/g, ' ').trim().toUpperCase().includes(normalizedTarget) && v !== '') {
        return v;
      }
    }
  }
  return '';
}

function detectSourceType(fileName: string, headers: string[]): 'RSSA' | 'RLIP' | 'OTHER' {
  const upperName = fileName.toUpperCase();
  if (upperName.includes('RLIP')) return 'RLIP';
  if (upperName.includes('RSSA')) return 'RSSA';
  const firstCol = (headers[0] || '').toUpperCase();
  if (firstCol.includes('PROJECT TYPE')) return 'RLIP';
  if (firstCol.includes('PROGRAM')) return 'RSSA';
  return 'OTHER';
}

function parseSubaybayanRows(matrix: unknown[][], fileName: string): RssaRecord[] {
  if (!Array.isArray(matrix) || matrix.length === 0) return [];

  let headerRowIndex = -1;
  for (let i = 0; i < Math.min(matrix.length, 25); i++) {
    const row = Array.isArray(matrix[i]) ? matrix[i] : [];
    const upperCells = row.map((c) => cleanCellText(c).toUpperCase());
    if (upperCells.includes('PROJECT CODE') || upperCells.includes('PROJECT TITLE')) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex === -1) return [];

  const rawHeaders = Array.isArray(matrix[headerRowIndex]) ? matrix[headerRowIndex] : [];
  const headers = rawHeaders.map((h, idx) => {
    const cleaned = cleanCellText(h);
    return cleaned || `Column_${idx + 1}`;
  });

  const sourceType = detectSourceType(fileName, headers);
  const records: RssaRecord[] = [];

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const hasAnyValue = row.some((c) => cleanCellText(c) !== '');
    if (!hasAnyValue) continue;

    const rowMap: Record<string, string> = {};
    headers.forEach((colName, idx) => {
      rowMap[colName] = cleanCellText(row[idx]);
    });

    const projectCode = pickField(rowMap, ['PROJECT CODE']);
    const projectTitle = pickField(rowMap, ['PROJECT TITLE']);
    const province = pickField(rowMap, ['PROVINCE']) || 'UNSPECIFIED';
    const municipality =
      pickField(rowMap, ['CITY/ MUNICIPALITY', 'CITY/MUNICIPALITY', 'MUNICIPALITY', 'CITY']) ||
      'UNSPECIFIED';

    if (!projectCode && !projectTitle) continue;

    const rawProgram = pickField(rowMap, ['PROGRAM']);
    const rawProjectTypeCol = pickField(rowMap, ['PROJECT TYPE']);
    const typeOfProject = pickField(rowMap, ['TYPE OF PROJECT']);

    const program =
      rawProgram || (sourceType === 'RLIP' ? 'RLIP (Archived / LFP-RLIP)' : 'RSSA Export');
    const projectType = rawProjectTypeCol || typeOfProject || 'Unspecified';

    const originalSubsidy = parseMoneyNumber(
      pickField(rowMap, ['NATIONAL SUBSIDY (Original Allocation)', 'NATIONAL SUBSIDY'])
    );
    const revisedSubsidy = parseMoneyNumber(
      pickField(rowMap, ['NATIONAL SUBSIDY (Revised Allocation)'])
    );
    const totalProjectCost = parseMoneyNumber(pickField(rowMap, ['TOTAL PROJECT COST']));

    records.push({
      id: `${sourceType}_${fileName}_${r}_${projectCode || 'row'}`,
      sourceFile: fileName,
      sourceType,
      program,
      projectType,
      projectCode,
      projectTitle,
      region: pickField(rowMap, ['REGION']) || 'CARAGA',
      province,
      municipality,
      fundingYear: pickField(rowMap, ['FUNDING YEAR']) || 'N/A',
      categoryOfProject: typeOfProject || 'N/A',
      status: pickField(rowMap, ['STATUS']) || 'Unspecified',
      originalSubsidy,
      revisedSubsidy,
      totalProjectCost,
      implementingUnit: pickField(rowMap, ['IMPLEMENTING UNIT']) || 'N/A',
      isFunctional: pickField(rowMap, ['Project is Functional']).toUpperCase(),
      isOperational: pickField(rowMap, ['IS PROJECT IS OPERATIONAL']).toUpperCase(),
      raw: rowMap,
    });
  }

  return records;
}

export default function RssaExtractionDashboard() {
  const [records, setRecords] = useState<RssaRecord[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileSummary[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  // Filters
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'RSSA' | 'RLIP'>('ALL');
  const [selectedProvince, setSelectedProvince] = useState<string>('ALL');
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsParsing(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const XLSX = await import('xlsx');
      const nextRecords: RssaRecord[] = [];
      const nextFileSummaries: UploadedFileSummary[] = [];

      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
          header: 1,
          defval: '',
          raw: false,
        });

        const parsed = parseSubaybayanRows(matrix, file.name);
        if (parsed.length === 0) {
          throw new Error(
            `Walay nakit-an nga valid PROJECT CODE / PROJECT TITLE rows sa "${file.name}".`
          );
        }

        // Upload file to Google Drive via /api/rssa-drive-upload
        let driveStatus = 'Pending Drive check';
        let driveUrl: string | null = null;
        try {
          const uploadForm = new FormData();
          uploadForm.append('file', file);

          const driveRes = await fetch('/api/rssa-drive-upload', {
            method: 'POST',
            body: uploadForm,
          });
          const driveJson = await driveRes.json().catch(() => ({}));

          if (driveRes.ok && driveJson.savedToDrive) {
            driveStatus = 'Saved to Google Drive';
            driveUrl = typeof driveJson.fileUrl === 'string' ? driveJson.fileUrl : null;
          } else {
            driveStatus = `Drive note: ${driveJson.error || 'Not saved to Drive'}`;
          }
        } catch {
          driveStatus = 'Drive note: Upload endpoint unreachable';
        }

        nextRecords.push(...parsed);
        nextFileSummaries.push({
          name: file.name,
          rowsParsed: parsed.length,
          sourceType: parsed[0].sourceType,
          uploadedAt: new Date().toLocaleTimeString(),
          driveStatus,
          driveUrl,
        });
      }

      setRecords(nextRecords);
      setUploadedFiles(nextFileSummaries);
      setSelectedProvince('ALL');
      setSelectedMunicipality('ALL');
      setSelectedYear('ALL');
      setSelectedStatus('ALL');

      const savedCount = nextFileSummaries.filter((f) =>
        f.driveStatus.startsWith('Saved to Google Drive')
      ).length;

      setStatusMessage(
        `Na-extract na ang ${nextRecords.length} ka records gikan sa ${nextFileSummaries.length} ka file(s) • Drive archive: ${savedCount}/${nextFileSummaries.length} saved.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Nagka-problema sa pag-parse sa gi-upload nga file.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const sourceFilteredRecords = useMemo(() => {
    if (sourceFilter === 'ALL') return records;
    return records.filter((r) => r.sourceType === sourceFilter);
  }, [records, sourceFilter]);

  const provinceOptions = useMemo(() => {
    const set = new Set<string>();
    sourceFilteredRecords.forEach((r) => {
      if (r.province) set.add(r.province);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sourceFilteredRecords]);

  const municipalityOptions = useMemo(() => {
    const set = new Set<string>();
    sourceFilteredRecords.forEach((r) => {
      if (selectedProvince === 'ALL' || r.province === selectedProvince) {
        if (r.municipality) set.add(r.municipality);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sourceFilteredRecords, selectedProvince]);

  const yearOptions = useMemo(() => {
    const set = new Set<string>();
    sourceFilteredRecords.forEach((r) => {
      if (r.fundingYear && r.fundingYear !== 'N/A') set.add(r.fundingYear);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [sourceFilteredRecords]);

  const statusOptions = useMemo(() => {
    const set = new Set<string>();
    sourceFilteredRecords.forEach((r) => {
      if (r.status) set.add(r.status);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sourceFilteredRecords]);

  const handleProvinceChange = (newProvince: string) => {
    setSelectedProvince(newProvince);
    if (newProvince !== 'ALL' && selectedMunicipality !== 'ALL') {
      const existsInProvince = sourceFilteredRecords.some(
        (r) => r.province === newProvince && r.municipality === selectedMunicipality
      );
      if (!existsInProvince) {
        setSelectedMunicipality('ALL');
      }
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceFilteredRecords.filter((r) => {
      if (selectedProvince !== 'ALL' && r.province !== selectedProvince) return false;
      if (selectedMunicipality !== 'ALL' && r.municipality !== selectedMunicipality) return false;
      if (selectedYear !== 'ALL' && r.fundingYear !== selectedYear) return false;
      if (selectedStatus !== 'ALL' && r.status !== selectedStatus) return false;
      if (!q) return true;

      return (
        r.projectCode.toLowerCase().includes(q) ||
        r.projectTitle.toLowerCase().includes(q) ||
        r.program.toLowerCase().includes(q) ||
        r.province.toLowerCase().includes(q) ||
        r.municipality.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
      );
    });
  }, [
    sourceFilteredRecords,
    selectedProvince,
    selectedMunicipality,
    selectedYear,
    selectedStatus,
    searchQuery,
  ]);

  const metrics = useMemo(() => {
    let totalOriginalSubsidy = 0;
    let totalProjectCost = 0;
    let functionalCount = 0;
    let operationalCount = 0;

    for (const r of filteredRecords) {
      totalOriginalSubsidy += r.originalSubsidy;
      totalProjectCost += r.totalProjectCost;
      if (r.isFunctional === 'Y') functionalCount += 1;
      if (r.isOperational === 'Y') operationalCount += 1;
    }

    return {
      totalProjects: filteredRecords.length,
      totalOriginalSubsidy,
      totalProjectCost,
      functionalCount,
      operationalCount,
    };
  }, [filteredRecords]);

  const clearAllFilters = () => {
    setSourceFilter('ALL');
    setSelectedProvince('ALL');
    setSelectedMunicipality('ALL');
    setSelectedYear('ALL');
    setSelectedStatus('ALL');
    setSearchQuery('');
  };

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-blue-900 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full mb-1">
              Subaybayan RSSA & RLIP Extractor
            </span>
            <h2 className="text-lg font-extrabold text-slate-900">
              Upload Exported Subaybayan File (.xlsx / .csv)
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Awtomatikong i-update ang dashboard sa browser ug i-save ang kopya sa imong Google Drive folder (walay save sa Supabase).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-2 bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition shadow-sm">
              <span>{isParsing ? 'Nag-extract & Nag-save...' : 'Upload Subaybayan File(s)'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                multiple
                onChange={handleFileUpload}
                disabled={isParsing}
                className="hidden"
              />
            </label>

            {records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRecords([]);
                  setUploadedFiles([]);
                  clearAllFilters();
                  setStatusMessage(null);
                  setErrorMessage(null);
                }}
                className="text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 transition"
              >
                Clear Data
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div className="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-800">
            {errorMessage}
          </div>
        )}

        {uploadedFiles.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {uploadedFiles.map((f, idx) => (
              <div
                key={`${f.name}_${idx}`}
                className="text-xs bg-slate-100 border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg"
              >
                <span className="font-bold">{f.name}</span> •{' '}
                <span className="font-semibold text-blue-900">{f.sourceType}</span> •{' '}
                <span>{f.rowsParsed} rows</span> •{' '}
                <span className="font-semibold">{f.driveStatus}</span>
                {f.driveUrl ? (
                  <>
                    {' '}
                    •{' '}
                    <a
                      href={f.driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 underline font-semibold"
                    >
                      Open in Drive
                    </a>
                  </>
                ) : null}{' '}
                ({f.uploadedAt})
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Filtered Projects
          </p>
          <p className="text-2xl font-black text-blue-950 mt-1">
            {metrics.totalProjects.toLocaleString()}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Original Subsidy
          </p>
          <p className="text-lg font-extrabold text-slate-900 mt-1">
            {formatPeso(metrics.totalOriginalSubsidy)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Project Cost
          </p>
          <p className="text-lg font-extrabold text-slate-900 mt-1">
            {formatPeso(metrics.totalProjectCost)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Functional (Y)
          </p>
          <p className="text-2xl font-black text-emerald-700 mt-1">
            {metrics.functionalCount.toLocaleString()}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Operational (Y)
          </p>
          <p className="text-2xl font-black text-amber-600 mt-1">
            {metrics.operationalCount.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Filters including Province & Municipality Dropdowns */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
            Filter Records
          </h3>
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-bold text-blue-900 hover:underline"
          >
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Export Dataset
            </label>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value as 'ALL' | 'RSSA' | 'RLIP');
                setSelectedProvince('ALL');
                setSelectedMunicipality('ALL');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Exports</option>
              <option value="RSSA">RSSA Extracted</option>
              <option value="RLIP">RLIP Archived</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Province
            </label>
            <select
              value={selectedProvince}
              onChange={(e) => handleProvinceChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Provinces</option>
              {provinceOptions.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              City / Municipality
            </label>
            <select
              value={selectedMunicipality}
              onChange={(e) => setSelectedMunicipality(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Cities / Municipalities</option>
              {municipalityOptions.map((muni) => (
                <option key={muni} value={muni}>
                  {muni}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Funding Year
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Years</option>
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Status
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Statuses</option>
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Search
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Code, title, LGU..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">
            Extracted Projects ({filteredRecords.length.toLocaleString()})
          </h3>
          {selectedProvince !== 'ALL' || selectedMunicipality !== 'ALL' ? (
            <span className="text-xs font-semibold text-blue-900">
              Scope: {selectedProvince === 'ALL' ? 'All Provinces' : selectedProvince}
              {selectedMunicipality !== 'ALL' ? ` • ${selectedMunicipality}` : ''}
            </span>
          ) : null}
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {records.length === 0
              ? 'Pag-upload og Subaybayan exported file (.xlsx / .csv) sa ibabaw aron makita ang extracted projects ug dashboard.'
              : 'Walay record nga ni-match sa napili nga filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold">
                <tr>
                  <th className="px-4 py-3 text-left">Source</th>
                  <th className="px-4 py-3 text-left">Project Code</th>
                  <th className="px-4 py-3 text-left">Program / Type</th>
                  <th className="px-4 py-3 text-left">Project Title</th>
                  <th className="px-4 py-3 text-left">Province</th>
                  <th className="px-4 py-3 text-left">City / Municipality</th>
                  <th className="px-4 py-3 text-left">Year</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Original Subsidy</th>
                  <th className="px-4 py-3 text-right">Total Project Cost</th>
                  <th className="px-4 py-3 text-center">Func / Op</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredRecords.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-bold text-blue-950 whitespace-nowrap">
                      {item.sourceType}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">
                      {item.projectCode || '-'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.program}</td>
                    <td className="px-4 py-3 min-w-[240px] font-medium">{item.projectTitle}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.province}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.municipality}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.fundingYear}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.status}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap font-semibold">
                      {formatPeso(item.originalSubsidy)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap font-semibold">
                      {formatPeso(item.totalProjectCost)}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      {item.isFunctional || '-'} / {item.isOperational || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
