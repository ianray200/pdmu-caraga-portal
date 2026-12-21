'use client';

import React, { useEffect, useMemo, useState } from 'react';

type DocRow = Record<string, string | number | unknown> & {
  _rowNumber?: number;
  _sheetName?: string;
};

interface AdminOfficeDocTrackerProps {
  adminUsername?: string;
}

const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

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

function isDoneStatus(statusVal: string): boolean {
  const s = statusVal.trim().toLowerCase();
  return s.includes('complet') || s.includes('releas') || s === 'done';
}

function parseMonthIndex(raw: string): number | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  // ISO YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const m = parseInt(iso[2], 10) - 1;
    return m >= 0 && m <= 11 ? m : null;
  }

  // MM/DD/YYYY
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (slash) {
    const m = parseInt(slash[1], 10) - 1;
    return m >= 0 && m <= 11 ? m : null;
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.getMonth();
  }
  return null;
}

function getStatusBadgeClass(statusVal: string): string {
  const s = statusVal.trim().toLowerCase();
  if (!s) return 'bg-slate-100 text-slate-600 border-slate-200';
  if (s.includes('complet') || s.includes('releas') || s === 'done') {
    return 'bg-emerald-100 text-emerald-900 border-emerald-300';
  }
  if (s.includes('due') || s.includes('urgent') || s.includes('overdue')) {
    return 'bg-rose-100 text-rose-800 border-rose-300';
  }
  if (s.includes('ongoing') || s.includes('for releasing') || s.includes('pending')) {
    return 'bg-amber-100 text-amber-950 border-amber-300';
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
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [personFilter, setPersonFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<number | 'ALL'>('ALL');
  const [pendingOnly, setPendingOnly] = useState<boolean>(false);

  // Add / Edit modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingRowNumber, setEditingRowNumber] = useState<number | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});

  async function fetchDocs(silent = false, targetSheet = selectedSheet) {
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
        err instanceof Error ? err.message : 'Unable to sync Admin Communications Tracker.'
      );
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useEffect(() => {
    setStatusFilter('ALL');
    setPersonFilter('ALL');
    setMonthFilter('ALL');
    fetchDocs(false, selectedSheet);
    const interval = setInterval(() => fetchDocs(true, selectedSheet), 30000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSheet]);

  const receivedDateCol = useMemo(
    () =>
      headers.find((h) => /^incoming — date$/i.test(h)) ||
      headers.find((h) => /^date$/i.test(h)) ||
      headers.find((h) => /release date/i.test(h)) ||
      headers.find((h) => /date/i.test(h)) ||
      '',
    [headers]
  );

  const releaseDateCol = useMemo(
    () => headers.find((h) => /date of release/i.test(h)) || '',
    [headers]
  );

  const statusCol = useMemo(
    () => headers.find((h) => /\bstatus\b/i.test(h)) || '',
    [headers]
  );

  const personCol = useMemo(
    () => headers.find((h) => /forwarded to|acted by|released by/i.test(h)) || '',
    [headers]
  );

  const dmsCol = useMemo(
    () => headers.find((h) => /dms no/i.test(h)) || '',
    [headers]
  );

  // Monthly Received vs Released stats for the visual chart
  const monthlyStats = useMemo(() => {
    const counts = MONTH_LABELS.map((label, idx) => ({
      idx,
      label,
      received: 0,
      released: 0,
    }));

    rows.forEach((row) => {
      const recRaw = receivedDateCol ? String(row[receivedDateCol] ?? '') : '';
      const relRaw = releaseDateCol ? String(row[releaseDateCol] ?? '') : '';
      const st = statusCol ? String(row[statusCol] ?? '') : '';

      const recMonth = parseMonthIndex(recRaw);
      if (recMonth !== null) {
        counts[recMonth].received += 1;
      }

      const relMonth = parseMonthIndex(relRaw);
      if (relMonth !== null) {
        counts[relMonth].released += 1;
      } else if (isDoneStatus(st) && recMonth !== null) {
        counts[recMonth].released += 1;
      }
    });

    const maxVal = Math.max(1, ...counts.map((c) => Math.max(c.received, c.released)));
    return { counts, maxVal };
  }, [rows, receivedDateCol, releaseDateCol, statusCol]);

  const statusOptions = useMemo(() => {
    if (!statusCol) return [];
    return Array.from(
      new Set(rows.map((r) => String(r[statusCol] ?? '').trim()).filter(Boolean))
    ).sort();
  }, [rows, statusCol]);

  const personOptions = useMemo(() => {
    if (!personCol) return [];
    return Array.from(
      new Set(rows.map((r) => String(r[personCol] ?? '').trim()).filter(Boolean))
    ).sort();
  }, [rows, personCol]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      const st = statusCol ? String(row[statusCol] ?? '').trim() : '';
      const rel = releaseDateCol ? String(row[releaseDateCol] ?? '').trim() : '';
      const rec = receivedDateCol ? String(row[receivedDateCol] ?? '').trim() : '';

      if (monthFilter !== 'ALL') {
        const mRec = parseMonthIndex(rec);
        const mRel = parseMonthIndex(rel);
        if (mRec !== monthFilter && mRel !== monthFilter) return false;
      }
      if (statusCol && statusFilter !== 'ALL' && st !== statusFilter) {
        return false;
      }
      if (
        personCol &&
        personFilter !== 'ALL' &&
        String(row[personCol] ?? '').trim() !== personFilter
      ) {
        return false;
      }
      if (pendingOnly && (isDoneStatus(st) || Boolean(rel))) {
        return false;
      }
      if (!q) return true;
      return headers.some((h) =>
        String(row[h] ?? '')
          .toLowerCase()
          .includes(q)
      );
    });
  }, [
    rows,
    headers,
    receivedDateCol,
    statusCol,
    personCol,
    releaseDateCol,
    monthFilter,
    statusFilter,
    personFilter,
    pendingOnly,
    searchQuery,
  ]);

  const summary = useMemo(() => {
    const total = filteredRows.length;
    let completed = 0;
    let withDms = 0;

    filteredRows.forEach((row) => {
      const st = statusCol ? String(row[statusCol] ?? '').trim() : '';
      const rel = releaseDateCol ? String(row[releaseDateCol] ?? '').trim() : '';
      if (isDoneStatus(st) || Boolean(rel)) completed += 1;
      if (dmsCol && String(row[dmsCol] ?? '').trim()) withDms += 1;
    });

    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      total,
      completed,
      pending: Math.max(0, total - completed),
      withDms,
      pct,
    };
  }, [filteredRows, statusCol, releaseDateCol, dmsCol]);

  function openAddModal() {
    const empty: Record<string, string> = {};
    headers.forEach((h) => (empty[h] = ''));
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
    setStatusMsg('');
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
      setStatusMsg(
        action === 'add'
          ? `New record saved to "${activeSheetName || selectedSheet}" in real time.`
          : `Row #${editingRowNumber} in "${activeSheetName || selectedSheet}" updated in real time.`
      );
      setIsModalOpen(false);
      await fetchDocs(true, selectedSheet);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save error.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteEntry(row: DocRow) {
    const rowNumber = Number(row._rowNumber || 0);
    if (!rowNumber) return;
    const label = String(row[headers[1]] || row[headers[0]] || `Row #${rowNumber}`);
    if (
      !window.confirm(
        `Delete record "${label}" (Row #${rowNumber}) from "${activeSheetName}"?`
      )
    ) {
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    setStatusMsg('');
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
      setStatusMsg(`Row #${rowNumber} deleted from "${activeSheetName}" in real time.`);
      await fetchDocs(true, selectedSheet);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete error.');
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
    a.download = `pdmu-${safeTab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleClearFilters() {
    setSearchQuery('');
    setStatusFilter('ALL');
    setPersonFilter('ALL');
    setMonthFilter('ALL');
    setPendingOnly(false);
  }

  return (
    <div className="space-y-6 text-slate-900">
      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 border-t-4 border-t-[#061534] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block rounded-full bg-[#061534] px-3 py-1 text-xs font-semibold text-amber-300">
                OFFICE COMMUNICATIONS &amp; DOCUMENT TRACKER
              </span>
              <span
                className={`inline-block rounded-full border px-3 py-1 text-xs font-bold ${
                  mode === 'apps_script'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-amber-300 bg-amber-50 text-[#061534]'
                }`}
              >
                {mode === 'apps_script'
                  ? 'Two-Way Real-Time Sync (All Tabs)'
                  : 'CSV Preview Mode (1st Tab Only)'}
              </span>
              {activeSheetName && (
                <span className="inline-block rounded-full bg-slate-100 border border-slate-300 px-3 py-1 text-xs font-bold text-slate-800">
                  Tab: {activeSheetName}
                </span>
              )}
              {adminUsername && (
                <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
                  User: {adminUsername}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-bold text-[#061534]">
              PDMU Incoming, For Action, Outgoing &amp; Internal Docs (2026)
            </h2>
            <p className="text-sm text-slate-700">
              Dedicated office tracker for DMS communications, internal documents without DMS,
              and deadlines — accessible only by Admin and the assigned Records Focal.
              {lastSyncedAt && (
                <span className="ml-2 text-xs font-medium text-slate-500">
                  Last synced: {lastSyncedAt}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <button
                type="button"
                onClick={openAddModal}
                className="rounded-xl bg-[#061534] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d2558] cursor-pointer"
              >
                + Log Document
              </button>
            )}
            <button
              type="button"
              disabled={isLoading}
              onClick={() => fetchDocs(false, selectedSheet)}
              className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-semibold text-[#061534] hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? 'Syncing...' : 'Sync Now'}
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handleExportCsv}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              Export CSV ({filteredRows.length})
            </button>
          </div>
        </div>

        {/* Sheet / Tab Switcher */}
        {sheets.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 mr-1">
              Document Logs:
            </span>
            {sheets.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSelectedSheet(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  (activeSheetName || selectedSheet) === tab
                    ? 'bg-[#061534] text-amber-300 shadow-sm'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}

            <div className="ml-auto flex items-center gap-2">
              <label
                htmlFor="admin-doc-tab-select"
                className="text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Select Sheet:
              </label>
              <select
                id="admin-doc-tab-select"
                value={activeSheetName || selectedSheet}
                onChange={(e) => setSelectedSheet(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#061534] focus:border-[#061534] focus:outline-none cursor-pointer"
              >
                {sheets.map((tab) => (
                  <option key={tab} value={tab}>
                    {tab}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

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

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-[#061534] bg-white p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-600">
            Total Received / Logged
          </div>
          <div className="mt-1 text-2xl font-bold text-[#061534]">
            {isLoading ? 'Loading...' : summary.total}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {monthFilter === 'ALL'
              ? 'All months in selected tab'
              : `Filtered: ${MONTH_LABELS[monthFilter]} 2026`}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-600">
            Completed / Released (Outgoing)
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">
            {isLoading ? 'Loading...' : summary.completed}
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">
            {summary.pct}% completion rate
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 bg-white p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-600">
            Pending / For Action
          </div>
          <div className="mt-1 text-2xl font-bold text-rose-700">
            {isLoading ? 'Loading...' : summary.pending}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Awaiting release or action</div>
        </div>
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-blue-600 bg-white p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-600">With DMS Number</div>
          <div className="mt-1 text-2xl font-bold text-blue-900">
            {isLoading ? 'Loading...' : summary.withDms}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {Math.max(0, summary.total - summary.withDms)} without DMS
          </div>
        </div>
      </div>

      {/* Monthly Received vs Released Bar Chart (Clickable Month Filter) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#061534]">
              Monthly Document Volume (Received vs. Released)
            </h3>
            <p className="text-xs text-slate-500">
              Click any month bar to filter the table below. Click again to show all months.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-[#061534]">
              <span className="h-3 w-3 rounded-sm bg-[#061534]" /> Received
            </span>
            <span className="flex items-center gap-1.5 text-emerald-700">
              <span className="h-3 w-3 rounded-sm bg-emerald-500" /> Released / Completed
            </span>
            {monthFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setMonthFilter('ALL')}
                className="rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-[#061534] hover:bg-amber-100 cursor-pointer"
              >
                Show All Months
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end h-40 pt-4 border-t border-slate-100">
          {monthlyStats.counts.map((m) => {
            const recHeight = Math.round((m.received / monthlyStats.maxVal) * 100);
            const relHeight = Math.round((m.released / monthlyStats.maxVal) * 100);
            const isSelected = monthFilter === m.idx;

            return (
              <button
                key={m.label}
                type="button"
                onClick={() => setMonthFilter(isSelected ? 'ALL' : m.idx)}
                title={`${m.label}: ${m.received} Received, ${m.released} Released`}
                className={`group flex flex-col items-center justify-end h-full rounded-xl p-1.5 transition cursor-pointer ${
                  isSelected
                    ? 'bg-amber-50 ring-2 ring-amber-400'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-end justify-center gap-1 w-full h-24">
                  <div className="flex flex-col items-center justify-end h-full w-3.5">
                    {m.received > 0 && (
                      <span className="text-[9px] font-bold text-[#061534] mb-0.5">
                        {m.received}
                      </span>
                    )}
                    <div
                      className="w-full rounded-t bg-[#061534] transition-all"
                      style={{ height: `${m.received > 0 ? Math.max(8, recHeight) : 0}%` }}
                    />
                  </div>
                  <div className="flex flex-col items-center justify-end h-full w-3.5">
                    {m.released > 0 && (
                      <span className="text-[9px] font-bold text-emerald-700 mb-0.5">
                        {m.released}
                      </span>
                    )}
                    <div
                      className="w-full rounded-t bg-emerald-500 transition-all"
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
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search DMS No., subject, recipient, remarks..."
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:border-[#061534] focus:outline-none lg:col-span-2"
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            disabled={!statusCol}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#061534] focus:outline-none disabled:opacity-50"
          >
            <option value="ALL">All Statuses</option>
            {statusOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            disabled={!personCol}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#061534] focus:outline-none disabled:opacity-50"
          >
            <option value="ALL">
              {personCol ? `All (${personCol})` : 'All Assignees'}
            </option>
            {personOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between gap-2">
            <label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={pendingOnly}
                onChange={(e) => setPendingOnly(e.target.checked)}
                className="accent-[#061534]"
              />
              <span>Pending Only</span>
            </label>
            <button
              type="button"
              onClick={handleClearFilters}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
          <span>
            Showing {filteredRows.length} of {rows.length} records ({headers.length} columns)
          </span>
          <span>Scroll horizontally &rarr; to view Incoming, For Action &amp; Outgoing</span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs text-slate-900">
            <thead className="bg-[#061534] font-semibold uppercase text-amber-300">
              <tr>
                <th className="px-3 py-2.5 whitespace-nowrap">#</th>
                {headers.map((header, idx) => {
                  const tone = getSectionTone(header);
                  const toneBg =
                    tone === 'action'
                      ? 'bg-[#0d2558]'
                      : tone === 'outgoing'
                      ? 'bg-[#14326b]'
                      : '';
                  return (
                    <th
                      key={`${header}-${idx}`}
                      className={`px-3 py-2.5 whitespace-nowrap ${toneBg}`}
                    >
                      {header}
                    </th>
                  );
                })}
                {canWrite && <th className="px-3 py-2.5 whitespace-nowrap">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white text-slate-900">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={headers.length + (canWrite ? 2 : 1)}
                    className="px-3 py-8 text-center font-medium text-[#061534]"
                  >
                    Fetching live office communication records from Google Sheet...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={headers.length + (canWrite ? 2 : 1)}
                    className="px-3 py-6 text-center font-medium text-slate-700"
                  >
                    No communication records match your current filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, rIdx) => (
                  <tr
                    key={`doc-${row._rowNumber || rIdx}`}
                    className="hover:bg-amber-50/50"
                  >
                    <td className="px-3 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                      {rIdx + 1}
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
                    {canWrite && (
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
                          disabled={isSaving}
                          onClick={() => handleDeleteEntry(row)}
                          className="text-rose-700 hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && canWrite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 text-slate-900 shadow-xl">
            <h3 className="text-lg font-bold text-[#061534]">
              {editingRowNumber
                ? `Edit Record — ${activeSheetName} (Row #${editingRowNumber})`
                : `Log New Document — ${activeSheetName}`}
            </h3>
            <form onSubmit={handleSaveEntry} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {headers.map((header, idx) => {
                const isLongField = /subject|description|remarks|activity/i.test(header);
                return (
                  <div
                    key={`${header}-${idx}`}
                    className={isLongField ? 'sm:col-span-2' : ''}
                  >
                    <label className="mb-1 block text-xs font-bold text-slate-800">
                      {header}
                    </label>
                    {isLongField ? (
                      <textarea
                        rows={2}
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
                );
              })}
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
                  {isSaving ? 'Saving...' : 'Save to Google Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
