'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

interface FocalAccount {
  label: string;
  province: string; // 'ALL' for Regional
  code: string;
  email: string;
}

interface PulseProjectRow {
  [key: string]: unknown;
}

interface LackingDocEntry {
  documentName: string;
  remark: string;
}

interface LackingDocRecord {
  projectCode: string;
  projectTitle?: string;
  program?: string;
  year?: string;
  province?: string;
  municipality?: string;
  barangay?: string;
  lackingDocs: LackingDocEntry[];
}

const FOCAL_ACCOUNTS: FocalAccount[] = [
  {
    label: 'PDMU Regional Focal (All Provinces)',
    province: 'ALL',
    code: 'PDMU-REG-2026',
    email: 'pdmu.region13@dilg.gov.ph',
  },
  {
    label: 'Agusan del Norte Focal',
    province: 'Agusan del Norte',
    code: 'PDMU-ADN-2026',
    email: 'pdmu.adn@dilg.gov.ph',
  },
  {
    label: 'Agusan del Sur Focal',
    province: 'Agusan del Sur',
    code: 'PDMU-ADS-2026',
    email: 'pdmu.ads@dilg.gov.ph',
  },
  {
    label: 'Surigao del Norte Focal',
    province: 'Surigao del Norte',
    code: 'PDMU-SDN-2026',
    email: 'pdmu.sdn@dilg.gov.ph',
  },
  {
    label: 'Surigao del Sur Focal',
    province: 'Surigao del Sur',
    code: 'PDMU-SDS-2026',
    email: 'pdmu.sds@dilg.gov.ph',
  },
  {
    label: 'Dinagat Islands Focal',
    province: 'Dinagat Islands',
    code: 'PDMU-PDI-2026',
    email: 'pdmu.pdi@dilg.gov.ph',
  },
];

function getField(row: PulseProjectRow, keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  const rowKeys = Object.keys(row);
  for (const key of keys) {
    const foundKey = rowKeys.find(
      (rk) => rk.trim().toLowerCase() === key.trim().toLowerCase()
    );
    if (foundKey) {
      const val = row[foundKey];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
  }
  return '';
}

function normalizeProvince(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^province of\s+/i, '')
    .trim();
}

