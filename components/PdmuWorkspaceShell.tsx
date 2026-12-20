'use client';

import React, { useMemo, useState } from 'react';

export type ProvinceCode = 'ADN' | 'ADS' | 'PDI' | 'SDN' | 'SDS';

export interface PdmuTrackerRow {
  id?: string;
  projectCode?: string;
  municipality?: string;
  province?: string;
  projectName?: string;
  nationalSubsidy?: string;
  status?: string;
  lackingDocuments?: string;
  remarks?: string;
  [key: string]: unknown;
}

interface PdmuWorkspaceShellProps {
  role: 'admin' | 'focal' | string;
  username: string;
  assignedProvince?: string;
  canSwitchProvince?: boolean;
  activeProvince?: ProvinceCode;
  onProvinceChange?: (province: ProvinceCode) => void;
  rows?: PdmuTrackerRow[];
  lastSyncedLabel?: string;
  isSyncing?: boolean;
  onSyncNow?: () => void | Promise<void>;
  onAddEntry?: () => void;
  onEditRow?: (row: PdmuTrackerRow, index: number) => void;
  onGenerateLetter?: (row?: PdmuTrackerRow, index?: number) => void;
  onSignOut: () => void | Promise<void>;
}

type NavSection = 'all' | 'lacking' | 'complete';

const PROVINCE_OPTIONS: { code: ProvinceCode; label: string; fullName: string }[] = [
  { code: 'ADN', label: 'ADN', fullName: 'Agusan del Norte' },
  { code: 'ADS', label: 'ADS', fullName: 'Agusan del Sur' },
  { code: 'PDI', label: 'PDI', fullName: 'Dinagat Islands' },
  { code: 'SDN', label: 'SDN', fullName: 'Surigao del Norte' },
  { code: 'SDS', label: 'SDS', fullName: 'Surigao del Sur' },
];

function toProvinceCode(raw?: string): ProvinceCode {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'adn' || val.includes('agusan del norte')) return 'ADN';
  if (val === 'ads' || val.includes('agusan del sur')) return 'ADS';
  if (val === 'pdi' || val.includes('dinagat')) return 'PDI';
  if (val === 'sds' || val.includes('surigao del sur')) return 'SDS';
  return 'SDN';
}

