'use client';

import React, { useEffect, useMemo, useState } from 'react';

export type TrackerRow = Record<string, string | number | unknown> & {
  _rowNumber?: number;
  _sheetName?: string;
};

export type ProvinceCode = 'ADN' | 'ADS' | 'PDI' | 'SDN' | 'SDS';

type LetterTemplateType = 'FALGU_STANDARD' | 'FALGU_FINDINGS' | 'GEF_BARANGAY' | 'MULTI_PROGRAM';

interface PdmuTrackerDashboardProps {
  assignedProvince?: string;
  focalUsername?: string;
  canSwitchProvince?: boolean;
  activeProvince?: ProvinceCode;
  onProvinceChange?: (province: ProvinceCode) => void;
}

const PROVINCE_OPTIONS: { code: ProvinceCode; label: string; fullName: string }[] = [
  { code: 'ADN', label: 'ADN', fullName: 'Agusan del Norte' },
  { code: 'ADS', label: 'ADS', fullName: 'Agusan del Sur' },
  { code: 'PDI', label: 'PDI', fullName: 'Province of Dinagat Islands' },
  { code: 'SDN', label: 'SDN', fullName: 'Surigao del Norte' },
  { code: 'SDS', label: 'SDS', fullName: 'Surigao del Sur' },
];

function toProvinceCode(raw?: string | null): ProvinceCode {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'adn' || val.includes('agusan del norte')) return 'ADN';
  if (val === 'ads' || val.includes('agusan del sur')) return 'ADS';
  if (val === 'pdi' || val.includes('dinagat')) return 'PDI';
  if (val === 'sds' || val.includes('surigao del sur')) return 'SDS';
  if (val === 'sdn' || val.includes('surigao del norte')) return 'SDN';
  return 'ADN';
}

function getProvinceFullName(code: ProvinceCode): string {
  return PROVINCE_OPTIONS.find((p) => p.code === code)?.fullName || code;
}

const DEFAULT_PROGRAM_TABS = [
  'RDP',
  'SBDP 2026',
  'SBDP 2025',
  'FALGU 2026',
  'FALGU 2025',
  'GEF 2026',
  'GEF 2025',
];

const EXPECTED_HEADERS = [
  'PROJECT CODE',
  'City/Municipality',
  'Project Name',
  'National Subsidy',
  'Contract Amount',
  'Disbursements',
  'Reverted Allocation',
  'Disbursement Percentage',
  'Status in Subaybayan',
  'Lacking Documents in SUBAYBAYAN PORTAL',
  'AIIF MONITORING',
  'Remarks',
  'COUNTERPART',
];

const CORE_COLUMN_COUNT = EXPECTED_HEADERS.length;