export default function TeamAccessPage() {
  const [selectedPreset, setSelectedPreset] = useState<string>(FOCAL_ACCOUNTS[0].code);
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [showPasscode, setShowPasscode] = useState<boolean>(false);
  const [activeAccount, setActiveAccount] = useState<FocalAccount | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [pulseProjects, setPulseProjects] = useState<PulseProjectRow[]>([]);
  const [lackingByCode, setLackingByCode] = useState<Record<string, LackingDocRecord>>({});
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [lackingError, setLackingError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyLacking, setOnlyLacking] = useState<boolean>(false);
  const [selectedProjectCode, setSelectedProjectCode] = useState<string | null>(null);

  async function loadAllData() {
    setLoadingData(true);
    setDataError(null);
    setLackingError(null);

    try {
      const [pulseRes, lackingRes] = await Promise.all([
        fetch('/api/pulse', { cache: 'no-store' }),
        fetch('/api/lacking-docs', { cache: 'no-store' }),
      ]);

      if (pulseRes.ok) {
        const pulseJson = await pulseRes.json().catch(() => null);
        if (Array.isArray(pulseJson)) {
          setPulseProjects(pulseJson);
        } else if (Array.isArray(pulseJson?.rows)) {
          setPulseProjects(pulseJson.rows);
        } else if (Array.isArray(pulseJson?.projects)) {
          setPulseProjects(pulseJson.projects);
        } else if (Array.isArray(pulseJson?.data)) {
          setPulseProjects(pulseJson.data);
        } else {
          setPulseProjects([]);
        }
      } else {
        setDataError(`Unable to load PULSE data (status ${pulseRes.status}).`);
      }

      const lackingJson = await lackingRes.json().catch(() => ({}));
      if (lackingRes.ok && lackingJson?.ok && lackingJson?.byProjectCode) {
        setLackingByCode(lackingJson.byProjectCode);
      } else {
        setLackingError(
          lackingJson?.error || 'Unable to load PULSE Lacking Docs sheet.'
        );
      }
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Failed to fetch project records.'
      );
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    if (activeAccount) {
      loadAllData();
    }
  }, [activeAccount]);

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const entered = passcodeInput.trim();
    const matched = FOCAL_ACCOUNTS.find(
      (acc) => acc.code.toLowerCase() === entered.toLowerCase()
    );
    if (!matched) {
      setAuthError('Invalid access code. Palihug i-check ang password sa imong area.');
      return;
    }
    setAuthError(null);
    setActiveAccount(matched);
    setPasscodeInput('');
  }

  function handleQuickFill(code: string) {
    setSelectedPreset(code);
    setPasscodeInput(code);
    setAuthError(null);
  }

  const enrichedProjects = useMemo(() => {
    const accountProvinceNorm =
      activeAccount && activeAccount.province !== 'ALL'
        ? normalizeProvince(activeAccount.province)
        : null;

    return pulseProjects
      .map((row, idx) => {
        const code =
          getField(row, ['Project Code/ID', 'Project Code', 'project_code', 'id']) ||
          `ROW-${idx + 1}`;
        const title =
          getField(row, ['Project Title', 'project_title', 'title']) ||
          'Untitled Project';
        const program = getField(row, ['Program', 'program', 'Funding Program']);
        const year = getField(row, ['Year', 'year', 'Funding Year']);
        const province = getField(row, ['Province', 'province']);
        const municipality = getField(row, [
          'City/Municipality',
          'Municipality',
          'city_municipality',
          'municipality',
        ]);
        const barangay = getField(row, ['Barangay', 'barangay']);
        // Status is kept AS IS from PULSE data
        const status =
          getField(row, [
            'Status',
            'Project Status',
            'Implementation Status',
            'status',
            'project_status',
          ]) || 'No Status in PULSE';

        const lackingRecord = lackingByCode[code];
        const lackingDocs: LackingDocEntry[] = Array.isArray(lackingRecord?.lackingDocs)
          ? lackingRecord.lackingDocs
          : [];

        return {
          code,
          title,
          program,
          year,
          province,
          municipality,
          barangay,
          status,
          lackingDocs,
        };
      })
      .filter((proj) => {
        if (!accountProvinceNorm) return true;
        const projProvNorm = normalizeProvince(proj.province);
        return (
          projProvNorm === accountProvinceNorm ||
          projProvNorm.includes(accountProvinceNorm) ||
          accountProvinceNorm.includes(projProvNorm)
        );
      });
  }, [pulseProjects, lackingByCode, activeAccount]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedProjects.filter((proj) => {
      if (onlyLacking && proj.lackingDocs.length === 0) {
        return false;
      }
      if (!q) return true;
      return (
        proj.code.toLowerCase().includes(q) ||
        proj.title.toLowerCase().includes(q) ||
        proj.province.toLowerCase().includes(q) ||
        proj.municipality.toLowerCase().includes(q) ||
        proj.program.toLowerCase().includes(q) ||
        proj.status.toLowerCase().includes(q)
      );
    });
  }, [enrichedProjects, searchQuery, onlyLacking]);

  const activeProject = useMemo(() => {
    if (!filteredProjects.length) return null;
    return (
      filteredProjects.find((p) => p.code === selectedProjectCode) ||
      filteredProjects[0]
    );
  }, [filteredProjects, selectedProjectCode]);

  const totalLackingProjects = useMemo(
    () => enrichedProjects.filter((p) => p.lackingDocs.length > 0).length,
    [enrichedProjects]
  );

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 flex flex-col">
      <div className="bg-[#061534] text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web Portal • DILG Caraga Region XIII • Team Access
      </div>
      <Navbar />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="text-xs font-semibold text-blue-900 hover:underline">
            &larr; Back to Home
          </Link>
          {activeAccount && (
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-950">
                {activeAccount.label}
              </span>
              <button
                type="button"
                onClick={() => setActiveAccount(null)}
                className="text-xs font-bold text-rose-700 hover:underline"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>

        <div className="w-full bg-[#061534] text-white rounded-2xl p-6 sm:p-7 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-2">
            PDMU Focal &amp; Regional Workspace
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Team Access &bull; Project Status &amp; Lacking Documents
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 mt-1">
            Project status gikan sa PULSE (as is) ug lacking documents gikan sa separate PULSE Lacking Docs sheet.
          </p>
        </div>

        {!activeAccount ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6 rounded-2xl border-2 border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-black text-[#061534]">Focal / Regional Sign-In</h2>
              <p className="text-xs text-slate-500 mt-1">
                Isulod ang access code para sa imong probinsya o regional level.
              </p>

              <form onSubmit={handleLogin} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Access Code
                  </label>
                  <div className="relative">
                    <input
                      type={showPasscode ? 'text' : 'password'}
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      required
                      placeholder="e.g., PDMU-REG-2026 or PDMU-ADN-2026"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 pr-12 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-[#061534]"
                    >
                      {showPasscode ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                {authError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full bg-[#061534] hover:bg-[#0d2558] text-white text-xs font-extrabold uppercase tracking-wider py-3 rounded-xl shadow-sm transition cursor-pointer"
                >
                  Open Area Dashboard &rarr;
                </button>
              </form>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
              <h3 className="text-sm font-black text-[#061534]">
                Temporary Access Codes per Area
              </h3>
              <p className="text-xs text-slate-500">
                I-click ang bisan unsang area aron ma-prefill ang temporary code sa testing:
              </p>
              <div className="space-y-2">
                {FOCAL_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.code}
                    type="button"
                    onClick={() => handleQuickFill(acc.code)}
                    className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                      selectedPreset === acc.code
                        ? 'border-[#061534] bg-slate-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-slate-900">{acc.label}</div>
                      <div className="text-[11px] text-slate-500">{acc.email}</div>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-[#061534]">
                      {acc.code}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Scope / Area
                </div>
                <div className="mt-1 text-base font-black text-[#061534]">
                  {activeAccount.province === 'ALL'
                    ? 'Caraga Region (All Provinces)'
                    : activeAccount.province}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Projects Loaded (PULSE)
                </div>
                <div className="mt-1 text-base font-black text-[#061534]">
                  {enrichedProjects.length}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Projects With Lacking Docs
                </div>
                <div className="mt-1 text-base font-black text-amber-800">
                  {totalLackingProjects}
                </div>
              </div>
            </div>

            {dataError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
                {dataError}
              </div>
            )}

            {lackingError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950">
                Lacking Docs Note: {lackingError}
              </div>
            )}

            {/* Filter & Refresh Controls */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-1 flex-wrap items-center gap-3 min-w-[240px]">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Project Code/ID, title, municipality, or status..."
                  className="flex-1 min-w-[220px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-[#061534] focus:outline-none"
                />
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyLacking}
                    onChange={(e) => setOnlyLacking(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>With Lacking Docs Only</span>
                </label>
              </div>

              <button
                type="button"
                onClick={loadAllData}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {loadingData ? 'Refreshing...' : 'Refresh Data'}
              </button>
            </div>

            {/* Split Master-Detail */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Project List */}
              <div className="lg:col-span-6 max-h-[580px] overflow-y-auto pr-1 space-y-2.5">
                {loadingData && enrichedProjects.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-500">
                    Nag-load sa PULSE ug Lacking Docs data...
                  </div>
                ) : filteredProjects.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-500">
                    Walay project nga nakit-an sa imong filter.
                  </div>
                ) : (
                  filteredProjects.map((proj) => {
                    const isSelected = activeProject?.code === proj.code;
                    const lackingCount = proj.lackingDocs.length;

                    return (
                      <button
                        key={proj.code}
                        type="button"
                        onClick={() => setSelectedProjectCode(proj.code)}
                        className={`w-full text-left rounded-2xl border p-4 transition ${
                          isSelected
                            ? 'border-[#061534] bg-white ring-1 ring-[#061534] shadow-sm'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#061534]">
                            {proj.code}
                          </span>

                          <div className="flex items-center gap-1.5">
                            {/* Project Status AS IS from PULSE */}
                            <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-950">
                              {proj.status}
                            </span>

                            {/* Lacking Docs Badge */}
                            {lackingCount > 0 ? (
                              <span className="rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-800">
                                {lackingCount} Lacking
                              </span>
                            ) : (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                Complied
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-1.5 text-sm font-bold text-slate-900 line-clamp-2">
                          {proj.title}
                        </div>

                        <div className="mt-1 text-xs text-slate-500">
                          {[proj.program, proj.year, proj.municipality, proj.province]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Right Detail & Lacking Documents Panel */}
              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
                  {activeProject ? (
                    <>
                      <div className="border-b border-slate-100 pb-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#061534]">
                            {activeProject.code}
                          </span>
                          <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-xs font-bold text-blue-950">
                            Status: {activeProject.status}
                          </span>
                        </div>

                        <h2 className="mt-2 text-lg font-black text-slate-900">
                          {activeProject.title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-600">
                          {[
                            activeProject.program,
                            activeProject.year,
                            activeProject.barangay,
                            activeProject.municipality,
                            activeProject.province,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      </div>

                      <div className="mt-4">
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <h3 className="text-xs font-black uppercase tracking-wider text-[#061534]">
                            Lacking Documents ({activeProject.lackingDocs.length})
                          </h3>
                          <span className="text-[11px] text-slate-400">
                            Blank cells = Complied
                          </span>
                        </div>

                        {activeProject.lackingDocs.length === 0 ? (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
                            Walay lacking document nga naka-marka para sa project nga kini (all checklist cells are blank / complied).
                          </div>
                        ) : (
                          <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
                            {activeProject.lackingDocs.map((doc, i) => (
                              <div
                                key={`${doc.documentName}-${i}`}
                                className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3"
                              >
                                <div className="text-xs font-bold text-slate-900">
                                  {doc.documentName}
                                </div>
                                <div className="mt-0.5 text-[11px] font-semibold text-rose-800">
                                  {doc.remark}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Pag-select og project sa wala aron makita ang detalye ug lacking documents.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