function pickText(row: PdmuTrackerRow, keys: string[]): string {
  for (const k of keys) {
    const val = row[k];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export default function PdmuWorkspaceShell({
  role,
  username,
  assignedProvince,
  canSwitchProvince,
  activeProvince,
  onProvinceChange,
  rows = [],
  lastSyncedLabel,
  isSyncing = false,
  onSyncNow,
  onAddEntry,
  onEditRow,
  onGenerateLetter,
  onSignOut,
}: PdmuWorkspaceShellProps) {
  const [activeNav, setActiveNav] = useState<NavSection>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [internalProvince, setInternalProvince] = useState<ProvinceCode>(() =>
    toProvinceCode(activeProvince || assignedProvince)
  );

  const isAdmin = role.toLowerCase() === 'admin';
  const allowProvinceSwitch =
    canSwitchProvince ?? (isAdmin || (assignedProvince || '').trim().toUpperCase() === 'ALL');
  const currentProvince = activeProvince || internalProvince;

  function handleProvinceSelect(next: ProvinceCode) {
    if (!allowProvinceSwitch) return;
    setInternalProvince(next);
    onProvinceChange?.(next);
    setSelectedMunicipality('ALL');
    setSelectedStatus('ALL');
  }

  const normalizedRows = useMemo(() => {
    return rows.map((row, idx) => {
      const code = pickText(row, ['projectCode', 'Project Code', 'PROJECT CODE', 'code', 'id']);
      const municipality = pickText(row, [
        'municipality',
        'City/Municipality',
        'CITY/MUNICIPALITY',
        'lgu',
      ]);
      const province = pickText(row, ['province', 'Province', 'PROVINCE']);
      const projectName = pickText(row, [
        'projectName',
        'Project Name',
        'PROJECT NAME',
        'Project Title',
        'title',
      ]);
      const nationalSubsidy = pickText(row, [
        'nationalSubsidy',
        'National Subsidy',
        'NATIONAL SUBSIDY',
        'Subsidy',
      ]);
      const status = pickText(row, [
        'status',
        'Status in Subaybayan',
        'STATUS IN SUBAYBAYAN',
        'Status',
      ]);
      const lackingDocuments = pickText(row, [
        'lackingDocuments',
        'Lacking Documents',
        'LACKING DOCUMENTS',
        'lacking_docs',
      ]);
      const remarks = pickText(row, ['remarks', 'Remarks', 'REMARKS']);

      const hasLacking =
        lackingDocuments !== '' &&
        lackingDocuments !== '—' &&
        lackingDocuments.toLowerCase() !== 'none' &&
        lackingDocuments.toLowerCase() !== 'n/a';

      return {
        raw: row,
        index: idx,
        code,
        municipality,
        province,
        projectName,
        nationalSubsidy,
        status,
        lackingDocuments,
        remarks,
        hasLacking,
      };
    });
  }, [rows]);

  const municipalities = useMemo(() => {
    const set = new Set<string>();
    normalizedRows.forEach((r) => {
      if (r.municipality) set.add(r.municipality);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [normalizedRows]);

  const statuses = useMemo(() => {
    const set = new Set<string>();
    normalizedRows.forEach((r) => {
      if (r.status) set.add(r.status);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [normalizedRows]);

  const totalCount = normalizedRows.length;
  const lackingCount = normalizedRows.filter((r) => r.hasLacking).length;
  const completeCount = totalCount - lackingCount;

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return normalizedRows.filter((item) => {
      if (activeNav === 'lacking' && !item.hasLacking) return false;
      if (activeNav === 'complete' && item.hasLacking) return false;
      if (selectedMunicipality !== 'ALL' && item.municipality !== selectedMunicipality) {
        return false;
      }
      if (selectedStatus !== 'ALL' && item.status !== selectedStatus) {
        return false;
      }
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.municipality.toLowerCase().includes(q) ||
        item.projectName.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q) ||
        item.lackingDocuments.toLowerCase().includes(q) ||
        item.remarks.toLowerCase().includes(q)
      );
    });
  }, [normalizedRows, activeNav, selectedMunicipality, selectedStatus, searchTerm]);

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between bg-[#061534] text-white">
      <div className="p-4 space-y-5">
        <div className="border-b border-white/10 pb-4">
          <span className="inline-block rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
            DILG Caraga • PDMU
          </span>
          <h2 className="mt-2 text-base font-black tracking-tight text-white">
            {isAdmin ? 'Admin Workspace' : 'Focal Workspace'}
          </h2>
          <p className="text-[11px] text-slate-300">
            {allowProvinceSwitch
              ? `Regional Monitoring • ${currentProvince}`
              : assignedProvince
              ? `Area: ${assignedProvince}`
              : 'Assigned Area View'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onAddEntry?.();
          }}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs uppercase tracking-wider py-2.5 px-3 shadow-sm transition cursor-pointer"
        >
          <span>+ Add Entry</span>
        </button>

        <nav className="space-y-1" aria-label="Workspace navigation">
          <button
            type="button"
            onClick={() => {
              setActiveNav('all');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
              activeNav === 'all'
                ? 'bg-white/15 text-amber-300 border-l-4 border-amber-400'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <span>All Projects</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
              {totalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveNav('lacking');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
              activeNav === 'lacking'
                ? 'bg-white/15 text-amber-300 border-l-4 border-amber-400'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <span>With Lacking Docs</span>
            <span className="rounded-full bg-rose-500/25 text-rose-200 px-2 py-0.5 text-[10px]">
              {lackingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveNav('complete');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
              activeNav === 'complete'
                ? 'bg-white/15 text-amber-300 border-l-4 border-amber-400'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <span>Complete / No Lacking</span>
            <span className="rounded-full bg-emerald-500/20 text-emerald-200 px-2 py-0.5 text-[10px]">
              {completeCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onGenerateLetter?.();
            }}
            className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10 transition cursor-pointer"
          >
            <span>Generate LGU Letter</span>
            <span className="text-[10px] font-extrabold text-amber-300">
              ({filteredRows.length})
            </span>
          </button>
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 space-y-2.5 bg-[#041028]">
        <div className="text-[11px]">
          <div className="text-slate-400">Signed in as</div>
          <div className="font-bold text-white truncate">{username}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSyncNow?.()}
            disabled={isSyncing}
            className="flex-1 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 px-2.5 py-1.5 text-[11px] font-bold text-white transition cursor-pointer disabled:opacity-60"
          >
            {isSyncing ? 'Syncing...' : 'Sync Now'}
          </button>
          <button
            type="button"
            onClick={() => onSignOut()}
            className="rounded-lg bg-rose-600/90 hover:bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-[760px] w-full rounded-2xl border border-slate-200 bg-[#f4f6fb] shadow-md overflow-hidden flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:block w-64 shrink-0 border-r border-[#061534]/20">
        {sidebarBody}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-64 max-w-[80vw] h-full shadow-xl">{sidebarBody}</div>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-slate-950/50 cursor-pointer"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Search & Action Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-[#061534]"
            >
              Menu
            </button>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search project code, LGU, project name, status, or remarks..."
              className="w-full max-w-lg rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:border-[#061534] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allowProvinceSwitch ? (
              <select
                aria-label="Province Workspace"
                value={currentProvince}
                onChange={(e) => handleProvinceSelect(e.target.value as ProvinceCode)}
                className="rounded-xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-[#061534] focus:outline-none cursor-pointer"
              >
                {PROVINCE_OPTIONS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.label} — {p.fullName}
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-full bg-amber-100 border border-amber-300 text-[#061534] px-3 py-1 text-[11px] font-extrabold">
                {assignedProvince || currentProvince}
              </span>
            )}
            <span className="rounded-full bg-[#061534] text-amber-300 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide">
              {isAdmin ? 'Admin' : 'PDMU Focal'}
            </span>
            {lastSyncedLabel && (
              <span className="text-[11px] text-slate-500">
                Last synced: {lastSyncedLabel}
              </span>
            )}
            <button
              type="button"
              onClick={() => onSyncNow?.()}
              disabled={isSyncing}
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#061534] transition cursor-pointer disabled:opacity-60"
            >
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </button>
            <button
              type="button"
              onClick={() => onGenerateLetter?.()}
              className="rounded-xl bg-[#061534] hover:bg-[#0d2558] text-white px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer"
            >
              Generate LGU Letter ({filteredRows.length})
            </button>
          </div>
        </header>

        <div className="p-4 sm:p-6 space-y-5 flex-1">
          {/* Quick Summary Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setActiveNav('all')}
              className="text-left rounded-2xl border border-slate-200 border-t-4 border-t-[#061534] bg-white p-4 shadow-sm hover:shadow transition cursor-pointer"
            >
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Total Projects
              </div>
              <div className="mt-1 text-2xl font-black text-[#061534]">{totalCount}</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('lacking')}
              className="text-left rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 bg-white p-4 shadow-sm hover:shadow transition cursor-pointer"
            >
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                With Lacking Documents
              </div>
              <div className="mt-1 text-2xl font-black text-rose-700">{lackingCount}</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('complete')}
              className="text-left rounded-2xl border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-4 shadow-sm hover:shadow transition cursor-pointer"
            >
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Complete / No Lacking
              </div>
              <div className="mt-1 text-2xl font-black text-emerald-700">{completeCount}</div>
            </button>
          </section>

          {/* Filter Dropdowns */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedMunicipality}
                onChange={(e) => setSelectedMunicipality(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#061534] focus:outline-none"
              >
                <option value="ALL">All Cities / Municipalities</option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#061534] focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                {statuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500">
              Showing <span className="font-bold text-[#061534]">{filteredRows.length}</span> of{' '}
              <span className="font-bold text-[#061534]">{totalCount}</span> records
            </div>
          </section>

          {/* Main Records Table */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#061534] text-amber-300 text-[11px] font-black uppercase tracking-wider">
                    <th className="py-3 px-3.5">Project Code</th>
                    <th className="py-3 px-3.5">City/Municipality</th>
                    <th className="py-3 px-3.5">Project Name</th>
                    <th className="py-3 px-3.5">National Subsidy</th>
                    <th className="py-3 px-3.5">Status in Subaybayan</th>
                    <th className="py-3 px-3.5">Lacking Documents</th>
                    <th className="py-3 px-3.5">Remarks</th>
                    <th className="py-3 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 px-4 text-center text-slate-500">
                        Walay records nga mo-match sa imong search o filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((item) => (
                      <tr
                        key={`${item.code || 'row'}-${item.index}`}
                        className="hover:bg-amber-50/40 transition"
                      >
                        <td className="py-3 px-3.5 font-mono text-[11px] font-bold text-[#061534] whitespace-nowrap">
                          {item.code || '—'}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          {item.municipality || '—'}
                        </td>
                        <td className="py-3 px-3.5 font-semibold text-slate-900 max-w-xs">
                          {item.projectName || '—'}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          {item.nationalSubsidy || '—'}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          {item.status ? (
                            <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-[#061534]">
                              {item.status}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-3.5">
                          {item.hasLacking ? (
                            <span className="rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                              {item.lackingDocuments}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-3.5">{item.remarks || '—'}</td>
                        <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => onEditRow?.(item.raw, item.index)}
                            className="font-bold text-[#061534] hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onGenerateLetter?.(item.raw, item.index)}
                            className="font-bold text-amber-700 hover:underline cursor-pointer"
                          >
                            Letter
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
