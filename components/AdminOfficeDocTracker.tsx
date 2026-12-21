'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';

type DocRow = Record<string, string | number | unknown> & {
  _rowNumber?: number;
  _sheetName?: string;
};

type ViewMode = 'compact' | 'full';
type SortOrder = 'newest' | 'oldest' | 'sheet';

interface ToastNotice {
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AdminOfficeDocTrackerProps {
  adminUsername?: string;
}

const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_FULL_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DMS_DOC_TYPE_PRESETS = [
  'Memorandum',
  'Letter',
  'Endorsement Letter',
  'Indorsement',
  'Transmittal Letter',
  'Transmittal',
  'Reply Letter',
  'Response Letter',
  'Advisory',
  'Organizational Structure',
];

const INTERNAL_DOC_TYPE_PRESETS = [
  'Letter',
  'Memorandum',
  'Advisory',
  'Office Order',
  'Regional Order',
  'Notice of Meeting',
  'Activity Design',
  'Post-Activity Report',
  'Report',
  'Letter/Report',
  'Program of Works',
  'Detailed Engineering Design',
  'Site Development Plan',
  'Market Analysis',
  'Request to Download Funds',
  'Documentary Requirements',
  'Certificate of Appearance',
  'Certification',
  'Certification of Travel Completed',
  'Certification of Expenses not Requiring Receipts',
  'Itinerary of Travel',
  'Travel Order',
  'DTR',
  'CTO',
  'IPCR',
  'MMIA',
  'PDS',
  'SALN',
  'Payroll',
  'PAR',
  'Rating',
  'CPD',
];

const ACTION_NEEDED_PRESETS = [
  'For Appropriate Action',
  'For Filing',
  'For Info/For Guidance',
  'For Participation',
  'For Compliance',
  'For Review & Signature',
];

const OUTGOING_MODE_PRESETS = [
  'Released via DMS',
  'Released via Email',
  'Hand-Carried / Hard Copy',
  'Courier / LBC',
  'No DMS / Internal',
  'For Filing',
];

const DMS_STATUS_PRESETS = ['Ongoing', 'For Signature', 'Completed'];
const INTERNAL_STATUS_PRESETS = [
  'For Review & Approval',
  "For ARD's Signature",
  'Signed',
  'For Releasing',
  'RELEASED',
  'CANCELLED',
];
const DEADLINE_STATUS_PRESETS = ['Ongoing', 'Due Soon', 'Completed'];

function isUrl(val: string): boolean {
  return /^https?:\/\/\S+$/i.test(val.trim());
}

function escapeCsvCell(val: string): string {
  const s = String(val ?? '');
  if (s.includes('"') || s.includes(',') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function getFriendlyTabLabel(rawName: string): { short: string; sub?: string } {
  const u = rawName.toUpperCase();
  if (u.includes('JANU')) return { short: 'Q1 • Jan–Mar', sub: 'DMS Log' };
  if (u.includes('APRI')) return { short: 'Q2 • Apr–Jun', sub: 'DMS Log' };
  if (u.includes('JULY')) return { short: 'Q3 • Jul–Sep', sub: 'DMS Log' };
  if (u.includes('OCTO')) return { short: 'Q4 • Oct–Dec', sub: 'DMS Log' };
  if (u.includes('OTHER DOCS')) return { short: 'No-DMS / Internal', sub: 'Other Docs' };
  if (u.includes('DEADLINE')) return { short: 'Deadlines', sub: 'Monitoring' };
  return { short: rawName };
}

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toIsoDate(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';

  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (slash) {
    const year = slash[3].length === 2 ? `20${slash[3]}` : slash[3];
    return `${year}-${slash[1].padStart(2, '0')}-${slash[2].padStart(2, '0')}`;
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return '';
}

function formatShortDate(raw: string): string {
  const iso = toIsoDate(raw);
  if (!iso) return raw || '—';
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d || m < 1 || m > 12) return raw;
  return `${MONTH_LABELS[m - 1]} ${d}, ${y}`;
}

function parseMonthIndex(raw: string): number | null {
  const iso = toIsoDate(raw);
  if (!iso) return null;
  const m = parseInt(iso.split('-')[1], 10) - 1;
  return m >= 0 && m <= 11 ? m : null;
}

function parseDateTimestamp(raw: string): number {
  const iso = toIsoDate(raw);
  if (!iso) return 0;
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return Date.UTC(y, m - 1, d);
}

function isDoneStatus(statusVal: string): boolean {
  const s = statusVal.trim().toLowerCase();
  return s.includes('complet') || s.includes('releas') || s === 'done' || s === 'signed';
}

function isCancelledStatus(statusVal: string): boolean {
  return statusVal.trim().toLowerCase().includes('cancel');
}

function isUrgentStatus(statusVal: string): boolean {
  const s = statusVal.trim().toLowerCase();
  return s.includes('due') || s.includes('urgent') || s.includes('overdue');
}

function getStatusBadgeClass(statusVal: string): string {
  const s = statusVal.trim().toLowerCase();
  if (!s) return 'bg-slate-100 text-slate-600 border-slate-200';
  if (s.includes('cancel')) {
    return 'bg-slate-200 text-slate-700 border-slate-300 line-through';
  }
  if (s.includes('complet') || s.includes('releas') || s === 'done') {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
  if (s === 'signed') {
    return 'bg-teal-50 text-teal-800 border-teal-200';
  }
  if (s.includes('due') || s.includes('urgent') || s.includes('overdue')) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (s.includes('signature') || s.includes('approval') || s.includes('review')) {
    return 'bg-indigo-50 text-indigo-800 border-indigo-200';
  }
  if (s.includes('for releasing')) {
    return 'bg-sky-50 text-sky-800 border-sky-200';
  }
  if (s.includes('ongoing') || s.includes('pending')) {
    return 'bg-amber-50 text-amber-900 border-amber-200';
  }
  return 'bg-blue-50 text-blue-900 border-blue-200';
}

function getSectionTone(header: string): 'incoming' | 'action' | 'outgoing' | 'default' {
  const upper = header.toUpperCase();
  if (upper.startsWith('INCOMING —')) return 'incoming';
  if (upper.startsWith('FOR ACTION —')) return 'action';
  if (upper.startsWith('OUTGOING —')) return 'outgoing';
  return 'default';
}

function stripGroupPrefix(header: string): string {
  return header.replace(/^(INCOMING|FOR ACTION|OUTGOING)\s*—\s*/i, '').trim();
}

function uniqueSorted(values: string[]): string[] {
  const seen = new Map<string, string>();
  values.forEach((v) => {
    const clean = String(v || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  });
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | 'ellipsis')[] = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

interface SmartSelectProps {
  value: string;
  options: string[];
  placeholder: string;
  onChange: (val: string) => void;
}

function SmartSelect({ value, options, placeholder, onChange }: SmartSelectProps) {
  const normalizedOptions = useMemo(() => {
    const list = [...options];
    const trimmed = value.trim();
    if (trimmed && !list.some((o) => o.toLowerCase() === trimmed.toLowerCase())) {
      list.unshift(trimmed);
    }
    return list;
  }, [options, value]);

  const [customMode, setCustomMode] = useState(false);

  return (
    <div className="space-y-1.5">
      <select
        value={customMode ? '__CUSTOM__' : value}
        onChange={(e) => {
          if (e.target.value === '__CUSTOM__') {
            setCustomMode(true);
          } else {
            setCustomMode(false);
            onChange(e.target.value);
          }
        }}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none focus:ring-2 focus:ring-[#061534]/10"
      >
        <option value="">{placeholder}</option>
        {normalizedOptions.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
        <option value="__CUSTOM__">+ Other (type manually)...</option>
      </select>
      {customMode && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type custom value..."
          autoFocus
          className="w-full rounded-xl border border-amber-400 bg-amber-50/40 px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none"
        />
      )}
    </div>
  );
}

export default function AdminOfficeDocTracker({
  adminUsername,
}: AdminOfficeDocTrackerProps) {
  const [sheets, setSheets] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [activeSheetName, setActiveSheetName] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<DocRow[]>([]);
  const [mode, setMode] = useState<'csv' | 'apps_script'>('csv');
  const [canWrite, setCanWrite] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [toast, setToast] = useState<ToastNotice | null>(null);

  // Filters & View Controls
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [monthFilter, setMonthFilter] = useState<number | 'ALL'>('ALL');
  const [docTypeFilter, setDocTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [personFilter, setPersonFilter] = useState<string>('ALL');
  const [pendingOnly, setPendingOnly] = useState<boolean>(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('compact');
  const [showChart, setShowChart] = useState<boolean>(true);

  // Pagination
  const [pageSize, setPageSize] = useState<number>(15);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modals & Tracking Drawer
  const [trackingRow, setTrackingRow] = useState<DocRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocRow | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingRowNumber, setEditingRowNumber] = useState<number | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});

  const showToast = useCallback((type: ToastNotice['type'], message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const fetchDocs = useCallback(
    async (silent = false, targetSheet = selectedSheet) => {
      if (!silent) setIsLoading(true);
      setErrorMsg('');
      try {
        const params = new URLSearchParams();
        if (targetSheet) params.set('sheet', targetSheet);
        const endpoint = params.toString()
          ? `/api/admin-doc-tracker?${params.toString()}`
          : '/api/admin-doc-tracker';

        const res = await fetch(endpoint, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
        });
        const data = await res.json();
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || `Failed to load communications (${res.status})`);
        }

        const loadedSheets: string[] = Array.isArray(data.sheets)
          ? data.sheets.map((s: unknown) => String(s ?? '').trim()).filter(Boolean)
          : [];
        const loadedHeaders: string[] = Array.isArray(data.headers)
          ? data.headers.map((h: unknown) => String(h ?? '').trim()).filter(Boolean)
          : [];
        const loadedRows: DocRow[] = Array.isArray(data.rows) ? data.rows : [];

        setSheets(loadedSheets);
        if (typeof data.sheetName === 'string' && data.sheetName) {
          setActiveSheetName(data.sheetName);
          if (!targetSheet) setSelectedSheet(data.sheetName);
        }
        setHeaders(loadedHeaders);
        setRows(loadedRows);
        setMode(data.mode === 'apps_script' ? 'apps_script' : 'csv');
        setCanWrite(Boolean(data.canWrite));
        setLastSyncedAt(
          new Date().toLocaleTimeString([], {
            hour: 'numeric',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to sync Office Communications Tracker.'
        );
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [selectedSheet]
  );

  useEffect(() => {
    setDocTypeFilter('ALL');
    setStatusFilter('ALL');
    setPersonFilter('ALL');
    setMonthFilter('ALL');
    setPendingOnly(false);
    setCurrentPage(1);
    setTrackingRow(null);
    fetchDocs(false, selectedSheet);
    const interval = setInterval(() => fetchDocs(true, selectedSheet), 30000);
    return () => clearInterval(interval);
  }, [selectedSheet, fetchDocs]);

  // Escape key closes drawer/modals
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (deleteTarget) setDeleteTarget(null);
        else if (isModalOpen && !isSaving) setIsModalOpen(false);
        else if (trackingRow) setTrackingRow(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteTarget, isModalOpen, isSaving, trackingRow]);

  // Sheet Type Detection
  const isGroupedSheet = useMemo(
    () =>
      headers.some((h) => /^INCOMING —/i.test(h)) ||
      headers.some((h) => /^FOR ACTION —/i.test(h)) ||
      headers.some((h) => /^OUTGOING —/i.test(h)),
    [headers]
  );

  const isDeadlineSheet = useMemo(
    () => /deadline/i.test(activeSheetName || selectedSheet) && !isGroupedSheet,
    [activeSheetName, selectedSheet, isGroupedSheet]
  );

  const isInternalSheet = useMemo(
    () => !isGroupedSheet && !isDeadlineSheet,
    [isGroupedSheet, isDeadlineSheet]
  );

  // Column Key Resolution
  const colMap = useMemo(() => {
    const receivedDate =
      headers.find((h) => /^incoming — date$/i.test(h)) ||
      headers.find((h) => /^date$/i.test(h)) ||
      headers.find((h) => /release date/i.test(h)) ||
      headers.find((h) => /date/i.test(h)) ||
      '';
    const releaseDate =
      headers.find((h) => /date of release/i.test(h)) ||
      headers.find((h) => /deadline/i.test(h)) ||
      '';
    const dmsIn =
      headers.find((h) => /incoming — dms/i.test(h)) ||
      headers.find((h) => /dms no\. upon registration/i.test(h)) ||
      headers.find((h) => /dms no/i.test(h)) ||
      '';
    const dmsOut =
      headers.find((h) => /dms no\. after release/i.test(h)) ||
      headers.find((h) => /dms no\. upon release/i.test(h)) ||
      '';
    const docType =
      headers.find((h) => /^for action — mode$/i.test(h)) ||
      headers.find((h) => /^mode$/i.test(h)) ||
      '';
    const releaseMode =
      headers.find((h) => /^outgoing — mode$/i.test(h)) ||
      headers.find((h) => /^mode \(2\)$/i.test(h)) ||
      '';
    const subject =
      headers.find((h) => /^incoming — subject$/i.test(h)) ||
      headers.find((h) => /^subject$/i.test(h)) ||
      headers.find((h) => /activity\/task/i.test(h)) ||
      headers[0] ||
      '';
    const actionSubject = headers.find((h) => /^for action — subject$/i.test(h)) || '';
    const description = headers.find((h) => /^description$/i.test(h)) || '';
    const fromCol = headers.find((h) => /\bfrom\b/i.test(h)) || '';
    const recipient = headers.find((h) => /recipient/i.test(h)) || '';
    const person =
      headers.find((h) => /forwarded to|acted by/i.test(h)) ||
      headers.find((h) => /released by/i.test(h)) ||
      '';
    const releasedBy = headers.find((h) => /released by/i.test(h)) || '';
    const status = headers.find((h) => /\bstatus\b/i.test(h)) || '';
    const actionNeeded = headers.find((h) => /action needed/i.test(h)) || '';
    const remarks = headers.find((h) => /remarks/i.test(h)) || '';
    const deadline = headers.find((h) => /deadline/i.test(h)) || '';

    return {
      receivedDate,
      releaseDate,
      dmsIn,
      dmsOut,
      docType,
      releaseMode,
      subject,
      actionSubject,
      description,
      fromCol,
      recipient,
      person,
      releasedBy,
      status,
      actionNeeded,
      remarks,
      deadline,
    };
  }, [headers]);

  // Preset + Existing Value Unions for Smart Dropdowns
  const docTypeOptionsWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (colMap.docType) {
      rows.forEach((r) => {
        const val = String(r[colMap.docType] ?? '').trim();
        if (!val) return;
        counts.set(val, (counts.get(val) || 0) + 1);
      });
    }
    const existingKeys = new Set(Array.from(counts.keys()).map((k) => k.toLowerCase()));
    const presets = isGroupedSheet ? DMS_DOC_TYPE_PRESETS : INTERNAL_DOC_TYPE_PRESETS;
    const presetExtras = presets.filter((p) => !existingKeys.has(p.toLowerCase()));

    const activeList = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));

    return {
      activeList,
      allOptions: uniqueSorted([...presets, ...Array.from(counts.keys())]),
      presetExtras,
    };
  }, [rows, colMap.docType, isGroupedSheet]);

  const statusCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (colMap.status) {
      rows.forEach((r) => {
        const val = String(r[colMap.status] ?? '').trim();
        if (!val) return;
        map.set(val, (map.get(val) || 0) + 1);
      });
    }
    return map;
  }, [rows, colMap.status]);

  const statusPresets = useMemo(
    () =>
      isDeadlineSheet
        ? DEADLINE_STATUS_PRESETS
        : isInternalSheet
        ? INTERNAL_STATUS_PRESETS
        : DMS_STATUS_PRESETS,
    [isDeadlineSheet, isInternalSheet]
  );

  const statusFilterOptions = useMemo(
    () =>
      uniqueSorted([...statusPresets, ...Array.from(statusCounts.keys())]),
    [statusPresets, statusCounts]
  );

  const personOptions = useMemo(() => {
    if (!colMap.person) return [];
    const set = new Set<string>();
    rows.forEach((r) => {
      const val = String(r[colMap.person] ?? '').trim();
      if (val) set.add(val);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows, colMap.person]);

  const releasedBySuggestions = useMemo(() => {
    if (!colMap.releasedBy) return [];
    return uniqueSorted(rows.map((r) => String(r[colMap.releasedBy] ?? '').trim()));
  }, [rows, colMap.releasedBy]);

  const assigneeSuggestions = useMemo(() => {
    if (!colMap.person) return [];
    return uniqueSorted(rows.map((r) => String(r[colMap.person] ?? '').trim()));
  }, [rows, colMap.person]);

  // Monthly Received vs Released stats (also powers Month Dropdown counts!)
  const monthlyStats = useMemo(() => {
    const counts = MONTH_LABELS.map((label, idx) => ({
      idx,
      label,
      fullName: MONTH_FULL_NAMES[idx],
      received: 0,
      released: 0,
      totalInMonth: 0,
    }));

    rows.forEach((row) => {
      const recRaw = colMap.receivedDate ? String(row[colMap.receivedDate] ?? '') : '';
      const relRaw =
        !isDeadlineSheet && colMap.releaseDate
          ? String(row[colMap.releaseDate] ?? '')
          : '';
      const st = colMap.status ? String(row[colMap.status] ?? '') : '';

      const recMonth = parseMonthIndex(recRaw);
      const relMonth = parseMonthIndex(relRaw);

      if (recMonth !== null) counts[recMonth].received += 1;
      if (relMonth !== null) {
        counts[relMonth].released += 1;
      } else if (isDoneStatus(st) && recMonth !== null) {
        counts[recMonth].released += 1;
      }

      if (recMonth !== null) counts[recMonth].totalInMonth += 1;
      if (relMonth !== null && relMonth !== recMonth) counts[relMonth].totalInMonth += 1;
    });

    const maxVal = Math.max(1, ...counts.map((c) => Math.max(c.received, c.released)));
    return { counts, maxVal };
  }, [rows, colMap.receivedDate, colMap.releaseDate, colMap.status, isDeadlineSheet]);

  // Apply All Filters + Sorting
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rows.filter((row) => {
      const st = colMap.status ? String(row[colMap.status] ?? '').trim() : '';
      const rel =
        !isDeadlineSheet && colMap.releaseDate
          ? String(row[colMap.releaseDate] ?? '').trim()
          : '';
      const rec = colMap.receivedDate ? String(row[colMap.receivedDate] ?? '').trim() : '';
      const dType = colMap.docType ? String(row[colMap.docType] ?? '').trim() : '';

      if (monthFilter !== 'ALL') {
        const mRec = parseMonthIndex(rec);
        const mRel = parseMonthIndex(rel);
        const mDead =
          isDeadlineSheet && colMap.deadline
            ? parseMonthIndex(String(row[colMap.deadline] ?? ''))
            : null;
        if (mRec !== monthFilter && mRel !== monthFilter && mDead !== monthFilter) {
          return false;
        }
      }

      if (
        colMap.docType &&
        docTypeFilter !== 'ALL' &&
        dType.toLowerCase() !== docTypeFilter.toLowerCase()
      ) {
        return false;
      }

      if (
        colMap.status &&
        statusFilter !== 'ALL' &&
        st.toLowerCase() !== statusFilter.toLowerCase()
      ) {
        return false;
      }

      if (
        colMap.person &&
        personFilter !== 'ALL' &&
        String(row[colMap.person] ?? '').trim() !== personFilter
      ) {
        return false;
      }

      if (pendingOnly && (isDoneStatus(st) || isCancelledStatus(st) || Boolean(rel))) {
        return false;
      }

      if (!q) return true;
      return headers.some((h) =>
        String(row[h] ?? '')
          .toLowerCase()
          .includes(q)
      );
    });

    if (sortOrder === 'sheet') return list;

    return [...list].sort((a, b) => {
      const ta = colMap.receivedDate
        ? parseDateTimestamp(String(a[colMap.receivedDate] ?? ''))
        : 0;
      const tb = colMap.receivedDate
        ? parseDateTimestamp(String(b[colMap.receivedDate] ?? ''))
        : 0;
      if (ta !== tb) return sortOrder === 'newest' ? tb - ta : ta - tb;
      const ra = Number(a._rowNumber || 0);
      const rb = Number(b._rowNumber || 0);
      return sortOrder === 'newest' ? rb - ra : ra - rb;
    });
  }, [
    rows,
    headers,
    colMap,
    isDeadlineSheet,
    monthFilter,
    docTypeFilter,
    statusFilter,
    personFilter,
    pendingOnly,
    searchQuery,
    sortOrder,
  ]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    monthFilter,
    docTypeFilter,
    statusFilter,
    personFilter,
    pendingOnly,
    sortOrder,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, filteredRows.length);
  const paginatedRows = useMemo(
    () => filteredRows.slice(startIdx, endIdx),
    [filteredRows, startIdx, endIdx]
  );

  // KPI Metrics (reflect current filtered scope!)
  const summary = useMemo(() => {
    const total = filteredRows.length;
    let completed = 0;
    let urgent = 0;
    let withDms = 0;

    filteredRows.forEach((row) => {
      const st = colMap.status ? String(row[colMap.status] ?? '').trim() : '';
      const rel =
        !isDeadlineSheet && colMap.releaseDate
          ? String(row[colMap.releaseDate] ?? '').trim()
          : '';
      if (isDoneStatus(st) || Boolean(rel)) completed += 1;
      if (isUrgentStatus(st)) urgent += 1;
      if (
        (colMap.dmsIn && String(row[colMap.dmsIn] ?? '').trim()) ||
        (colMap.dmsOut && String(row[colMap.dmsOut] ?? '').trim())
      ) {
        withDms += 1;
      }
    });

    const pending = Math.max(0, total - completed);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pending, urgent, withDms, pct };
  }, [filteredRows, colMap, isDeadlineSheet]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (searchQuery.trim()) n += 1;
    if (monthFilter !== 'ALL') n += 1;
    if (docTypeFilter !== 'ALL') n += 1;
    if (statusFilter !== 'ALL') n += 1;
    if (personFilter !== 'ALL') n += 1;
    if (pendingOnly) n += 1;
    return n;
  }, [searchQuery, monthFilter, docTypeFilter, statusFilter, personFilter, pendingOnly]);

  function handleClearFilters() {
    setSearchQuery('');
    setMonthFilter('ALL');
    setDocTypeFilter('ALL');
    setStatusFilter('ALL');
    setPersonFilter('ALL');
    setPendingOnly(false);
    setCurrentPage(1);
  }

  function openAddModal() {
    const empty: Record<string, string> = {};
    headers.forEach((h) => (empty[h] = ''));
    if (colMap.receivedDate) empty[colMap.receivedDate] = getTodayIso();
    if (colMap.status) {
      empty[colMap.status] = isDeadlineSheet
        ? 'Ongoing'
        : isInternalSheet
        ? 'For Review & Approval'
        : 'Ongoing';
    }
    if (colMap.docType && docTypeFilter !== 'ALL') {
      empty[colMap.docType] = docTypeFilter;
    }
    setFormData(empty);
    setEditingRowNumber(null);
    setIsModalOpen(true);
  }

  function openEditModal(row: DocRow) {
    const draft: Record<string, string> = {};
    headers.forEach((h) => {
      draft[h] = row[h] !== undefined && row[h] !== null ? String(row[h]) : '';
    });
    setFormData(draft);
    setEditingRowNumber(Number(row._rowNumber || 0));
    setIsModalOpen(true);
  }

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setErrorMsg('');
    try {
      const action = editingRowNumber ? 'update' : 'add';
      const res = await fetch('/api/admin-doc-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action,
          sheetName: activeSheetName || selectedSheet,
          rowNumber: editingRowNumber,
          record: formData,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to save communication record.');
      }

      const friendlyTab = getFriendlyTabLabel(activeSheetName || selectedSheet).short;
      showToast(
        'success',
        action === 'add'
          ? `Saved to Google Sheet (${friendlyTab}) in real time.`
          : `Row #${editingRowNumber} updated in Google Sheet (${friendlyTab}).`
      );
      setIsModalOpen(false);
      setTrackingRow(null);
      await fetchDocs(true, selectedSheet);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save error.';
      setErrorMsg(msg);
      showToast('error', msg);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const rowNumber = Number(deleteTarget._rowNumber || 0);
    if (!rowNumber) {
      setDeleteTarget(null);
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin-doc-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'delete',
          sheetName: activeSheetName || selectedSheet,
          rowNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to delete record.');
      }

      showToast(
        'success',
        `Row #${rowNumber} deleted from Google Sheet (${getFriendlyTabLabel(activeSheetName).short}).`
      );
      if (trackingRow?._rowNumber === rowNumber) setTrackingRow(null);
      setDeleteTarget(null);
      await fetchDocs(true, selectedSheet);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete error.';
      setErrorMsg(msg);
      showToast('error', msg);
    } finally {
      setIsSaving(false);
    }
  }

  function handleExportCsv() {
    if (headers.length === 0) return;
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...filteredRows.map((row) =>
        headers.map((h) => escapeCsvCell(String(row[h] ?? ''))).join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeTab = (activeSheetName || 'office-comms')
      .replace(/[^a-z0-9]+/gi, '-')
      .toLowerCase();
    const monthPart = monthFilter === 'ALL' ? 'all' : MONTH_LABELS[monthFilter].toLowerCase();
    a.download = `pdmu-${safeTab}-${monthPart}-${getTodayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('info', `Exported ${filteredRows.length} rows to CSV.`);
  }

  // Grouped Header Structure for Full Sheet View
  const groupedHeaderSpans = useMemo(() => {
    if (!isGroupedSheet) return [];
    const spans: { label: string; count: number; bg: string }[] = [];
    headers.forEach((h) => {
      const tone = getSectionTone(h);
      const label =
        tone === 'incoming'
          ? 'INCOMING'
          : tone === 'action'
          ? 'FOR ACTION'
          : tone === 'outgoing'
          ? 'OUTGOING'
          : 'DETAILS';
      const bg =
        tone === 'incoming'
          ? 'bg-[#061534] text-amber-300'
          : tone === 'action'
          ? 'bg-[#12326e] text-sky-200'
          : tone === 'outgoing'
          ? 'bg-[#0b4f3f] text-emerald-200'
          : 'bg-slate-800 text-slate-200';
      const prev = spans[spans.length - 1];
      if (prev && prev.label === label) prev.count += 1;
      else spans.push({ label, count: 1, bg });
    });
    return spans;
  }, [headers, isGroupedSheet]);

  function renderFormField(header: string) {
    const lower = header.toLowerCase();
    const isDateField = /date|deadline/i.test(lower);
    const isDocTypeField =
      /^for action — mode$/i.test(header) || /^mode$/i.test(header);
    const isReleaseModeField =
      /^outgoing — mode$/i.test(header) || /^mode \(2\)$/i.test(header);
    const isActionNeededField = /action needed/i.test(lower);
    const isStatusField = /\bstatus\b/i.test(lower);
    const isPersonField = /forwarded to|acted by/i.test(lower);
    const isReleasedByField = /released by/i.test(lower);
    const isLongField = /subject|description|remarks|activity|recipient/i.test(lower);

    const val = formData[header] ?? '';
    const displayLabel = isGroupedSheet ? stripGroupPrefix(header) : header;

    if (isDocTypeField) {
      return (
        <div key={header}>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            {displayLabel} <span className="font-normal text-slate-400">(Document Type)</span>
          </label>
          <SmartSelect
            value={val}
            options={docTypeOptionsWithCounts.allOptions}
            placeholder="Select document type..."
            onChange={(next) => setFormData((p) => ({ ...p, [header]: next }))}
          />
        </div>
      );
    }

    if (isReleaseModeField) {
      return (
        <div key={header}>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            {displayLabel} <span className="font-normal text-slate-400">(Release Mode)</span>
          </label>
          <SmartSelect
            value={val}
            options={OUTGOING_MODE_PRESETS}
            placeholder="Select release mode..."
            onChange={(next) => setFormData((p) => ({ ...p, [header]: next }))}
          />
        </div>
      );
    }

    if (isActionNeededField) {
      return (
        <div key={header}>
          <label className="mb-1 block text-xs font-bold text-slate-700">{displayLabel}</label>
          <SmartSelect
            value={val}
            options={ACTION_NEEDED_PRESETS}
            placeholder="Select action needed..."
            onChange={(next) => setFormData((p) => ({ ...p, [header]: next }))}
          />
        </div>
      );
    }

    if (isStatusField) {
      return (
        <div key={header}>
          <label className="mb-1 block text-xs font-bold text-slate-700">{displayLabel}</label>
          <SmartSelect
            value={val}
            options={statusFilterOptions}
            placeholder="Select status..."
            onChange={(next) => setFormData((p) => ({ ...p, [header]: next }))}
          />
        </div>
      );
    }

    if (isDateField) {
      const isoVal = toIsoDate(val);
      return (
        <div key={header}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700">{displayLabel}</label>
            <button
              type="button"
              onClick={() => setFormData((p) => ({ ...p, [header]: getTodayIso() }))}
              className="text-[11px] font-bold text-[#061534] hover:underline cursor-pointer"
            >
              Today
            </button>
          </div>
          <input
            type="date"
            value={isoVal}
            onChange={(e) => setFormData((p) => ({ ...p, [header]: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none focus:ring-2 focus:ring-[#061534]/10"
          />
          {val && !isoVal && (
            <p className="mt-1 text-[11px] text-amber-700">Raw text: {val}</p>
          )}
        </div>
      );
    }

    if (isPersonField) {
      return (
        <div key={header}>
          <label className="mb-1 block text-xs font-bold text-slate-700">{displayLabel}</label>
          <input
            type="text"
            list="pdmu-assignee-list"
            value={val}
            onChange={(e) => setFormData((p) => ({ ...p, [header]: e.target.value }))}
            placeholder="e.g. Ma'am Jo, ADAS II Kirsten"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none focus:ring-2 focus:ring-[#061534]/10"
          />
        </div>
      );
    }

    if (isReleasedByField) {
      return (
        <div key={header}>
          <label className="mb-1 block text-xs font-bold text-slate-700">{displayLabel}</label>
          <input
            type="text"
            list="pdmu-released-list"
            value={val}
            onChange={(e) => setFormData((p) => ({ ...p, [header]: e.target.value }))}
            placeholder="e.g. Alexis Badon"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none focus:ring-2 focus:ring-[#061534]/10"
          />
        </div>
      );
    }

    return (
      <div key={header} className={isLongField ? 'sm:col-span-2' : ''}>
        <label className="mb-1 block text-xs font-bold text-slate-700">{displayLabel}</label>
        {isLongField ? (
          <textarea
            rows={lower.includes('subject') || lower.includes('description') ? 2 : 2}
            value={val}
            onChange={(e) => setFormData((p) => ({ ...p, [header]: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none focus:ring-2 focus:ring-[#061534]/10"
          />
        ) : (
          <input
            type="text"
            value={val}
            onChange={(e) => setFormData((p) => ({ ...p, [header]: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none focus:ring-2 focus:ring-[#061534]/10"
          />
        )}
      </div>
    );
  }

  const incomingHeaders = headers.filter((h) => /^INCOMING —/i.test(h));
  const actionHeaders = headers.filter((h) => /^FOR ACTION —/i.test(h));
  const outgoingHeaders = headers.filter((h) => /^OUTGOING —/i.test(h));
  const otherGroupedHeaders = headers.filter(
    (h) => !/^(INCOMING|FOR ACTION|OUTGOING) —/i.test(h)
  );

  // Tracking Drawer Stage Status Helpers
  const trackingInfo = useMemo(() => {
    if (!trackingRow) return null;
    const st = colMap.status ? String(trackingRow[colMap.status] ?? '').trim() : '';
    const relDate =
      !isDeadlineSheet && colMap.releaseDate
        ? String(trackingRow[colMap.releaseDate] ?? '').trim()
        : '';
    const stage1Done = Boolean(
      (colMap.receivedDate && String(trackingRow[colMap.receivedDate] ?? '').trim()) ||
        (colMap.dmsIn && String(trackingRow[colMap.dmsIn] ?? '').trim())
    );
    const stage2Done = Boolean(st) || Boolean(relDate);
    const stage3Done = isDoneStatus(st) || Boolean(relDate);
    return { st, relDate, stage1Done, stage2Done, stage3Done };
  }, [trackingRow, colMap, isDeadlineSheet]);

  return (
    <div className="space-y-5 text-slate-900">
      {/* Top Hero Header & Primary Actions */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-[#061534] via-[#0b2352] to-[#133575] px-5 py-5 sm:px-6 text-white">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-amber-300 backdrop-blur">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      mode === 'apps_script'
                        ? 'bg-emerald-400 animate-pulse'
                        : 'bg-amber-400'
                    }`}
                  />
                  {mode === 'apps_script'
                    ? 'Live Google Sheet Sync'
                    : 'CSV Preview (Read-Only)'}
                </span>
                {lastSyncedAt && (
                  <span className="text-[11px] text-slate-300">
                    Synced {lastSyncedAt}
                  </span>
                )}
                {adminUsername && (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-slate-200">
                    {adminUsername}
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Office Communications &amp; Document Tracker
              </h2>
              <p className="text-xs sm:text-sm text-slate-200/90">
                Track incoming DMS communications, actions, outgoing releases, internal
                no-DMS files, and deadlines — changes auto-save to Google Sheets.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canWrite && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-[#061534] shadow-sm transition hover:bg-amber-300 active:scale-[0.98] cursor-pointer"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  Log New Document
                </button>
              )}
              <button
                type="button"
                disabled={isLoading}
                onClick={() => fetchDocs(false, selectedSheet)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50 cursor-pointer"
              >
                <svg
                  className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                {isLoading ? 'Syncing...' : 'Sync Now'}
              </button>
              <button
                type="button"
                disabled={filteredRows.length === 0}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50 cursor-pointer"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Export ({filteredRows.length})
              </button>
            </div>
          </div>
        </div>

        {/* Clean Sheet Tabs Switcher */}
        {sheets.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {sheets.map((tab) => {
                  const friendly = getFriendlyTabLabel(tab);
                  const isActive = (activeSheetName || selectedSheet) === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      title={tab}
                      onClick={() => setSelectedSheet(tab)}
                      className={`group flex flex-col items-start rounded-xl border px-3.5 py-2 text-left transition cursor-pointer ${
                        isActive
                          ? 'border-[#061534] bg-[#061534] text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-xs font-extrabold leading-tight">
                        {friendly.short}
                      </span>
                      {friendly.sub && (
                        <span
                          className={`text-[10px] font-medium leading-tight ${
                            isActive ? 'text-amber-300' : 'text-slate-400'
                          }`}
                        >
                          {friendly.sub}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="hidden xl:flex items-center gap-2 text-[11px] font-medium text-slate-500">
                <span>Google Sheet Tab:</span>
                <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-700">
                  {activeSheetName || selectedSheet}
                </span>
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mx-5 my-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => fetchDocs(false, selectedSheet)}
              className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-800 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {isDeadlineSheet ? 'Total Tasks' : 'Received / Logged'}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-[#061534]">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-[#061534]">
            {isLoading ? '—' : summary.total.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {monthFilter === 'ALL'
              ? `${getFriendlyTabLabel(activeSheetName || selectedSheet).short}`
              : `${MONTH_FULL_NAMES[monthFilter]} 2026`}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {isDeadlineSheet ? 'Completed' : 'Released / Done'}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-emerald-700">
            {isLoading ? '—' : summary.completed.toLocaleString()}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${summary.pct}%` }}
            />
          </div>
          <div className="mt-1 text-[11px] font-semibold text-emerald-700">
            {summary.pct}% completion rate
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPendingOnly((p) => !p)}
          className={`rounded-2xl border p-4 text-left shadow-sm transition cursor-pointer ${
            pendingOnly
              ? 'border-amber-400 bg-amber-50/70 ring-2 ring-amber-300/60'
              : 'border-slate-200 bg-white hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {isDeadlineSheet ? 'Ongoing / Due' : 'Pending Action'}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-amber-700">
            {isLoading ? '—' : summary.pending.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-500">
            {pendingOnly ? 'Filter ON • Click to show all' : 'Click to filter pending only'}
          </div>
        </button>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {isDeadlineSheet ? 'Due Soon / Urgent' : 'With DMS Number'}
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                isDeadlineSheet ? 'bg-rose-50 text-rose-700' : 'bg-blue-50 text-blue-700'
              }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
              </svg>
            </span>
          </div>
          <div
            className={`mt-2 text-2xl sm:text-3xl font-black ${
              isDeadlineSheet ? 'text-rose-700' : 'text-blue-900'
            }`}
          >
            {isLoading
              ? '—'
              : (isDeadlineSheet ? summary.urgent : summary.withDms).toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {isDeadlineSheet
              ? 'Needs prompt follow-up'
              : `${Math.max(0, summary.total - summary.withDms).toLocaleString()} without DMS`}
          </div>
        </div>
      </div>

      {/* Monthly Received vs Released Chart (Collapsible + Clickable) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#061534]">
              Monthly Volume Overview (Received vs. Released)
            </h3>
            <p className="text-xs text-slate-500">
              Click any bar or use the Month dropdown below to filter that month.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-[#061534]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#061534]" /> Received
            </span>
            <span className="flex items-center gap-1.5 text-emerald-700">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Released / Done
            </span>
            <button
              type="button"
              onClick={() => setShowChart((s) => !s)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              {showChart ? 'Hide Chart' : 'Show Chart'}
            </button>
          </div>
        </div>

        {showChart && (
          <div className="mt-4 grid grid-cols-6 sm:grid-cols-12 gap-1.5 sm:gap-2 items-end h-36 pt-3 border-t border-slate-100">
            {monthlyStats.counts.map((m) => {
              const recHeight = Math.round((m.received / monthlyStats.maxVal) * 100);
              const relHeight = Math.round((m.released / monthlyStats.maxVal) * 100);
              const isSelected = monthFilter === m.idx;
              const isEmpty = m.received === 0 && m.released === 0;

              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => setMonthFilter(isSelected ? 'ALL' : m.idx)}
                  title={`${m.fullName} 2026: ${m.received} Received • ${m.released} Released`}
                  className={`flex flex-col items-center justify-end h-full rounded-xl p-1 transition cursor-pointer ${
                    isSelected
                      ? 'bg-amber-50 ring-2 ring-amber-400'
                      : 'hover:bg-slate-50'
                  } ${isEmpty ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-end justify-center gap-0.5 sm:gap-1 w-full h-24">
                    <div className="flex flex-col items-center justify-end h-full w-3 sm:w-3.5">
                      {m.received > 0 && (
                        <span className="text-[9px] font-bold text-[#061534] mb-0.5">
                          {m.received}
                        </span>
                      )}
                      <div
                        className="w-full rounded-t bg-[#061534] transition-all duration-300"
                        style={{ height: `${m.received > 0 ? Math.max(8, recHeight) : 0}%` }}
                      />
                    </div>
                    <div className="flex flex-col items-center justify-end h-full w-3 sm:w-3.5">
                      {m.released > 0 && (
                        <span className="text-[9px] font-bold text-emerald-700 mb-0.5">
                          {m.released}
                        </span>
                      )}
                      <div
                        className="w-full rounded-t bg-emerald-500 transition-all duration-300"
                        style={{ height: `${m.released > 0 ? Math.max(8, relHeight) : 0}%` }}
                      />
                    </div>
                  </div>
                  <span
                    className={`mt-1.5 text-[11px] font-bold ${
                      isSelected ? 'text-[#061534]' : 'text-slate-600'
                    }`}
                  >
                    {m.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Filters Toolbar (with Month + Document Type Dropdowns!) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          {/* Search */}
          <div className="relative lg:col-span-4">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search DMS No., subject, sender, recipient..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pl-9 pr-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#061534] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]/10"
            />
          </div>

          {/* Month Dropdown */}
          <div className="lg:col-span-2">
            <select
              aria-label="Filter by month"
              value={monthFilter === 'ALL' ? 'ALL' : String(monthFilter)}
              onChange={(e) =>
                setMonthFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
              className={`w-full rounded-xl border px-3 py-2 text-xs font-bold focus:outline-none cursor-pointer ${
                monthFilter !== 'ALL'
                  ? 'border-amber-400 bg-amber-50 text-[#061534]'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
              }`}
            >
              <option value="ALL">All Months ({rows.length})</option>
              {monthlyStats.counts.map((m) => (
                <option key={m.idx} value={String(m.idx)}>
                  {m.fullName} ({m.totalInMonth})
                </option>
              ))}
            </select>
          </div>

          {/* Document Type / Mode Dropdown */}
          <div className="lg:col-span-2">
            <select
              aria-label="Filter by document type"
              value={docTypeFilter}
              disabled={!colMap.docType}
              onChange={(e) => setDocTypeFilter(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2 text-xs font-bold focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                docTypeFilter !== 'ALL'
                  ? 'border-amber-400 bg-amber-50 text-[#061534]'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
              }`}
            >
              <option value="ALL">
                {colMap.docType ? 'All Document Types' : 'No Type Column'}
              </option>
              {colMap.docType && docTypeOptionsWithCounts.activeList.length > 0 && (
                <optgroup label="In This Sheet">
                  {docTypeOptionsWithCounts.activeList.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.count})
                    </option>
                  ))}
                </optgroup>
              )}
              {colMap.docType && docTypeOptionsWithCounts.presetExtras.length > 0 && (
                <optgroup label="Other Standard Types">
                  {docTypeOptionsWithCounts.presetExtras.map((name) => (
                    <option key={name} value={name}>
                      {name} (0)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {/* Status Dropdown */}
          <div className="lg:col-span-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              disabled={!colMap.status}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2 text-xs font-bold focus:outline-none cursor-pointer disabled:opacity-50 ${
                statusFilter !== 'ALL'
                  ? 'border-amber-400 bg-amber-50 text-[#061534]'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
              }`}
            >
              <option value="ALL">All Statuses</option>
              {statusFilterOptions.map((st) => (
                <option key={st} value={st}>
                  {st} {statusCounts.has(st) ? `(${statusCounts.get(st)})` : '(0)'}
                </option>
              ))}
            </select>
          </div>

          {/* Person Dropdown */}
          <div className="lg:col-span-2">
            <select
              aria-label="Filter by assignee"
              value={personFilter}
              disabled={!colMap.person}
              onChange={(e) => setPersonFilter(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2 text-xs font-bold focus:outline-none cursor-pointer disabled:opacity-50 ${
                personFilter !== 'ALL'
                  ? 'border-amber-400 bg-amber-50 text-[#061534]'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
              }`}
            >
              <option value="ALL">
                {colMap.person ? 'All Personnel' : 'No Assignee Col'}
              </option>
              {personOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Secondary Toolbar: Sort, View Switch, Active Chips & Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500">
              {filteredRows.length.toLocaleString()} matching record(s)
            </span>

            {activeFilterCount > 0 && (
              <>
                {monthFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-[#061534]">
                    {MONTH_FULL_NAMES[monthFilter]}
                    <button
                      type="button"
                      onClick={() => setMonthFilter('ALL')}
                      className="hover:text-rose-700 cursor-pointer"
                    >
                      &times;
                    </button>
                  </span>
                )}
                {docTypeFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-900">
                    {docTypeFilter}
                    <button
                      type="button"
                      onClick={() => setDocTypeFilter('ALL')}
                      className="hover:text-rose-700 cursor-pointer"
                    >
                      &times;
                    </button>
                  </span>
                )}
                {statusFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                    {statusFilter}
                    <button
                      type="button"
                      onClick={() => setStatusFilter('ALL')}
                      className="hover:text-rose-700 cursor-pointer"
                    >
                      &times;
                    </button>
                  </span>
                )}
                {pendingOnly && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                    Pending Only
                    <button
                      type="button"
                      onClick={() => setPendingOnly(false)}
                      className="hover:text-rose-950 cursor-pointer"
                    >
                      &times;
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  Reset All ({activeFilterCount})
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Sort order"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="sheet">Sort: Sheet Order</option>
            </select>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('compact')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  viewMode === 'compact'
                    ? 'bg-white text-[#061534] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Compact Track
              </button>
              <button
                type="button"
                onClick={() => setViewMode('full')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  viewMode === 'full'
                    ? 'bg-white text-[#061534] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Full Sheet ({headers.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Data Table Card with Sticky Actions & Paging */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Top Table Info Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-4 py-2.5 text-[11px] font-medium text-slate-600">
          <span>
            {filteredRows.length === 0
              ? 'No records to display'
              : `Showing ${startIdx + 1}–${endIdx} of ${filteredRows.length.toLocaleString()} records`}
            {' • '}Page <strong className="text-[#061534]">{safePage}</strong> of{' '}
            <strong className="text-[#061534]">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-[#061534] cursor-pointer"
            >
              {[10, 15, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table Scroll Area */}
        <div className="overflow-x-auto">
          {viewMode === 'compact' ? (
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-[#061534] text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <tr>
                  <th className="w-12 px-3 py-3 text-center">#</th>
                  {isDeadlineSheet ? (
                    <>
                      <th className="px-3 py-3 min-w-[200px]">Activity / Program</th>
                      <th className="px-3 py-3 min-w-[240px]">Description</th>
                      <th className="px-3 py-3 whitespace-nowrap">Release Date</th>
                      <th className="px-3 py-3 whitespace-nowrap">Deadline</th>
                      <th className="px-3 py-3 whitespace-nowrap">Status</th>
                      <th className="px-3 py-3 min-w-[140px]">Remarks</th>
                    </>
                  ) : (
                    <>
                      <th className="px-3 py-3 whitespace-nowrap">Date</th>
                      <th className="px-3 py-3 whitespace-nowrap">DMS No.</th>
                      <th className="px-3 py-3 whitespace-nowrap">Type / Mode</th>
                      <th className="px-3 py-3 min-w-[260px]">Subject &amp; Parties</th>
                      <th className="px-3 py-3 whitespace-nowrap">Assigned / By</th>
                      <th className="px-3 py-3 whitespace-nowrap">Status</th>
                      <th className="px-3 py-3 whitespace-nowrap">Released</th>
                    </>
                  )}
                  <th className="sticky right-0 z-10 bg-[#061534] px-3 py-3 text-right shadow-[-4px_0_8px_rgba(0,0,0,0.12)]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={isDeadlineSheet ? 8 : 9}
                      className="px-4 py-12 text-center text-sm font-medium text-[#061534]"
                    >
                      Loading live records from Google Sheet...
                    </td>
                  </tr>
                ) : paginatedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isDeadlineSheet ? 8 : 9}
                      className="px-4 py-12 text-center"
                    >
                      <p className="text-sm font-bold text-slate-700">
                        No matching documents found.
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Try clearing filters or click &ldquo;Log New Document&rdquo; to add an entry.
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((row, i) => {
                    const rowNum = startIdx + i + 1;
                    const st = colMap.status ? String(row[colMap.status] ?? '').trim() : '';

                    if (isDeadlineSheet) {
                      return (
                        <tr
                          key={`dl-${row._rowNumber || rowNum}`}
                          className="group transition hover:bg-amber-50/40"
                        >
                          <td className="px-3 py-3 text-center font-mono text-[11px] text-slate-400">
                            {rowNum}
                          </td>
                          <td className="px-3 py-3 font-bold text-[#061534]">
                            {String(row[colMap.subject] ?? '').trim() || '—'}
                          </td>
                          <td className="px-3 py-3 text-slate-700 line-clamp-2 max-w-md">
                            {String(row[colMap.description] ?? '').trim() || '—'}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                            {formatShortDate(String(row[colMap.receivedDate] ?? ''))}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap font-semibold text-rose-700">
                            {formatShortDate(String(row[colMap.deadline] ?? ''))}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {st ? (
                              <span
                                className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(
                                  st
                                )}`}
                              >
                                {st}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {String(row[colMap.remarks] ?? '').trim() || '—'}
                          </td>
                          <td className="sticky right-0 z-10 bg-white group-hover:bg-amber-50/90 px-3 py-3 whitespace-nowrap text-right shadow-[-4px_0_8px_rgba(15,23,42,0.05)]">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setTrackingRow(row)}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-[#061534] hover:bg-slate-100 cursor-pointer"
                              >
                                Track
                              </button>
                              {canWrite && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(row)}
                                    className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-900 hover:bg-blue-100 cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(row)}
                                    className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const recDate = colMap.receivedDate
                      ? String(row[colMap.receivedDate] ?? '').trim()
                      : '';
                    const dmsIn = colMap.dmsIn ? String(row[colMap.dmsIn] ?? '').trim() : '';
                    const dmsOut = colMap.dmsOut ? String(row[colMap.dmsOut] ?? '').trim() : '';
                    const docType = colMap.docType
                      ? String(row[colMap.docType] ?? '').trim()
                      : '';
                    const subj = colMap.subject
                      ? String(row[colMap.subject] ?? '').trim()
                      : '';
                    const fromTxt = colMap.fromCol
                      ? String(row[colMap.fromCol] ?? '').trim()
                      : '';
                    const recipTxt = colMap.recipient
                      ? String(row[colMap.recipient] ?? '').trim()
                      : '';
                    const personTxt = colMap.person
                      ? String(row[colMap.person] ?? '').trim()
                      : '';
                    const relDate = colMap.releaseDate
                      ? String(row[colMap.releaseDate] ?? '').trim()
                      : '';

                    return (
                      <tr
                        key={`row-${row._rowNumber || rowNum}`}
                        className="group transition hover:bg-amber-50/40"
                      >
                        <td className="px-3 py-3 text-center font-mono text-[11px] text-slate-400">
                          {rowNum}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap font-medium text-slate-700">
                          {formatShortDate(recDate)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {dmsIn ? (
                            <div className="font-mono text-[11px] font-bold text-[#061534]">
                              {dmsIn}
                            </div>
                          ) : (
                            <span className="inline-block rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                              No DMS
                            </span>
                          )}
                          {dmsOut && dmsOut !== dmsIn && (
                            <div className="mt-0.5 font-mono text-[10px] text-emerald-700">
                              Out: {dmsOut}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {docType ? (
                            <span className="inline-block rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-900">
                              {docType}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 max-w-[340px]">
                          <button
                            type="button"
                            onClick={() => setTrackingRow(row)}
                            className="text-left font-semibold text-slate-900 hover:text-[#061534] hover:underline line-clamp-2 cursor-pointer"
                            title={subj}
                          >
                            {subj || '—'}
                          </button>
                          {(fromTxt || recipTxt) && (
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                              {fromTxt && <span className="truncate max-w-[200px]">From: {fromTxt}</span>}
                              {recipTxt && <span className="truncate max-w-[200px]">To: {recipTxt}</span>}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-700">
                          {personTxt || <span className="text-slate-400">—</span>}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {st ? (
                            <span
                              className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(
                                st
                              )}`}
                            >
                              {st}
                            </span>
                          ) : relDate ? (
                            <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              Released
                            </span>
                          ) : (
                            <span className="inline-block rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500">
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                          {relDate ? formatShortDate(relDate) : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="sticky right-0 z-10 bg-white group-hover:bg-amber-50/90 px-3 py-3 whitespace-nowrap text-right shadow-[-4px_0_8px_rgba(15,23,42,0.05)]">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setTrackingRow(row)}
                              title="View full tracking timeline"
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-[#061534] hover:bg-slate-100 cursor-pointer"
                            >
                              Track
                            </button>
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(row)}
                                  title="Edit record"
                                  className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-900 hover:bg-blue-100 cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(row)}
                                  title="Delete record"
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            /* Full Sheet View (All raw columns + 2-row grouped headers!) */
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs text-slate-900">
              <thead>
                {isGroupedSheet && (
                  <tr className="text-[10px] font-black uppercase tracking-widest">
                    <th rowSpan={2} className="bg-[#061534] px-3 py-2 text-center text-amber-300 border-r border-white/10">
                      #
                    </th>
                    {groupedHeaderSpans.map((sp) => (
                      <th
                        key={sp.label}
                        colSpan={sp.count}
                        className={`${sp.bg} px-3 py-1.5 text-center border-r border-white/15`}
                      >
                        {sp.label}
                      </th>
                    ))}
                    <th
                      rowSpan={2}
                      className="sticky right-0 z-10 bg-[#061534] px-3 py-2 text-right text-amber-300 shadow-[-4px_0_8px_rgba(0,0,0,0.15)]"
                    >
                      Actions
                    </th>
                  </tr>
                )}
                <tr className="bg-[#0f2859] text-[11px] font-bold uppercase text-white">
                  {!isGroupedSheet && <th className="px-3 py-2.5 text-center">#</th>}
                  {headers.map((header, idx) => (
                    <th
                      key={`${header}-${idx}`}
                      className="px-3 py-2.5 whitespace-nowrap border-r border-white/10"
                    >
                      {isGroupedSheet ? stripGroupPrefix(header) : header}
                    </th>
                  ))}
                  {!isGroupedSheet && (
                    <th className="sticky right-0 z-10 bg-[#0f2859] px-3 py-2.5 text-right shadow-[-4px_0_8px_rgba(0,0,0,0.15)]">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={headers.length + 2}
                      className="px-3 py-10 text-center font-medium text-[#061534]"
                    >
                      Loading full sheet columns...
                    </td>
                  </tr>
                ) : paginatedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={headers.length + 2}
                      className="px-3 py-10 text-center font-medium text-slate-600"
                    >
                      No records match your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((row, rIdx) => (
                    <tr
                      key={`full-${row._rowNumber || rIdx}`}
                      className="group hover:bg-amber-50/40"
                    >
                      <td className="px-3 py-2.5 text-center font-mono text-[11px] text-slate-400">
                        {startIdx + rIdx + 1}
                      </td>
                      {headers.map((header, cIdx) => {
                        const raw = String(row[header] ?? '').trim();
                        if (isUrl(raw)) {
                          return (
                            <td key={`${header}-${cIdx}`} className="px-3 py-2.5 whitespace-nowrap">
                              <a
                                href={raw}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-900 hover:bg-blue-100"
                              >
                                Open Link &nearr;
                              </a>
                            </td>
                          );
                        }
                        if (/\bstatus\b/i.test(header)) {
                          return (
                            <td key={`${header}-${cIdx}`} className="px-3 py-2.5 whitespace-nowrap">
                              {raw ? (
                                <span
                                  className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(
                                    raw
                                  )}`}
                                >
                                  {raw}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          );
                        }
                        const isWide = /subject|description|remarks|recipient|activity/i.test(
                          header
                        );
                        const isCode = /dms no/i.test(header);
                        return (
                          <td
                            key={`${header}-${cIdx}`}
                            className={`px-3 py-2.5 ${
                              isCode
                                ? 'font-mono font-semibold text-[#061534] whitespace-nowrap'
                                : isWide
                                ? 'text-slate-800 whitespace-pre-line min-w-[220px]'
                                : 'text-slate-800 whitespace-nowrap'
                            }`}
                          >
                            {raw || '—'}
                          </td>
                        );
                      })}
                      <td className="sticky right-0 z-10 bg-white group-hover:bg-amber-50/90 px-3 py-2.5 whitespace-nowrap text-right shadow-[-4px_0_8px_rgba(15,23,42,0.05)]">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setTrackingRow(row)}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-[#061534] hover:bg-slate-100 cursor-pointer"
                          >
                            Track
                          </button>
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(row)}
                                className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-900 hover:bg-blue-100 cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(row)}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Bottom Pagination Bar */}
        {filteredRows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3">
            <span className="text-xs font-medium text-slate-600">
              Showing <strong>{startIdx + 1}</strong>–<strong>{endIdx}</strong> of{' '}
              <strong>{filteredRows.length.toLocaleString()}</strong> records
            </span>

            <nav className="flex flex-wrap items-center gap-1" aria-label="Pagination">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(1)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                &laquo;
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>

              {getPageNumbers(safePage, totalPages).map((item, idx) =>
                item === 'ellipsis' ? (
                  <span key={`el-${idx}`} className="px-2 text-xs text-slate-400">
                    &hellip;
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCurrentPage(item)}
                    className={`min-w-[32px] rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      item === safePage
                        ? 'border-[#061534] bg-[#061534] text-amber-300 shadow-sm'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                &raquo;
              </button>
            </nav>
          </div>
        )}
      </div>

      {/* Document Tracking Slide-Over Drawer */}
      {trackingRow && trackingInfo && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close tracking drawer"
            onClick={() => setTrackingRow(null)}
            className="flex-1 bg-slate-950/40 backdrop-blur-[1px] cursor-pointer"
          />
          <aside className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 bg-[#061534] px-5 py-4 text-white">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-[#061534]">
                    {getFriendlyTabLabel(activeSheetName).short}
                  </span>
                  <span className="text-[11px] text-slate-300 font-mono">
                    Row #{trackingRow._rowNumber}
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-extrabold leading-snug line-clamp-3">
                  {String(trackingRow[colMap.subject] ?? '').trim() || 'Document Record'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTrackingRow(null)}
                className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 3-Stage Visual Pipeline */}
              {!isDeadlineSheet && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Tracking Progress
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: '1. Incoming', done: trackingInfo.stage1Done },
                      { label: '2. For Action', done: trackingInfo.stage2Done },
                      { label: '3. Released', done: trackingInfo.stage3Done },
                    ].map((step) => (
                      <div key={step.label} className="flex flex-col items-center">
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-black ${
                            step.done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-slate-300 bg-white text-slate-400'
                          }`}
                        >
                          {step.done ? '✓' : '•'}
                        </div>
                        <span
                          className={`mt-1.5 text-[11px] font-bold ${
                            step.done ? 'text-[#061534]' : 'text-slate-400'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Grouped Fields Detail */}
              {isGroupedSheet ? (
                <div className="space-y-4">
                  {[
                    { title: 'Incoming Details', keys: incomingHeaders, badge: 'bg-[#061534] text-amber-300' },
                    { title: 'For Action Details', keys: actionHeaders, badge: 'bg-[#12326e] text-sky-200' },
                    { title: 'Outgoing / Release Details', keys: outgoingHeaders, badge: 'bg-[#0b4f3f] text-emerald-200' },
                  ].map((sec) => (
                    <div key={sec.title} className="overflow-hidden rounded-xl border border-slate-200">
                      <div className={`${sec.badge} px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider`}>
                        {sec.title}
                      </div>
                      <dl className="divide-y divide-slate-100 bg-white">
                        {sec.keys.map((k) => {
                          const v = String(trackingRow[k] ?? '').trim();
                          return (
                            <div key={k} className="grid grid-cols-3 gap-2 px-3.5 py-2 text-xs">
                              <dt className="font-semibold text-slate-500">{stripGroupPrefix(k)}</dt>
                              <dd className="col-span-2 whitespace-pre-line font-medium text-slate-900">
                                {v ? (
                                  /\bstatus\b/i.test(k) ? (
                                    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(v)}`}>
                                      {v}
                                    </span>
                                  ) : (
                                    v
                                  )
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <dl className="divide-y divide-slate-100 bg-white">
                    {headers.map((k) => {
                      const v = String(trackingRow[k] ?? '').trim();
                      return (
                        <div key={k} className="grid grid-cols-3 gap-2 px-3.5 py-2.5 text-xs">
                          <dt className="font-semibold text-slate-500">{k}</dt>
                          <dd className="col-span-2 whitespace-pre-line font-medium text-slate-900">
                            {v ? (
                              isUrl(v) ? (
                                <a
                                  href={v}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-bold text-blue-700 hover:underline"
                                >
                                  Open Link &nearr;
                                </a>
                              ) : /\bstatus\b/i.test(k) ? (
                                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(v)}`}>
                                  {v}
                                </span>
                              ) : (
                                v
                              )
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              )}
            </div>

            {canWrite && (
              <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(trackingRow)}
                  className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  Delete Record
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const rowToEdit = trackingRow;
                    setTrackingRow(null);
                    openEditModal(rowToEdit);
                  }}
                  className="rounded-xl bg-[#061534] px-5 py-2 text-xs font-bold text-white hover:bg-[#0d2558] cursor-pointer"
                >
                  Edit &amp; Update Status
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Add / Edit Modal (Grouped & Smart Inputs!) */}
      {isModalOpen && canWrite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-5 backdrop-blur-[1px]">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#061534] px-5 py-4 text-white">
              <div>
                <h3 className="text-base font-extrabold">
                  {editingRowNumber
                    ? `Edit Record — ${getFriendlyTabLabel(activeSheetName).short} (Row #${editingRowNumber})`
                    : `Log New Document — ${getFriendlyTabLabel(activeSheetName).short}`}
                </h3>
                <p className="text-[11px] text-slate-300">
                  Changes sync straight to Google Sheet tab: <strong>{activeSheetName}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {isGroupedSheet ? (
                  <>
                    <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                      <h4 className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#061534]">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#061534] text-[10px] text-amber-300">
                          1
                        </span>
                        Incoming Details
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {incomingHeaders.map(renderFormField)}
                      </div>
                    </section>

                    <section className="rounded-xl border border-blue-200/80 bg-blue-50/30 p-4">
                      <h4 className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#12326e]">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#12326e] text-[10px] text-white">
                          2
                        </span>
                        For Action Details (Optional while pending)
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {actionHeaders.map(renderFormField)}
                      </div>
                    </section>

                    <section className="rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-4">
                      <h4 className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#0b4f3f]">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0b4f3f] text-[10px] text-white">
                          3
                        </span>
                        Outgoing / Release Details (Fill once released)
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {outgoingHeaders.map(renderFormField)}
                      </div>
                    </section>

                    {otherGroupedHeaders.length > 0 && (
                      <section className="rounded-xl border border-slate-200 p-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {otherGroupedHeaders.map(renderFormField)}
                        </div>
                      </section>
                    )}
                  </>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {headers.map(renderFormField)}
                  </div>
                )}
              </div>

              {/* Datalists for fast autocomplete */}
              <datalist id="pdmu-assignee-list">
                {assigneeSuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <datalist id="pdmu-released-list">
                {releasedBySuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#061534] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#0d2558] disabled:opacity-50 cursor-pointer"
                >
                  {isSaving && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  {isSaving ? 'Saving to Sheet...' : 'Save to Google Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modern In-App Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3m-9 0h10" />
              </svg>
            </div>
            <h3 className="mt-3 text-base font-extrabold text-slate-900">
              Delete this document record?
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              This will permanently remove <strong>Row #{deleteTarget._rowNumber}</strong> from
              Google Sheet tab <strong>{activeSheetName}</strong>.
            </p>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-mono font-bold text-[#061534]">
                {String(deleteTarget[colMap.dmsIn] ?? '').trim() || 'No DMS No.'}
              </div>
              <div className="mt-0.5 text-slate-700 line-clamp-2">
                {String(deleteTarget[colMap.subject] ?? '').trim() || 'Untitled record'}
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {isSaving && (
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                )}
                {isSaving ? 'Deleting...' : 'Yes, Delete Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[70] max-w-sm">
          <div
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-bold shadow-lg ${
              toast.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : toast.type === 'error'
                ? 'border-rose-300 bg-rose-50 text-rose-800'
                : 'border-blue-200 bg-blue-50 text-blue-900'
            }`}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                toast.type === 'success'
                  ? 'bg-emerald-500'
                  : toast.type === 'error'
                  ? 'bg-rose-500'
                  : 'bg-blue-500'
              }`}
            />
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-2 opacity-60 hover:opacity-100 cursor-pointer"
            >
              &times;
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