function normalizeKey(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const KEY_ALIASES: Record<string, string[]> = {
  'project code': [
    'project code',
    'project code id',
    'project id',
    'code',
    'id',
    'projectcode',
    'project_code',
    'col 0',
    'col0',
  ],
  'city/municipality': [
    'city municipality',
    'city/municipality',
    'municipality',
    'city',
    'lgu',
    'citymunicipality',
    'city_municipality',
    'col 1',
    'col1',
  ],
  'project name': [
    'project name',
    'project title',
    'title',
    'name of project',
    'project',
    'projectname',
    'project_name',
    'col 2',
    'col2',
  ],
  'national subsidy': [
    'national subsidy',
    'allocation',
    'subsidy',
    'amount',
    'fund allocation',
    'nationalsubsidy',
    'national_subsidy',
    'col 3',
    'col3',
  ],
  'contract amount': [
    'contract amount',
    'contract cost',
    'obligation',
    'contract amount obligation',
    'contractamount',
    'contract_amount',
  ],
  disbursements: [
    'disbursements',
    'disbursement',
    'financial accomplishment',
    'financial accomplishment 2',
  ],
  'status in subaybayan': [
    'status in subaybayan',
    'status',
    'project status',
    'implementation status',
    'subaybayan status',
    'statusinsubaybayan',
    'status_in_subaybayan',
  ],
  'lacking documents': [
    'lacking documents in subaybayan portal',
    'lacking documents',
    'lacking docs',
    'lacking',
    'findings',
    'pending requirements',
    'lackingdocuments',
    'lacking_documents',
  ],
  remarks: ['remarks', 'remark', 'notes', 'recommendation', 'recommendations'],
};

const CORE_FALLBACK_INDEX: Record<string, number> = {
  'project code': 0,
  'city/municipality': 1,
  'project name': 2,
  'national subsidy': 3,
  'contract amount': 4,
  disbursements: 5,
  'status in subaybayan': 8,
  'lacking documents': 9,
  remarks: 11,
};

function getVal(row: TrackerRow, keyMatch: string, headersList?: string[]): string {
  const targetNorm = normalizeKey(keyMatch);
  const fallbackIdx = CORE_FALLBACK_INDEX[targetNorm];

  // 1. Positional header lookup first (handles renamed core columns seamlessly)
  if (
    fallbackIdx !== undefined &&
    Array.isArray(headersList) &&
    headersList[fallbackIdx]
  ) {
    const byPosHeader = row[headersList[fallbackIdx]];
    if (
      byPosHeader !== undefined &&
      byPosHeader !== null &&
      String(byPosHeader).trim() !== ''
    ) {
      return String(byPosHeader).trim();
    }
  }

  const candidates = KEY_ALIASES[targetNorm] || [keyMatch];
  const entries = Object.entries(row).filter(
    ([k]) => !k.startsWith('_') && k !== 'Program / Sheet'
  );

  // 2. Exact alias match
  for (const cand of candidates) {
    const cNorm = normalizeKey(cand);
    const exact = entries.find(([k]) => normalizeKey(k) === cNorm);
    if (exact && exact[1] !== undefined && exact[1] !== null && String(exact[1]).trim() !== '') {
      return String(exact[1]).trim();
    }
  }

  // 3. Partial alias match
  for (const cand of candidates) {
    const cNorm = normalizeKey(cand);
    if (!cNorm) continue;
    const partial = entries.find(([k]) => {
      const kNorm = normalizeKey(k);
      return kNorm.includes(cNorm) || cNorm.includes(kNorm);
    });
    if (partial && partial[1] !== undefined && partial[1] !== null && String(partial[1]).trim() !== '') {
      return String(partial[1]).trim();
    }
  }

  // 4. Positional entry fallback
  if (fallbackIdx !== undefined && entries[fallbackIdx]) {
    const val = entries[fallbackIdx][1];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }

  return '';
}

function formatPeso(raw: string): string {
  const cleaned = String(raw || '').replace(/[₱,\s]/g, '');
  const num = Number(cleaned);
  if (!cleaned || isNaN(num)) return raw || 'Php 0.00';
  return `Php ${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function hasLackingDocs(row: TrackerRow, headersList?: string[]): boolean {
  const l = getVal(row, 'lacking documents', headersList).toLowerCase();
  return Boolean(l && l !== 'none' && l !== '-' && l !== '—' && l !== 'n/a' && l !== 'complete');
}

export default function PdmuTrackerDashboard({
  assignedProvince,
  focalUsername,
  canSwitchProvince = false,
  activeProvince,
  onProvinceChange,
}: PdmuTrackerDashboardProps) {
  const isLockedToProvince =
    !canSwitchProvince &&
    Boolean(assignedProvince && assignedProvince.toUpperCase() !== 'ALL');

  const [internalProvince, setInternalProvince] = useState<ProvinceCode>(() =>
    toProvinceCode(activeProvince || assignedProvince)
  );

  const currentProvince: ProvinceCode = isLockedToProvince
    ? toProvinceCode(assignedProvince)
    : activeProvince || internalProvince;

  function handleSelectProvince(nextCode: ProvinceCode) {
    if (isLockedToProvince) return;
    setInternalProvince(nextCode);
    onProvinceChange?.(nextCode);
    setSelectedProgram('ALL');
    setCityFilter('ALL');
    setStatusFilter('ALL');
    setStatusMsg('');
  }

  const [programTabs, setProgramTabs] = useState<string[]>(DEFAULT_PROGRAM_TABS);
  const [selectedProgram, setSelectedProgram] = useState<string>('ALL');
  const [activeSheetFromApi, setActiveSheetFromApi] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>(EXPECTED_HEADERS);
  const [rows, setRows] = useState<TrackerRow[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  // Filters
  const [cityFilter, setCityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [lackingOnly, setLackingOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Add/Edit Entry Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingRowNumber, setEditingRowNumber] = useState<number | null>(null);
  const [editingSheetName, setEditingSheetName] = useState<string>('');
  const [formData, setFormData] = useState<Record<string, string>>({});

  // Add Program Modal
  const [isAddProgramOpen, setIsAddProgramOpen] = useState<boolean>(false);
  const [newProgramName, setNewProgramName] = useState<string>('');

  // Add Column Modal
  const [isAddColumnOpen, setIsAddColumnOpen] = useState<boolean>(false);
  const [newColumnName, setNewColumnName] = useState<string>('');
  const [applyColumnToAll, setApplyColumnToAll] = useState<boolean>(true);
  const [columnTargetSheet, setColumnTargetSheet] = useState<string>('');

  // Rename Column Modal
  const [isRenameColumnOpen, setIsRenameColumnOpen] = useState<boolean>(false);
  const [renameOldName, setRenameOldName] = useState<string>('');
  const [renameNewName, setRenameNewName] = useState<string>('');
  const [renameApplyToAll, setRenameApplyToAll] = useState<boolean>(true);
  const [renameTargetSheet, setRenameTargetSheet] = useState<string>('');

  // Delete Column Modal
  const [isDeleteColumnOpen, setIsDeleteColumnOpen] = useState<boolean>(false);
  const [deleteColumnName, setDeleteColumnName] = useState<string>('');
  const [deleteColumnFromAll, setDeleteColumnFromAll] = useState<boolean>(true);
  const [deleteColumnTargetSheet, setDeleteColumnTargetSheet] = useState<string>('');

  // Reminder Letter Modal
  const [isLetterOpen, setIsLetterOpen] = useState<boolean>(false);
  const [letterTemplate, setLetterTemplate] = useState<LetterTemplateType>('FALGU_STANDARD');
  const [letterRows, setLetterRows] = useState<TrackerRow[]>([]);
  const [letterMeta, setLetterMeta] = useState({
    date: new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
    recipientName: 'HON. [MAYOR / PUNONG BARANGAY NAME]',
    recipientTitle: 'Municipal / City Mayor',
    lguName: '',
    province: `Province of ${getProvinceFullName(currentProvince)}`,
    thruLine: 'MLGOO / CLGOO [NAME]',
    thruOffice: 'DILG - [City/Municipality]',
    attnLine: 'Municipal Engineering Office\nMunicipal Planning and Development Office',
    programName:
      'FY 2024 Local Government Support Fund - Financial Assistance to Local Government Unit (LGSF-FALGU)',
    deadline: 'January 31, 2027',
    engineerName: 'Engr. [Assigned Engineer Name]',
    engineerContact: '09XX-XXX-XXXX',
    engineerEmail: 'dilg.caraga.engr@gmail.com',
    signatoryName: 'DOMINGO E. BULABOG',
    signatoryTitle: 'Provincial Director',
    letterOfFindingsDate: '[Date]',
  });

  useEffect(() => {
    setLetterMeta((prev) => ({
      ...prev,
      province: `Province of ${getProvinceFullName(currentProvince)}`,
    }));
  }, [currentProvince]);

  // Dynamic labels for the 7 primary table columns (reflects any renames in Google Sheets)
  const coreLabels = useMemo(
    () => ({
      projectCode: headers[0] || 'PROJECT CODE',
      city: headers[1] || 'City/Municipality',
      projectName: headers[2] || 'Project Name',
      subsidy: headers[3] || 'National Subsidy',
      status: headers[8] || 'Status in Subaybayan',
      lacking: headers[9] || 'Lacking Documents',
      remarks: headers[11] || 'Remarks',
    }),
    [headers]
  );

  // Custom columns added beyond the 13 core columns (Columns N+)
  const extraHeaders = useMemo(
    () => (headers.length > CORE_COLUMN_COUNT ? headers.slice(CORE_COLUMN_COUNT) : []),
    [headers]
  );

  async function fetchTracker(
    silent = false,
    targetProgram = selectedProgram,
    targetProvince: ProvinceCode = currentProvince
  ) {
    if (!silent) setIsLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams({
        sheet: targetProgram,
        province: targetProvince,
      });
      const endpoint = `/api/pdmu-tracker?${params.toString()}`;
      const res = await fetch(endpoint, { method: 'GET', cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `Failed to fetch (${res.status})`);
      }

      if (typeof data.sheetName === 'string') {
        setActiveSheetFromApi(data.sheetName);
      }

      if (Array.isArray(data.sheets) && data.sheets.length > 0) {
        const cleanSheets = data.sheets
          .map((s: unknown) => String(s ?? '').trim())
          .filter(Boolean);
        if (cleanSheets.length > 0) {
          setProgramTabs(cleanSheets);
        }
      }

      if (Array.isArray(data.headers) && data.headers.length > 0) {
        const cleanHeaders = data.headers
          .map((h: unknown) => String(h ?? '').trim())
          .filter((h: string) => h && h !== 'Program / Sheet');
        if (cleanHeaders.length > 0) {
          setHeaders(cleanHeaders);
        }
      }

      const loadedRows: TrackerRow[] = Array.isArray(data.rows)
        ? data.rows.map((r: TrackerRow) => ({
            ...r,
            _sheetName:
              r._sheetName ||
              (typeof r['Program / Sheet'] === 'string' ? r['Program / Sheet'] : '') ||
              (targetProgram !== 'ALL' ? targetProgram : data.sheetName || 'RDP'),
          }))
        : [];

      setRows(loadedRows);
      setLastSyncedAt(
        new Date().toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sync with Google Sheet.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useEffect(() => {
    setCityFilter('ALL');
    setStatusFilter('ALL');
    fetchTracker(false, selectedProgram, currentProvince);
    const interval = setInterval(() => {
      fetchTracker(true, selectedProgram, currentProvince);
    }, 30000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProgram, currentProvince]);

  const cities = useMemo(
    () =>
      Array.from(
        new Set(rows.map((r) => getVal(r, 'city/municipality', headers)).filter(Boolean))
      ).sort(),
    [rows, headers]
  );

  const statuses = useMemo(
    () =>
      Array.from(
        new Set(rows.map((r) => getVal(r, 'status in subaybayan', headers)).filter(Boolean))
      ).sort(),
    [rows, headers]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      const city = getVal(r, 'city/municipality', headers);
      const status = getVal(r, 'status in subaybayan', headers);
      if (cityFilter !== 'ALL' && city !== cityFilter) return false;
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (lackingOnly && !hasLackingDocs(r, headers)) return false;
      if (!q) return true;
      const matchesExtra = extraHeaders.some((eh) =>
        String(r[eh] ?? '').toLowerCase().includes(q)
      );
      return (
        matchesExtra ||
        getVal(r, 'project code', headers).toLowerCase().includes(q) ||
        getVal(r, 'project name', headers).toLowerCase().includes(q) ||
        String(r._sheetName || '').toLowerCase().includes(q) ||
        city.toLowerCase().includes(q) ||
        getVal(r, 'lacking documents', headers).toLowerCase().includes(q) ||
        getVal(r, 'remarks', headers).toLowerCase().includes(q)
      );
    });
  }, [rows, headers, extraHeaders, cityFilter, statusFilter, lackingOnly, searchQuery]);

  const summary = useMemo(() => {
    const total = filteredRows.length;
    const withLacking = filteredRows.filter((r) => hasLackingDocs(r, headers)).length;
    return { total, withLacking, complete: Math.max(0, total - withLacking) };
  }, [filteredRows, headers]);

  function openAddModal() {
    const empty: Record<string, string> = {};
    headers.forEach((h) => (empty[h] = ''));
    if (cityFilter !== 'ALL' && headers[1]) {
      empty[headers[1]] = cityFilter;
    }
    const targetSheet =
      selectedProgram !== 'ALL' ? selectedProgram : programTabs[0] || 'RDP';
    setFormData(empty);
    setEditingRowNumber(null);
    setEditingSheetName(targetSheet);
    setIsModalOpen(true);
  }

  function openEditModal(row: TrackerRow) {
    const draft: Record<string, string> = {};
    headers.forEach((h) => {
      draft[h] = row[h] !== undefined && row[h] !== null ? String(row[h]) : '';
    });
    setFormData(draft);
    setEditingRowNumber(Number(row._rowNumber || 0));
    setEditingSheetName(
      String(row._sheetName || (selectedProgram !== 'ALL' ? selectedProgram : programTabs[0] || 'RDP'))
    );
    setIsModalOpen(true);
  }

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const action = editingRowNumber ? 'update' : 'add';
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          province: currentProvince,
          rowNumber: editingRowNumber,
          sheetName: editingSheetName,
          record: formData,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to save entry to Google Sheet');
      }
      setStatusMsg(
        action === 'add'
          ? `New entry saved to ${currentProvince} (${editingSheetName}) in real time.`
          : `Row #${editingRowNumber} in ${currentProvince} (${editingSheetName}) updated in real time.`
      );
      setIsModalOpen(false);
      await fetchTracker(true, selectedProgram, currentProvince);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save error');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteEntry(row: TrackerRow) {
    const rowNumber = Number(row._rowNumber || 0);
    const targetSheet = String(
      row._sheetName || (selectedProgram !== 'ALL' ? selectedProgram : programTabs[0] || 'RDP')
    );
    const codeLabel = getVal(row, 'project code', headers) || `Row #${rowNumber}`;

    if (!rowNumber) {
      setErrorMsg('Cannot delete entry: missing row number.');
      return;
    }

    const confirmed = window.confirm(
      `Delete entry "${codeLabel}" (Row #${rowNumber}) from ${currentProvince} — ${targetSheet}?`
    );
    if (!confirmed) return;

    setIsSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          province: currentProvince,
          rowNumber,
          sheetName: targetSheet,
          record: row,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to delete entry from Google Sheet');
      }
      setStatusMsg(`Row #${rowNumber} deleted from ${currentProvince} — ${targetSheet} in real time.`);
      await fetchTracker(true, selectedProgram, currentProvince);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete error');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAddProgram(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newProgramName.trim();
    if (!cleaned) {
      setErrorMsg('Please enter a program / sheet name.');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'addSheet',
          province: currentProvince,
          sheetName: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to create new program sheet.');
      }

      if (Array.isArray(data.sheets) && data.sheets.length > 0) {
        setProgramTabs(data.sheets.map((s: unknown) => String(s ?? '').trim()).filter(Boolean));
      }
      setIsAddProgramOpen(false);
      setNewProgramName('');
      setSelectedProgram(cleaned);
      setStatusMsg(
        `New program tab "${cleaned}" created in ${getProvinceFullName(currentProvince)} Google Sheet.`
      );
      await fetchTracker(false, cleaned, currentProvince);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add program sheet.');
    } finally {
      setIsSaving(false);
    }
  }

  function openAddColumnModal() {
    setNewColumnName('');
    setApplyColumnToAll(selectedProgram === 'ALL');
    setColumnTargetSheet(
      selectedProgram !== 'ALL' ? selectedProgram : programTabs[0] || 'RDP'
    );
    setIsAddColumnOpen(true);
  }

  async function handleAddColumn(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newColumnName.trim();
    if (!cleaned) {
      setErrorMsg('Please enter a column name.');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'addColumn',
          province: currentProvince,
          columnName: cleaned,
          applyToAll: applyColumnToAll,
          sheetName: applyColumnToAll ? undefined : columnTargetSheet,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to add column to Google Sheet.');
      }

      setIsAddColumnOpen(false);
      setNewColumnName('');
      setStatusMsg(
        applyColumnToAll
          ? `Column "${cleaned}" added to all program tabs in ${getProvinceFullName(currentProvince)} Google Sheet.`
          : `Column "${cleaned}" added to "${columnTargetSheet}" in ${getProvinceFullName(currentProvince)} Google Sheet.`
      );
      await fetchTracker(false, selectedProgram, currentProvince);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add column.');
    } finally {
      setIsSaving(false);
    }
  }

  function openRenameColumnModal() {
    const firstHeader = headers[9] || headers[0] || '';
    setRenameOldName(firstHeader);
    setRenameNewName(firstHeader);
    setRenameApplyToAll(selectedProgram === 'ALL');
    setRenameTargetSheet(
      selectedProgram !== 'ALL' ? selectedProgram : programTabs[0] || 'RDP'
    );
    setIsRenameColumnOpen(true);
  }

  async function handleRenameColumn(e: React.FormEvent) {
    e.preventDefault();
    const oldName = renameOldName.trim();
    const newName = renameNewName.trim();
    if (!oldName || !newName) {
      setErrorMsg('Please select a column and enter its new header title.');
      return;
    }
    if (oldName === newName) {
      setErrorMsg('The new column title is identical to the current title.');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'renameColumn',
          province: currentProvince,
          oldColumnName: oldName,
          newColumnName: newName,
          applyToAll: renameApplyToAll,
          sheetName: renameApplyToAll ? undefined : renameTargetSheet,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to rename column in Google Sheet.');
      }

      setIsRenameColumnOpen(false);
      setStatusMsg(
        renameApplyToAll
          ? `Column "${oldName}" renamed to "${newName}" across all program tabs in ${getProvinceFullName(currentProvince)}.`
          : `Column "${oldName}" renamed to "${newName}" in "${renameTargetSheet}" (${getProvinceFullName(currentProvince)}).`
      );
      await fetchTracker(false, selectedProgram, currentProvince);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to rename column.');
    } finally {
      setIsSaving(false);
    }
  }

  function openDeleteColumnModal() {
    setDeleteColumnName(extraHeaders[0] || '');
    setDeleteColumnFromAll(selectedProgram === 'ALL');
    setDeleteColumnTargetSheet(
      selectedProgram !== 'ALL' ? selectedProgram : programTabs[0] || 'RDP'
    );
    setIsDeleteColumnOpen(true);
  }

  async function handleDeleteColumn(e: React.FormEvent) {
    e.preventDefault();
    const targetCol = deleteColumnName.trim();
    if (!targetCol) {
      setErrorMsg('Please select a custom column to delete.');
      return;
    }

    const scopeText = deleteColumnFromAll
      ? `ALL program tabs in ${getProvinceFullName(currentProvince)}`
      : `"${deleteColumnTargetSheet}" in ${getProvinceFullName(currentProvince)}`;

    const confirmed = window.confirm(
      `Permanently delete column "${targetCol}" (and its data) from ${scopeText}?`
    );
    if (!confirmed) return;

    setIsSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deleteColumn',
          province: currentProvince,
          columnName: targetCol,
          applyToAll: deleteColumnFromAll,
          sheetName: deleteColumnFromAll ? undefined : deleteColumnTargetSheet,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to delete column from Google Sheet.');
      }

      setIsDeleteColumnOpen(false);
      setDeleteColumnName('');
      setStatusMsg(
        deleteColumnFromAll
          ? `Column "${targetCol}" deleted from all program tabs in ${getProvinceFullName(currentProvince)} Google Sheet.`
          : `Column "${targetCol}" deleted from "${deleteColumnTargetSheet}" in ${getProvinceFullName(currentProvince)} Google Sheet.`
      );
      await fetchTracker(false, selectedProgram, currentProvince);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete column.');
    } finally {
      setIsSaving(false);
    }
  }

  function openLetterModal(targetRows: TrackerRow[], template: LetterTemplateType) {
    const firstCity = targetRows[0] ? getVal(targetRows[0], 'city/municipality', headers) : '';
    const activeProg =
      targetRows[0]?._sheetName || (selectedProgram !== 'ALL' ? selectedProgram : '');
    setLetterRows(targetRows);
    setLetterTemplate(template);
    setLetterMeta((prev) => ({
      ...prev,
      province: `Province of ${getProvinceFullName(currentProvince)}`,
      lguName: firstCity
        ? `Municipality of ${firstCity.replace(/^Municipality of\s+/i, '')}`
        : prev.lguName,
      thruOffice: firstCity ? `DILG - ${firstCity}` : prev.thruOffice,
      recipientTitle:
        template === 'GEF_BARANGAY' ? 'Punong Barangay' : 'Municipal / City Mayor',
      programName: activeProg
        ? `${activeProg} — DILG Monitoring & Follow-Up`
        : template === 'GEF_BARANGAY'
        ? 'FY 2023 Local Government Support Fund - Growth Equity Fund'
        : template === 'FALGU_FINDINGS'
        ? 'LGSF-FALGU FY 2023'
        : template === 'MULTI_PROGRAM'
        ? 'Various Programs Monitored by the Department'
        : 'FY 2024 Local Government Support Fund - Financial Assistance to Local Government Unit (LGSF-FALGU)',
    }));
    setIsLetterOpen(true);
  }

  const generatedLetterText = useMemo(() => {
    const lastWord =
      letterMeta.recipientName
        .replace(/^HON\.\s*/i, '')
        .trim()
        .split(/\s+/)
        .slice(-1)[0] || '';
    const salutation =
      letterTemplate === 'GEF_BARANGAY' ? `Dear PB ${lastWord}:` : `Dear Mayor ${lastWord}:`;

    if (letterTemplate === 'MULTI_PROGRAM') {
      const programBlocks = letterRows
        .map((r, idx) => {
          const prog =
            getVal(r, 'project name', headers) ||
            String(r._sheetName || `Program / Project #${idx + 1}`);
          const status = getVal(r, 'status in subaybayan', headers) || 'Pending Review';
          const lacking = getVal(r, 'lacking documents', headers) || 'None';
          const remarks = getVal(r, 'remarks', headers) || 'For compliance and regular updating.';
          return [
            `${idx + 1}. Program / Item: ${prog}`,
            `   Status / Rating: ${status}`,
            `   Pending Requirements / Areas for Attention: ${lacking}`,
            `   Remarks: ${remarks}`,
          ].join('\n');
        })
        .join('\n\n');

      return `${letterMeta.date}

${letterMeta.recipientName}
${letterMeta.recipientTitle}
${letterMeta.lguName}
${letterMeta.province}

${salutation}

This pertains to the various programs implemented by your LGU and monitored by the Department.

As part of our continuing monitoring and assessment, we have reviewed your LGU's current compliance status and identified areas requiring timely attention as of ${letterMeta.date}:

${programBlocks}

In view of the foregoing, we respectfully request your assistance in facilitating the completion and submission of the outstanding requirements on or before ${letterMeta.deadline}, as well as ensuring regular updating of relevant program records.

Should your concerned personnel need technical guidance or clarification, they may coordinate with ${letterMeta.engineerName} (${letterMeta.engineerContact} / ${letterMeta.engineerEmail}).

Thank you.

Very truly yours,

${letterMeta.signatoryName}
${letterMeta.signatoryTitle}`;
    }

    if (letterTemplate === 'FALGU_FINDINGS') {
      const details = letterRows
        .map((r) =>
          [
            `Project Title: ${getVal(r, 'project name', headers)}`,
            `Allocation: ${formatPeso(getVal(r, 'national subsidy', headers))}`,
            `Contract Cost: ${formatPeso(getVal(r, 'contract amount', headers))}`,
            `Disbursement: ${formatPeso(getVal(r, 'disbursements', headers))}`,
            `Status (Actual): ${getVal(r, 'status in subaybayan', headers)}`,
            `FINDINGS / LACKING DOCUMENTS:\n${getVal(r, 'lacking documents', headers) || '-'}`,
            `REMARKS / RECOMMENDATIONS:\n${getVal(r, 'remarks', headers) || '-'}`,
          ].join('\n')
        )
        .join('\n\n----------------------------------------\n\n');

      return `${letterMeta.date}

${letterMeta.recipientName}
${letterMeta.recipientTitle}
${letterMeta.lguName}
${letterMeta.province}

Thru: ${letterMeta.thruLine}
      ${letterMeta.thruOffice}

Subject: FOLLOW-UP LETTER ON SUBMISSION OF LACKING DOCUMENTS AND TO FAST-TRACK PROJECT IMPLEMENTATION

${salutation}

We hope this letter finds you well.

This is to respectfully remind your office to submit the lacking documents and provide an update on the implementation as stated in the Letter of Findings dated ${letterMeta.letterOfFindingsDate}, based on the monitoring and evaluation conducted for the ${letterMeta.programName} projects implemented by your LGU. Please see the details below:

${details}

We kindly request that you provide the necessary updates and ensure the submission of the required documents on or before ${letterMeta.deadline}. Delays in submission may affect your compliance with reporting requirements.

Should you have any concerns or require further clarification, please do not hesitate to coordinate with our office through ${letterMeta.engineerName} on ${letterMeta.engineerContact} or via email at ${letterMeta.engineerEmail}.

Thank you and best regards.

Truly yours,

${letterMeta.signatoryName}
${letterMeta.signatoryTitle}`;
    }

    const projectLines = letterRows
      .map((r, i) => {
        const title = getVal(r, 'project name', headers) || 'N/A';
        const alloc = formatPeso(getVal(r, 'national subsidy', headers));
        const status = getVal(r, 'status in subaybayan', headers) || 'N/A';
        const lacking = getVal(r, 'lacking documents', headers) || 'None specified';
        return `${i + 1}. Project Title: ${title}\n   Allocation: ${alloc}\n   Project Status: ${status}\n   Lacking Documentary Requirements:\n   ${lacking}`;
      })
      .join('\n\n');

    return `${letterMeta.date}

${letterMeta.recipientName}
${letterMeta.recipientTitle}
${letterMeta.lguName}
${letterMeta.province}

Thru: ${letterMeta.thruLine}
      ${letterMeta.thruOffice}

Attn: ${letterMeta.attnLine}

${salutation}

We hope this letter finds you well.

This pertains to the implementation of the ${letterMeta.programName}:

${projectLines}

The documents listed above will be used for the monitoring and evaluation of the project to ensure it is implemented effectively and in accordance with national standards.

In line with this, we kindly request your office to submit the necessary documents, along with a commitment letter addressing the submission of the remaining documents not later than ${letterMeta.deadline}.

For any concerns or clarifications, please contact ${letterMeta.engineerName} at ${letterMeta.engineerContact} or via email at ${letterMeta.engineerEmail}.

Thank you and best regards.

Truly yours,

${letterMeta.signatoryName}
${letterMeta.signatoryTitle}`;
  }, [letterMeta, letterRows, letterTemplate, headers]);

  function handleCopyLetter() {
    navigator.clipboard.writeText(generatedLetterText);
    setStatusMsg('Reminder letter copied to clipboard.');
  }

  const totalTableCols = (selectedProgram === 'ALL' ? 9 : 8) + extraHeaders.length;

  return (
    <div className="space-y-6 text-slate-900">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-slate-200 border-t-4 border-t-[#061534] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block rounded-full bg-[#061534] px-3 py-1 text-xs font-semibold text-amber-300">
                PDMU MONITORING &amp; FOLLOW-UP TRACKER
              </span>
              <span className="inline-block rounded-full bg-amber-100 border border-amber-300 px-3 py-1 text-xs font-bold text-[#061534]">
                Workspace: {currentProvince} — {getProvinceFullName(currentProvince)}
              </span>
              <span className="inline-block rounded-full bg-slate-100 border border-slate-300 px-3 py-1 text-xs font-bold text-slate-800">
                Program: {selectedProgram === 'ALL' ? 'All Programs' : selectedProgram}
              </span>
              {activeSheetFromApi && (
                <span className="inline-block rounded-full bg-slate-100 border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-800">
                  Source Sheet: {activeSheetFromApi}
                </span>
              )}
              {focalUsername && (
                <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
                  User: {focalUsername}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-bold text-[#061534]">
              Two-Way Google Sheet Sync &amp; Reminder Letter Generator
            </h2>
            <p className="text-sm text-slate-700">
              Entries, programs, and column headers sync directly with the{' '}
              <span className="font-semibold text-[#061534]">
                {getProvinceFullName(currentProvince)}
              </span>{' '}
              Google Sheet in real time.
              {lastSyncedAt && (
                <span className="ml-2 text-xs font-medium text-slate-600">
                  Last synced: {lastSyncedAt}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddModal}
              className="rounded-xl bg-[#061534] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d2558] cursor-pointer"
            >
              + Add Entry
            </button>
            <button
              type="button"
              onClick={() => {
                setNewProgramName('');
                setIsAddProgramOpen(true);
              }}
              className="rounded-xl border border-[#061534] bg-white px-3.5 py-2 text-sm font-semibold text-[#061534] hover:bg-slate-50 cursor-pointer"
            >
              + Add Program
            </button>
            <button
              type="button"
              onClick={openAddColumnModal}
              className="rounded-xl border border-[#061534] bg-white px-3.5 py-2 text-sm font-semibold text-[#061534] hover:bg-slate-50 cursor-pointer"
            >
              + Add Column
            </button>
            <button
              type="button"
              disabled={headers.length === 0 || isSaving}
              onClick={openRenameColumnModal}
              className="rounded-xl border border-slate-400 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              Rename Column
            </button>
            <button
              type="button"
              disabled={extraHeaders.length === 0 || isSaving}
              onClick={openDeleteColumnModal}
              title={
                extraHeaders.length === 0
                  ? 'No custom columns available to delete (core columns are protected)'
                  : 'Delete a custom column from Google Sheet'
              }
              className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              &minus; Delete Column
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => fetchTracker(false, selectedProgram, currentProvince)}
              className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-semibold text-[#061534] hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? 'Syncing...' : 'Sync Now'}
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={() => openLetterModal(filteredRows, 'FALGU_STANDARD')}
              className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              Generate LGU Letter ({filteredRows.length})
            </button>
          </div>
        </div>

        {/* Admin / Regional Province Switcher + Dropdown */}
        {canSwitchProvince && (
          <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 mr-1">
              Province Workspace:
            </span>
            {PROVINCE_OPTIONS.map((prov) => (
              <button
                key={prov.code}
                type="button"
                onClick={() => handleSelectProvince(prov.code)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  currentProvince === prov.code
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                {prov.label} — {prov.fullName}
              </button>
            ))}

            <div className="ml-auto flex items-center gap-2">
              <label
                htmlFor="province-workspace-dropdown"
                className="text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Select Province:
              </label>
              <select
                id="province-workspace-dropdown"
                value={currentProvince}
                onChange={(e) => handleSelectProvince(e.target.value as ProvinceCode)}
                className="rounded-lg border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-bold text-[#061534] focus:border-[#061534] focus:outline-none cursor-pointer"
              >
                {PROVINCE_OPTIONS.map((prov) => (
                  <option key={prov.code} value={prov.code} className="text-slate-900 bg-white">
                    {prov.label} — {prov.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Program / Sheet Tab Switcher + Dropdown */}
        <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600 mr-1">
            Program Tabs:
          </span>
          <button
            type="button"
            onClick={() => setSelectedProgram('ALL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              selectedProgram === 'ALL'
                ? 'bg-[#061534] text-amber-300'
                : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
            }`}
          >
            All Programs
          </button>
          {programTabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSelectedProgram(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                selectedProgram === tab
                  ? 'bg-[#061534] text-amber-300'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-2">
            <label
              htmlFor="program-sheet-dropdown"
              className="text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              Select Program:
            </label>
            <select
              id="program-sheet-dropdown"
              value={selectedProgram}
              onChange={(e) => setSelectedProgram(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#061534] focus:border-[#061534] focus:outline-none cursor-pointer"
            >
              <option value="ALL" className="text-slate-900 bg-white">
                All Programs
              </option>
              {programTabs.map((tab) => (
                <option key={tab} value={tab} className="text-slate-900 bg-white">
                  {tab}
                </option>
              ))}
            </select>
          </div>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-800">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-[#061534] bg-white p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-600">Total Projects</div>
          <div className="mt-1 text-2xl font-bold text-[#061534]">
            {isLoading ? 'Loading...' : summary.total}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 bg-white p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-600">
            With Lacking Documents
          </div>
          <div className="mt-1 text-2xl font-bold text-rose-700">
            {isLoading ? 'Loading...' : summary.withLacking}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-600">
            Complete / No Lacking
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">
            {isLoading ? 'Loading...' : summary.complete}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#061534] focus:outline-none"
          >
            <option value="ALL" className="text-slate-900 bg-white">
              All Cities / Municipalities
            </option>
            {cities.map((c) => (
              <option key={c} value={c} className="text-slate-900 bg-white">
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#061534] focus:outline-none"
          >
            <option value="ALL" className="text-slate-900 bg-white">
              All Statuses
            </option>
            {statuses.map((s) => (
              <option key={s} value={s} className="text-slate-900 bg-white">
                {s}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search code, project, program, docs..."
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:border-[#061534] focus:outline-none"
          />

          <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={lackingOnly}
              onChange={(e) => setLackingOnly(e.target.checked)}
              className="accent-[#061534]"
            />
            <span>Show Lacking Docs Only</span>
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs text-slate-900">
            <thead className="bg-[#061534] font-semibold uppercase text-amber-300">
              <tr>
                {selectedProgram === 'ALL' && <th className="px-3 py-2.5">Program</th>}
                <th className="px-3 py-2.5">{coreLabels.projectCode}</th>
                <th className="px-3 py-2.5">{coreLabels.city}</th>
                <th className="px-3 py-2.5">{coreLabels.projectName}</th>
                <th className="px-3 py-2.5">{coreLabels.subsidy}</th>
                <th className="px-3 py-2.5">{coreLabels.status}</th>
                <th className="px-3 py-2.5">{coreLabels.lacking}</th>
                <th className="px-3 py-2.5">{coreLabels.remarks}</th>
                {extraHeaders.map((col) => (
                  <th key={col} className="px-3 py-2.5 whitespace-nowrap">
                    {col}
                  </th>
                ))}
                <th className="px-3 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white text-slate-900">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={totalTableCols}
                    className="px-3 py-8 text-center font-medium text-[#061534]"
                  >
                    Fetching live tracker data from {getProvinceFullName(currentProvince)} Google Sheet...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={totalTableCols}
                    className="px-3 py-6 text-center font-medium text-slate-700"
                  >
                    No tracker entries found. Click &quot;+ Add Entry&quot; or adjust filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => (
                  <tr
                    key={`${row._sheetName || 'row'}-${row._rowNumber || idx}`}
                    className="hover:bg-amber-50/50"
                  >
                    {selectedProgram === 'ALL' && (
                      <td className="px-3 py-2.5 font-bold text-[#061534] whitespace-nowrap">
                        {row._sheetName || '—'}
                      </td>
                    )}
                    <td className="px-3 py-2.5 font-semibold text-[#061534] whitespace-nowrap">
                      {getVal(row, 'project code', headers) || '—'}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {getVal(row, 'city/municipality', headers) || '—'}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">
                      {getVal(row, 'project name', headers) || '—'}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {getVal(row, 'national subsidy', headers) || '—'}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {getVal(row, 'status in subaybayan', headers) || '—'}
                    </td>
                    <td className="whitespace-pre-line px-3 py-2.5 font-semibold text-rose-700">
                      {getVal(row, 'lacking documents', headers) || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-800">
                      {getVal(row, 'remarks', headers) || '—'}
                    </td>
                    {extraHeaders.map((col) => (
                      <td key={col} className="px-3 py-2.5 text-slate-800 whitespace-pre-line">
                        {row[col] !== undefined && row[col] !== null && String(row[col]).trim() !== ''
                          ? String(row[col])
                          : '—'}
                      </td>
                    ))}
                    <td className="space-x-2 whitespace-nowrap px-3 py-2.5 font-semibold">
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        className="text-[#061534] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openLetterModal([row], 'FALGU_STANDARD')}
                        className="text-amber-700 hover:underline cursor-pointer"
                      >
                        Letter
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleDeleteEntry(row)}
                        className="text-rose-700 hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Program / Sheet Modal */}
      {isAddProgramOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 text-slate-900 shadow-xl">
            <h3 className="text-lg font-bold text-[#061534]">
              Add New Program / Sheet — {currentProvince}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              This will automatically create a new formatted tab in the{' '}
              <strong>{getProvinceFullName(currentProvince)}</strong> Google Sheet.
            </p>
            <form onSubmit={handleAddProgram} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Program / Sheet Tab Name
                </label>
                <input
                  type="text"
                  required
                  value={newProgramName}
                  onChange={(e) => setNewProgramName(e.target.value)}
                  placeholder="e.g., SBDP 2027, FALGU 2027, RLIP 2026"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddProgramOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-[#061534] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Creating Tab...' : 'Create Program Tab'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Column Modal */}
      {isAddColumnOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 text-slate-900 shadow-xl">
            <h3 className="text-lg font-bold text-[#061534]">
              Add New Column — {currentProvince}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Adds a new header to Row 2 in Google Sheets and automatically displays it in the
              table and Add/Edit Entry form.
            </p>
            <form onSubmit={handleAddColumn} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Column Header Name
                </label>
                <input
                  type="text"
                  required
                  value={newColumnName}
                  onChange={(e) => setNewColumnName(e.target.value)}
                  placeholder="e.g., Target Completion Date, Assigned Engineer"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyColumnToAll}
                  onChange={(e) => setApplyColumnToAll(e.target.checked)}
                  className="accent-[#061534]"
                />
                <span>Apply to all program tabs in {currentProvince}</span>
              </label>

              {!applyColumnToAll && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-800">
                    Target Program / Sheet
                  </label>
                  <select
                    value={columnTargetSheet}
                    onChange={(e) => setColumnTargetSheet(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  >
                    {programTabs.map((tab) => (
                      <option key={tab} value={tab}>
                        {tab}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddColumnOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-[#061534] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Adding Column...' : 'Add Column to Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename Column Modal */}
      {isRenameColumnOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 text-slate-900 shadow-xl">
            <h3 className="text-lg font-bold text-[#061534]">
              Rename Column Header — {currentProvince}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Updates the column title in Row 2 of the{' '}
              <strong>{getProvinceFullName(currentProvince)}</strong> Google Sheet and reflects
              immediately in the web table and Add/Edit form.
            </p>
            <form onSubmit={handleRenameColumn} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Select Column to Rename
                </label>
                <select
                  required
                  value={renameOldName}
                  onChange={(e) => {
                    setRenameOldName(e.target.value);
                    setRenameNewName(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#061534] focus:outline-none"
                >
                  {headers.map((col, idx) => (
                    <option key={`${col}-${idx}`} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  New Column Header Title
                </label>
                <input
                  type="text"
                  required
                  value={renameNewName}
                  onChange={(e) => setRenameNewName(e.target.value)}
                  placeholder="Enter new column header title"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={renameApplyToAll}
                  onChange={(e) => setRenameApplyToAll(e.target.checked)}
                  className="accent-[#061534]"
                />
                <span>Rename across all program tabs in {currentProvince}</span>
              </label>

              {!renameApplyToAll && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-800">
                    Target Program / Sheet
                  </label>
                  <select
                    value={renameTargetSheet}
                    onChange={(e) => setRenameTargetSheet(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  >
                    {programTabs.map((tab) => (
                      <option key={tab} value={tab}>
                        {tab}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRenameColumnOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !renameOldName || !renameNewName.trim()}
                  className="rounded-lg bg-[#061534] hover:bg-[#0d2558] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Renaming...' : 'Save New Header Title'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Custom Column Modal */}
      {isDeleteColumnOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 text-slate-900 shadow-xl">
            <h3 className="text-lg font-bold text-rose-700">
              Delete Custom Column — {currentProvince}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Removes a custom column and its values from the{' '}
              <strong>{getProvinceFullName(currentProvince)}</strong> Google Sheet. Core
              tracker columns are protected and cannot be deleted.
            </p>
            <form onSubmit={handleDeleteColumn} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Select Custom Column to Delete
                </label>
                <select
                  required
                  value={deleteColumnName}
                  onChange={(e) => setDeleteColumnName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-rose-600 focus:outline-none"
                >
                  {extraHeaders.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteColumnFromAll}
                  onChange={(e) => setDeleteColumnFromAll(e.target.checked)}
                  className="accent-rose-600"
                />
                <span>Delete from all program tabs in {currentProvince}</span>
              </label>

              {!deleteColumnFromAll && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-800">
                    Target Program / Sheet
                  </label>
                  <select
                    value={deleteColumnTargetSheet}
                    onChange={(e) => setDeleteColumnTargetSheet(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  >
                    {programTabs.map((tab) => (
                      <option key={tab} value={tab}>
                        {tab}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDeleteColumnOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !deleteColumnName}
                  className="rounded-lg bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Deleting Column...' : 'Delete Column'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 text-slate-900 shadow-xl">
            <h3 className="text-lg font-bold text-[#061534]">
              {editingRowNumber
                ? `Edit Entry — ${currentProvince} / ${editingSheetName} (Row #${editingRowNumber})`
                : `Add New Tracker Entry — ${currentProvince} / ${editingSheetName}`}
            </h3>
            <form onSubmit={handleSaveEntry} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Target Program / Sheet
                </label>
                <select
                  value={editingSheetName}
                  onChange={(e) => setEditingSheetName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                >
                  {programTabs.map((tab) => (
                    <option key={tab} value={tab}>
                      {tab}
                    </option>
                  ))}
                </select>
              </div>
              {headers.map((header, idx) => (
                <div
                  key={`${header}-${idx}`}
                  className={
                    idx === 2 ||
                    idx === 9 ||
                    idx === 11 ||
                    normalizeKey(header).includes('lacking') ||
                    normalizeKey(header).includes('name') ||
                    normalizeKey(header).includes('remarks')
                      ? 'sm:col-span-2'
                      : ''
                  }
                >
                  <label className="mb-1 block text-xs font-bold text-slate-800">{header}</label>
                  {idx === 9 ||
                  idx === 11 ||
                  normalizeKey(header).includes('lacking') ||
                  normalizeKey(header).includes('remarks') ? (
                    <textarea
                      rows={3}
                      value={formData[header] || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, [header]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  ) : (
                    <input
                      type="text"
                      value={formData[header] || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, [header]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  )}
                </div>
              ))}
              <div className="mt-4 flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-[#061534] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Saving to Sheet...' : 'Save to Google Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reminder Letter Generator Modal */}
      {isLetterOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-6 text-slate-900 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#061534]">Reminder Letter Generator</h3>
              <button
                type="button"
                onClick={() => setIsLetterOpen(false)}
                className="text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Template (Per Program)
                </label>
                <select
                  value={letterTemplate}
                  onChange={(e) => setLetterTemplate(e.target.value as LetterTemplateType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="FALGU_STANDARD">LGSF-FALGU Standard / Multiple Projects</option>
                  <option value="FALGU_FINDINGS">LGSF-FALGU Follow-up (Findings)</option>
                  <option value="GEF_BARANGAY">LGSF-GEF (Barangay Level)</option>
                  <option value="MULTI_PROGRAM">Multi-Program Compliance (MLGU)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Recipient Name
                </label>
                <input
                  value={letterMeta.recipientName}
                  onChange={(e) =>
                    setLetterMeta((p) => ({ ...p, recipientName: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Submission Deadline
                </label>
                <input
                  value={letterMeta.deadline}
                  onChange={(e) => setLetterMeta((p) => ({ ...p, deadline: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Assigned Engineer
                </label>
                <input
                  value={letterMeta.engineerName}
                  onChange={(e) =>
                    setLetterMeta((p) => ({ ...p, engineerName: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  Engineer Contact
                </label>
                <input
                  value={letterMeta.engineerContact}
                  onChange={(e) =>
                    setLetterMeta((p) => ({ ...p, engineerContact: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">Signatory</label>
                <input
                  value={letterMeta.signatoryName}
                  onChange={(e) =>
                    setLetterMeta((p) => ({ ...p, signatoryName: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-bold text-slate-800">
                Generated Letter Preview
              </label>
              <textarea
                readOnly
                rows={16}
                value={generatedLetterText}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-4 font-mono text-xs text-slate-900"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyLetter}
                className="rounded-lg bg-[#061534] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d2558] cursor-pointer"
              >
                Copy Letter
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
