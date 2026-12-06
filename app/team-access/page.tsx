'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { detectProjectGaps, PDMU_FOCAL_USERS, type FocalUser } from '@/lib/pdmuFocal';

function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      if (currentCell.length > 0 || currentRow.length > 0) {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      }
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows;
}

function normalizeHeader(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseAmount(raw?: string): number {
  if (!raw) return 0;
  const num = parseFloat(raw.replace(/[^0-9.-]+/g, ''));
  return Number.isNaN(num) ? 0 : num;
}

function formatPeso(val: number): string {
  return '₱' + val.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function TeamAccessWorkspacePage() {
  const [rows, setRows] = useState<string[][]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeUser, setActiveUser] = useState<FocalUser | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [showExecSummary, setShowExecSummary] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch('/api/pulse', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          let msg = 'Napakyas pag-load sa PULSE data.';
          try {
            const data = await res.json();
            if (data?.error) msg = data.error;
          } catch {
            // ignore
          }
          throw new Error(msg);
        }
        return res.text();
      })
      .then((text) => {
        if (!active) return;
        const parsed = parseCsv(text).filter((r) => r.some((cell) => cell !== ''));
        setRows(parsed);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message || 'Adunay error sa pag-load sa data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const headers = useMemo(() => rows[0] ?? [], [rows]);
  const dataRows = useMemo(() => rows.slice(1), [rows]);

  const colIndex = useMemo(() => {
    const map: Record<string, number> = {};
    headers.forEach((h, idx) => {
      const k = normalizeHeader(h);
      if (map[k] === undefined) map[k] = idx;
    });
    return map;
  }, [headers]);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = loginEmail.trim().toLowerCase();
    const matched = PDMU_FOCAL_USERS.find((u) => u.email.toLowerCase() === cleanEmail);

    if (!matched) {
      setLoginError(
        'Wala makit-i ang email sa PDMU Focal list. Pilia ang focal account sa ubos o gamita ang demo email.'
      );
      return;
    }

    if (!accessCode.trim()) {
      setLoginError('Ibutang ang PDMU access code (bisag unsa nga code sa demo).');
      return;
    }

    setLoginError(null);
    setActiveUser(matched);
    setSelectedProvince('All');
    setSelectedMunicipality('All');
  };

  const focalScopedRows = useMemo(() => {
    if (!activeUser) return [];
    if (activeUser.assignedProvinces.length === 0) return dataRows;
    const pIdx = colIndex['province'];
    if (pIdx === undefined) return dataRows;
    const allowed = new Set(activeUser.assignedProvinces.map((p) => p.toLowerCase()));
    return dataRows.filter((r) => allowed.has((r[pIdx] ?? '').trim().toLowerCase()));
  }, [activeUser, dataRows, colIndex]);

  const provinceOptions = useMemo(() => {
    const pIdx = colIndex['province'];
    if (pIdx === undefined) return [];
    const set = new Set<string>();
    focalScopedRows.forEach((r) => {
      if (r[pIdx]) set.add(r[pIdx].trim());
    });
    return Array.from(set).sort();
  }, [focalScopedRows, colIndex]);

  const municipalityOptions = useMemo(() => {
    const pIdx = colIndex['province'];
    const mIdx = colIndex['city/municipality'];
    if (mIdx === undefined) return [];
    const set = new Set<string>();
    focalScopedRows.forEach((r) => {
      const provOk =
        selectedProvince === 'All' ||
        (pIdx !== undefined && (r[pIdx] ?? '').trim() === selectedProvince);
      if (provOk && r[mIdx]) {
        set.add(r[mIdx].trim());
      }
    });
    return Array.from(set).sort();
  }, [focalScopedRows, selectedProvince, colIndex]);

  const filteredRows = useMemo(() => {
    const pIdx = colIndex['province'];
    const mIdx = colIndex['city/municipality'];
    const q = searchQuery.trim().toLowerCase();

    return focalScopedRows.filter((r) => {
      if (
        selectedProvince !== 'All' &&
        pIdx !== undefined &&
        (r[pIdx] ?? '').trim() !== selectedProvince
      ) {
        return false;
      }
      if (
        selectedMunicipality !== 'All' &&
        mIdx !== undefined &&
        (r[mIdx] ?? '').trim() !== selectedMunicipality
      ) {
        return false;
      }
      if (q && !r.some((cell) => cell.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [focalScopedRows, selectedProvince, selectedMunicipality, searchQuery, colIndex]);

  const municipalityBreakdown = useMemo(() => {
    const mIdx = colIndex['city/municipality'];
    const pIdx = colIndex['province'];
    const sIdx = colIndex['status'];
    const subIdx = colIndex['national subsidy'];
    const faIdx =
      colIndex['financial accomplishment 2'] !== undefined
        ? colIndex['financial accomplishment 2']
        : colIndex['financial accomplishment'];

    const map = new Map<
      string,
      {
        municipality: string;
        province: string;
        total: number;
        completed: number;
        ongoing: number;
        issues: number;
        subsidy: number;
        finAccomplishment: number;
      }
    >();

    filteredRows.forEach((row) => {
      const muni = mIdx !== undefined && row[mIdx] ? row[mIdx].trim() : 'Unspecified LGU';
      const prov = pIdx !== undefined && row[pIdx] ? row[pIdx].trim() : 'Unspecified Province';
      const st = sIdx !== undefined ? (row[sIdx] ?? '').toLowerCase() : '';
      const sub = subIdx !== undefined ? parseAmount(row[subIdx]) : 0;
      const fa = faIdx !== undefined ? parseAmount(row[faIdx]) : 0;

      const current = map.get(muni) ?? {
        municipality: muni,
        province: prov,
        total: 0,
        completed: 0,
        ongoing: 0,
        issues: 0,
        subsidy: 0,
        finAccomplishment: 0,
      };

      current.total += 1;
      current.subsidy += sub;
      current.finAccomplishment += fa;

      if (st.includes('completed')) current.completed += 1;
      else if (st.includes('on-going') || st.includes('ongoing')) current.ongoing += 1;

      if (
        st.includes('terminated') ||
        st.includes('cancelled') ||
        st.includes('preparation') ||
        st.includes('ntp') ||
        st.includes('noa') ||
        !fa
      ) {
        current.issues += 1;
      }

      map.set(muni, current);
    });

    return Array.from(map.values()).sort((a, b) => a.municipality.localeCompare(b.municipality));
  }, [filteredRows, colIndex]);

  const gaps = useMemo(
    () => detectProjectGaps(headers, filteredRows, normalizeHeader),
    [headers, filteredRows]
  );

  const summaryStats = useMemo(() => {
    const subIdx = colIndex['national subsidy'];
    const faIdx =
      colIndex['financial accomplishment 2'] !== undefined
        ? colIndex['financial accomplishment 2']
        : colIndex['financial accomplishment'];
    const sIdx = colIndex['status'];

    let totalSubsidy = 0;
    let totalFa = 0;
    let completed = 0;
    let ongoing = 0;

    filteredRows.forEach((r) => {
      if (subIdx !== undefined) totalSubsidy += parseAmount(r[subIdx]);
      if (faIdx !== undefined) totalFa += parseAmount(r[faIdx]);
      const st = sIdx !== undefined ? (r[sIdx] ?? '').toLowerCase() : '';
      if (st.includes('completed')) completed += 1;
      else if (st.includes('on-going') || st.includes('ongoing')) ongoing += 1;
    });

    return {
      totalProjects: filteredRows.length,
      completed,
      ongoing,
      totalSubsidy,
      totalFa,
      gapCount: gaps.length,
    };
  }, [filteredRows, gaps, colIndex]);

  const scopeLabel =
    selectedMunicipality !== 'All'
      ? `${selectedMunicipality}${selectedProvince !== 'All' ? `, ${selectedProvince}` : ''}`
      : selectedProvince !== 'All'
      ? selectedProvince
      : activeUser?.assignedProvinces.length
      ? activeUser.assignedProvinces.join(', ')
      : 'Caraga Region XIII (All Provinces)';

  const plainExecutiveSummary = useMemo(() => {
    const lines = [
      `EXECUTIVE SUMMARY BRIEF (FOR MLGOO / MAYOR)`,
      `Area / Scope: ${scopeLabel}`,
      `Prepared by: ${activeUser?.name ?? 'PDMU Focal'}`,
      `--------------------------------------------------`,
      `Total Projects: ${summaryStats.totalProjects}`,
      `Completed: ${summaryStats.completed} | On-Going: ${summaryStats.ongoing}`,
      `Total National Subsidy: ${formatPeso(summaryStats.totalSubsidy)}`,
      `Financial Accomplishment (FA2): ${formatPeso(summaryStats.totalFa)}`,
      `Projects with Gaps / Pending Action: ${summaryStats.gapCount}`,
      ``,
      `MGA KULANG / ACTION ITEMS:`,
      ...(gaps.length === 0
        ? ['Walay nakit-ang major gaps o missing items sa napiling scope.']
        : gaps
            .slice(0, 25)
            .map(
              (g, i) =>
                `${i + 1}. [${g.code}] ${g.title} (${g.municipality}) — ${g.issues.join('; ')}`
            )),
    ];
    return lines.join('\n');
  }, [scopeLabel, activeUser, summaryStats, gaps]);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(plainExecutiveSummary);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setCopiedSummary(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.1 • DILG Caraga Region XIII
      </div>
      <Navbar />

      <main className="flex-1 w-full max-w-full mx-auto px-4 sm:px-6 lg:px-10 py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="text-xs font-semibold text-blue-800 hover:underline">
            ← Back to Home
          </Link>
          {activeUser && (
            <button
              type="button"
              onClick={() => {
                setActiveUser(null);
                setShowExecSummary(false);
              }}
              className="text-xs font-bold text-rose-700 hover:underline"
            >
              Sign Out ({activeUser.name})
            </button>
          )}
        </div>

        <div className="w-full bg-blue-950 text-white rounded-2xl p-6 sm:p-8 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-3">
            PDMU Focal Workspace
          </span>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
            Provincial Focal Dashboard &amp; MLGOO/Mayor Brief
          </h1>
          <p className="text-sm text-slate-200 mt-1.5">
            Area-of-responsibility tracking per municipality, project gap detection, and 1-click executive summary.
          </p>
        </div>

        {loading && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
            Nag-load og PULSE project records...
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-5 text-sm text-red-800 mb-6">
            {error}
          </div>
        )}

        {!loading && !error && !activeUser && (
          <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <h2 className="text-lg font-extrabold text-blue-950">PDMU Focal Sign-In</h2>
            <p className="text-xs text-slate-600 mt-1">
              Mag-login gamit ang PDMU focal account aron makita ang updates per municipality sa imong assigned province.
            </p>

            <form onSubmit={handleLoginSubmit} className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">PDMU Email</label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="adn.pdmu@dilgcaraga.gov.ph"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Access Code</label>
                <input
                  type="password"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Enter access code"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>

              {loginError && (
                <div className="sm:col-span-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                  {loginError}
                </div>
              )}

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition"
                >
                  Login to My Area Dashboard →
                </button>
              </div>
            </form>

            <div className="mt-7 pt-6 border-t border-slate-200">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                Quick Focal Account Switcher (Caraga Region XIII)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {PDMU_FOCAL_USERS.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => {
                      setActiveUser(user);
                      setSelectedProvince('All');
                      setSelectedMunicipality('All');
                    }}
                    className="text-left border border-slate-200 hover:border-blue-900 hover:bg-blue-50/40 rounded-xl p-3 transition"
                  >
                    <p className="text-xs font-extrabold text-blue-950">{user.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {user.assignedProvinces.length
                        ? user.assignedProvinces.join(', ')
                        : 'All Provinces (Region)'}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {!loading && !error && activeUser && (
          <>
            <div className="w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 mb-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-block text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-950 px-2.5 py-0.5 rounded-full">
                  {activeUser.role}
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                  {activeUser.name} — <span className="text-blue-900">{scopeLabel}</span>
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowExecSummary((prev) => !prev)}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider px-4 py-2.5 rounded-xl shadow transition"
              >
                {showExecSummary
                  ? 'Hide Executive Summary'
                  : '⚡ 1-Click Executive Summary (MLGOO / Mayor)'}
              </button>
            </div>

            {showExecSummary && (
              <div className="w-full bg-white border-2 border-amber-500 rounded-2xl p-5 sm:p-6 mb-6 shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-700">
                      MLGOO / Mayor Briefing Output
                    </span>
                    <h3 className="text-lg font-extrabold text-blue-950">
                      Executive Summary &amp; Actionable Gaps — {scopeLabel}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
                    >
                      {copiedSummary ? '✓ Copied Summary' : 'Copy Summary'}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold px-3.5 py-2 rounded-xl transition"
                    >
                      Print Brief
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Projects in Scope</p>
                    <p className="text-xl font-black text-slate-900 mt-0.5">
                      {summaryStats.totalProjects}
                    </p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Subsidy / FA2</p>
                    <p className="text-xs font-extrabold text-blue-950 mt-1">
                      {formatPeso(summaryStats.totalFa)} / {formatPeso(summaryStats.totalSubsidy)}
                    </p>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    <p className="text-[10px] font-bold uppercase text-emerald-700">
                      Completed / On-Going
                    </p>
                    <p className="text-xl font-black text-emerald-800 mt-0.5">
                      {summaryStats.completed} / {summaryStats.ongoing}
                    </p>
                  </div>
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-3">
                    <p className="text-[10px] font-bold uppercase text-amber-800">
                      Kulang / Needs Action
                    </p>
                    <p className="text-xl font-black text-amber-900 mt-0.5">
                      {summaryStats.gapCount}
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-100 px-4 py-2.5 text-xs font-extrabold text-slate-800">
                    Mga Kulang / Pending Items nga Ipresentar sa MLGOO o Mayor ({gaps.length})
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {gaps.length === 0 ? (
                      <p className="p-4 text-slate-600">
                        Walay nakit-ang gaps o missing items sa napiling scope.
                      </p>
                    ) : (
                      gaps.map((g, idx) => (
                        <div key={`${g.code}-${idx}`} className="p-3.5 hover:bg-slate-50">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-blue-950">
                              {g.code} — {g.title}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-600">
                              {g.municipality}, {g.province}
                            </span>
                          </div>
                          <p className="text-[11px] text-rose-700 font-medium mt-1">
                            Kulang / Action: {g.issues.join(' • ')}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 mb-6 shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <select
                  value={selectedProvince}
                  onChange={(e) => {
                    setSelectedProvince(e.target.value);
                    setSelectedMunicipality('All');
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white text-slate-900"
                >
                  <option value="All">All Assigned Provinces</option>
                  {provinceOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedMunicipality}
                  onChange={(e) => setSelectedMunicipality(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white text-slate-900"
                >
                  <option value="All">All City/Municipality</option>
                  {municipalityOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search project code, title, status..."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white text-slate-900 lg:col-span-2"
                />
              </div>
            </div>

            <div className="w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-base font-extrabold text-slate-900">
                  Project Updates per Municipality ({municipalityBreakdown.length} LGUs)
                </h3>
                {selectedMunicipality !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedMunicipality('All')}
                    className="text-xs font-bold text-blue-800 hover:underline"
                  >
                    Show All Municipalities
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {municipalityBreakdown.map((item) => {
                  const isSelected = selectedMunicipality === item.municipality;
                  return (
                    <button
                      key={item.municipality}
                      type="button"
                      onClick={() =>
                        setSelectedMunicipality(isSelected ? 'All' : item.municipality)
                      }
                      className={`text-left rounded-xl border p-4 transition ${
                        isSelected
                          ? 'border-blue-950 bg-blue-50/70 ring-2 ring-blue-950/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-blue-950">
                            {item.municipality}
                          </p>
                          <p className="text-[11px] text-slate-500">{item.province}</p>
                        </div>
                        <span className="text-xs font-black bg-slate-100 text-slate-800 px-2.5 py-1 rounded-lg">
                          {item.total} proj
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px]">
                        <div className="bg-emerald-50 text-emerald-800 rounded-lg py-1 font-bold">
                          {item.completed} Done
                        </div>
                        <div className="bg-sky-50 text-sky-800 rounded-lg py-1 font-bold">
                          {item.ongoing} On-Going
                        </div>
                        <div className="bg-amber-50 text-amber-800 rounded-lg py-1 font-bold">
                          {item.issues} Gaps
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-600 mt-3">
                        FA2:{' '}
                        <strong className="text-slate-900">
                          {formatPeso(item.finAccomplishment)}
                        </strong>
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
