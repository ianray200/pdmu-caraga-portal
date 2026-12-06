'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { detectProjectGaps, PDMU_FOCAL_USERS, type FocalUser } from '@/lib/pdmuFocal';

interface FocalCredential {
  username: string;
  password: string;
}

const FOCAL_CREDENTIALS_BY_ID: Record<string, FocalCredential> = {
  regional: { username: 'pdmu.regional', password: 'PDMU-REG-2026' },
  adn: { username: 'pdmu.adn', password: 'PDMU-ADN-2026' },
  ads: { username: 'pdmu.ads', password: 'PDMU-ADS-2026' },
  sdn: { username: 'pdmu.sdn', password: 'PDMU-SDN-2026' },
  sds: { username: 'pdmu.sds', password: 'PDMU-SDS-2026' },
  pdi: { username: 'pdmu.pdi', password: 'PDMU-PDI-2026' },
};

const GAPS_PER_PAGE = 15;
const LGUS_PER_PAGE = 16;
const PROJECTS_PER_PAGE = 15;

function getCredentialForUser(user: FocalUser): FocalCredential {
  if (FOCAL_CREDENTIALS_BY_ID[user.id.toLowerCase()]) {
    return FOCAL_CREDENTIALS_BY_ID[user.id.toLowerCase()];
  }

  const joined = user.assignedProvinces.join(' ').toLowerCase();
  if (joined.includes('agusan del norte')) {
    return { username: 'pdmu.adn', password: 'PDMU-ADN-2026' };
  }
  if (joined.includes('agusan del sur')) {
    return { username: 'pdmu.ads', password: 'PDMU-ADS-2026' };
  }
  if (joined.includes('surigao del norte')) {
    return { username: 'pdmu.sdn', password: 'PDMU-SDN-2026' };
  }
  if (joined.includes('surigao del sur')) {
    return { username: 'pdmu.sds', password: 'PDMU-SDS-2026' };
  }
  if (joined.includes('dinagat')) {
    return { username: 'pdmu.pdi', password: 'PDMU-PDI-2026' };
  }
  return { username: 'pdmu.regional', password: 'PDMU-REG-2026' };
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
  return name.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function parseAmount(raw?: string): number {
  if (!raw) return 0;
  const num = parseFloat(raw.replace(/[^0-9.-]+/g, ''));
  return Number.isNaN(num) ? 0 : num;
}

function formatPeso(val: number): string {
  return '₱' + val.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

function formatEnglishIssue(rawIssue: string): string {
  const lower = rawIssue.toLowerCase();
  if (lower.includes('walay status')) return 'Missing Project Status';
  if (lower.includes('walay / 0 national subsidy')) return 'Missing or Zero National Subsidy';
  if (lower.includes('walay actual physical accomplishment'))
    return 'Missing Actual Physical Accomplishment';
  if (lower.includes('walay / 0 financial accomplishment 2'))
    return 'Missing or Zero Financial Accomplishment (FA2)';
  return rawIssue;
}

function pickFirstValue(row: string[], colIndex: Record<string, number>, keys: string[]): string {
  for (const key of keys) {
    const idx = colIndex[key];
    if (idx !== undefined && row[idx] && row[idx].trim() !== '') {
      return decodeHtmlEntities(row[idx].trim());
    }
  }
  return '';
}

function findMatchingColumnValue(
  row: string[],
  colIndex: Record<string, number>,
  exactKeys: string[],
  fuzzyPredicates: ((key: string) => boolean)[]
): string {
  const direct = pickFirstValue(row, colIndex, exactKeys);
  if (direct) return direct;

  const entries = Object.entries(colIndex);
  for (const predicate of fuzzyPredicates) {
    for (const [key, idx] of entries) {
      if (predicate(key) && row[idx] && row[idx].trim() !== '') {
        return decodeHtmlEntities(row[idx].trim());
      }
    }
  }

  return '';
}

export default function TeamAccessWorkspacePage() {
  const [rows, setRows] = useState<string[][]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeUser, setActiveUser] = useState<FocalUser | null>(null);
  const [loginUsername, setLoginUsername] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState('All');
  const [selectedProgram, setSelectedProgram] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [gapsPage, setGapsPage] = useState(1);
  const [lguPage, setLguPage] = useState(1);
  const [projectsPage, setProjectsPage] = useState(1);

  const [showExecSummary, setShowExecSummary] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [generatedDate, setGeneratedDate] = useState('');
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setGeneratedDate(
      new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    );
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch('/api/pulse', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          let msg = 'Failed to load PULSE project records.';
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
        setError(err.message || 'An error occurred while loading data.');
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

  const isRegionalLevel = useMemo(() => {
    if (!activeUser) return false;
    const cred = getCredentialForUser(activeUser);
    return (
      cred.username.toLowerCase() === 'pdmu.regional' ||
      activeUser.assignedProvinces.length === 0
    );
  }, [activeUser]);

  const resetPages = () => {
    setGapsPage(1);
    setLguPage(1);
    setProjectsPage(1);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = loginUsername.trim().toLowerCase();

    const matched = PDMU_FOCAL_USERS.find((u) => {
      const cred = getCredentialForUser(u);
      return (
        cred.username.toLowerCase() === cleanUsername ||
        u.id.toLowerCase() === cleanUsername ||
        u.name.toLowerCase() === cleanUsername
      );
    });

    if (!matched) {
      setLoginError('Username not found. Enter a valid PDMU focal username.');
      return;
    }

    const expectedCred = getCredentialForUser(matched);
    if (accessCode.trim() !== expectedCred.password) {
      setLoginError('Invalid temporary password for this account.');
      return;
    }

    setLoginError(null);
    setActiveUser(matched);
    setSelectedProvince('All');
    setSelectedMunicipality('All');
    setSelectedProgram('All');
    resetPages();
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

  const programOptions = useMemo(() => {
    const progIdx = colIndex['program'];
    if (progIdx === undefined) return [];
    const set = new Set<string>();
    focalScopedRows.forEach((r) => {
      if (r[progIdx]) set.add(r[progIdx].trim());
    });
    return Array.from(set).sort();
  }, [focalScopedRows, colIndex]);

  const filteredRows = useMemo(() => {
    const pIdx = colIndex['province'];
    const mIdx = colIndex['city/municipality'];
    const progIdx = colIndex['program'];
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
      if (
        selectedProgram !== 'All' &&
        progIdx !== undefined &&
        (r[progIdx] ?? '').trim() !== selectedProgram
      ) {
        return false;
      }
      if (q && !r.some((cell) => cell.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [
    focalScopedRows,
    selectedProvince,
    selectedMunicipality,
    selectedProgram,
    searchQuery,
    colIndex,
  ]);

  const projectItems = useMemo(() => {
    const faKey =
      colIndex['financial accomplishment 2'] !== undefined
        ? 'financial accomplishment 2'
        : 'financial accomplishment';

    return filteredRows.map((row, index) => {
      const code = findMatchingColumnValue(
        row,
        colIndex,
        [
          'project code',
          'subproject code',
          'prj code',
          'project no',
          'project number',
          'code',
          'project id',
          'id',
        ],
        [
          (k) => k.includes('project code') || k.includes('subproject code'),
          (k) => k === 'code' || k.endsWith(' code') || k === 'project id',
        ]
      );

      const title =
        findMatchingColumnValue(
          row,
          colIndex,
          [
            'project title',
            'subproject title',
            'title',
            'project name',
            'subproject name',
            'name of project',
            'project description',
          ],
          [
            (k) => k.includes('project title') || k.includes('subproject title'),
            (k) => k.includes('project name') || k.includes('title'),
          ]
        ) || 'Untitled Project';

      const program = pickFirstValue(row, colIndex, ['program']) || 'Unspecified Program';
      const municipality =
        pickFirstValue(row, colIndex, ['city/municipality', 'municipality', 'lgu']) ||
        'Unspecified LGU';
      const province =
        pickFirstValue(row, colIndex, ['province']) || 'Unspecified Province';
      const status =
        pickFirstValue(row, colIndex, ['status', 'project status', 'implementation status']) ||
        'Unspecified';
      const subsidy = parseAmount(pickFirstValue(row, colIndex, ['national subsidy', 'subsidy']));
      const fa2 = parseAmount(pickFirstValue(row, colIndex, [faKey]));

      return {
        index,
        code,
        title,
        program,
        municipality,
        province,
        status,
        subsidy,
        fa2,
      };
    });
  }, [filteredRows, colIndex]);

  const totalProjectPages = Math.max(1, Math.ceil(projectItems.length / PROJECTS_PER_PAGE));
  const safeProjectPage = Math.min(projectsPage, totalProjectPages);
  const paginatedProjects = useMemo(() => {
    const start = (safeProjectPage - 1) * PROJECTS_PER_PAGE;
    return projectItems.slice(start, start + PROJECTS_PER_PAGE);
  }, [projectItems, safeProjectPage]);

  const municipalityBreakdown = useMemo(() => {
    const mIdx = colIndex['city/municipality'];
    const pIdx = colIndex['province'];
    const sIdx = colIndex['status'];
    const subIdx = colIndex['national subsidy'];
    const faIdx =
      colIndex['financial accomplishment 2'] !== undefined
        ? colIndex['financial accomplishment 2']
        : colIndex['financial accomplishment'];

    const groupedRows = new Map<string, { municipality: string; province: string; rows: string[][] }>();

    filteredRows.forEach((row) => {
      const muni = mIdx !== undefined && row[mIdx] ? row[mIdx].trim() : 'Unspecified LGU';
      const prov = pIdx !== undefined && row[pIdx] ? row[pIdx].trim() : 'Unspecified Province';
      const existing = groupedRows.get(muni) ?? { municipality: muni, province: prov, rows: [] };
      existing.rows.push(row);
      groupedRows.set(muni, existing);
    });

    return Array.from(groupedRows.values())
      .map(({ municipality, province, rows: muniRows }) => {
        let completed = 0;
        let ongoing = 0;
        let subsidy = 0;
        let finAccomplishment = 0;

        muniRows.forEach((row) => {
          const st = sIdx !== undefined ? (row[sIdx] ?? '').toLowerCase() : '';
          if (st.includes('completed')) completed += 1;
          else if (st.includes('on-going') || st.includes('ongoing')) ongoing += 1;

          if (subIdx !== undefined) subsidy += parseAmount(row[subIdx]);
          if (faIdx !== undefined) finAccomplishment += parseAmount(row[faIdx]);
        });

        const muniGapCount = detectProjectGaps(headers, muniRows, normalizeHeader).length;

        return {
          municipality,
          province,
          total: muniRows.length,
          completed,
          ongoing,
          issues: muniGapCount,
          subsidy,
          finAccomplishment,
        };
      })
      .sort((a, b) => a.municipality.localeCompare(b.municipality));
  }, [filteredRows, colIndex, headers]);

  const totalLguPages = Math.max(1, Math.ceil(municipalityBreakdown.length / LGUS_PER_PAGE));
  const safeLguPage = Math.min(lguPage, totalLguPages);
  const paginatedMunicipalities = useMemo(() => {
    const start = (safeLguPage - 1) * LGUS_PER_PAGE;
    return municipalityBreakdown.slice(start, start + LGUS_PER_PAGE);
  }, [municipalityBreakdown, safeLguPage]);

  const gaps = useMemo(() => {
    const rawGaps = detectProjectGaps(headers, filteredRows, normalizeHeader);
    return rawGaps.map((g) => ({
      ...g,
      title: decodeHtmlEntities(g.title),
      issues: g.issues.map(formatEnglishIssue),
    }));
  }, [headers, filteredRows]);

  const totalGapPages = Math.max(1, Math.ceil(gaps.length / GAPS_PER_PAGE));
  const safeGapPage = Math.min(gapsPage, totalGapPages);
  const paginatedGaps = useMemo(() => {
    const start = (safeGapPage - 1) * GAPS_PER_PAGE;
    return gaps.slice(start, start + GAPS_PER_PAGE).map((item, idx) => ({
      ...item,
      overallIndex: start + idx,
    }));
  }, [gaps, safeGapPage]);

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

    const completionRate =
      filteredRows.length > 0 ? ((completed / filteredRows.length) * 100).toFixed(1) : '0.0';
    const utilizationRate =
      totalSubsidy > 0 ? ((totalFa / totalSubsidy) * 100).toFixed(1) : '0.0';

    return {
      totalProjects: filteredRows.length,
      completed,
      ongoing,
      totalSubsidy,
      totalFa,
      completionRate,
      utilizationRate,
      gapCount: gaps.length,
    };
  }, [filteredRows, gaps, colIndex]);

  const baseAreaLabel =
    selectedMunicipality !== 'All'
      ? `${selectedMunicipality}${selectedProvince !== 'All' ? `, ${selectedProvince}` : ''}`
      : selectedProvince !== 'All'
      ? selectedProvince
      : activeUser?.assignedProvinces.length
      ? activeUser.assignedProvinces.join(', ')
      : 'Caraga Region XIII (All Provinces)';

  const scopeLabel =
    selectedProgram !== 'All' ? `${baseAreaLabel} • ${selectedProgram}` : baseAreaLabel;

  const plainExecutiveSummary = useMemo(() => {
    const lines = [
      `DEPARTMENT OF THE INTERIOR AND LOCAL GOVERNMENT - CARAGA REGION XIII`,
      `PROJECT DEVELOPMENT AND MANAGEMENT UNIT (PDMU)`,
      `EXECUTIVE SUMMARY BRIEF FOR MLGOO / LOCAL CHIEF EXECUTIVE (MAYOR)`,
      `====================================================================`,
      `Area / Scope Covered : ${scopeLabel}`,
      `Prepared By          : ${activeUser?.name ?? 'PDMU Focal Person'} (${activeUser?.role ?? 'PDMU'})`,
      `Date of Report       : ${generatedDate || 'Current Date'}`,
      ``,
      `1. PORTFOLIO & ACCOMPLISHMENT OVERVIEW`,
      `   - Total Monitored Projects       : ${summaryStats.totalProjects}`,
      `   - Completed Projects             : ${summaryStats.completed} (${summaryStats.completionRate}% completion rate)`,
      `   - On-Going Projects              : ${summaryStats.ongoing}`,
      `   - Total National Subsidy         : ${formatPeso(summaryStats.totalSubsidy)}`,
      `   - Financial Accomplishment (FA2) : ${formatPeso(summaryStats.totalFa)} (${summaryStats.utilizationRate}% of subsidy)`,
      `   - Projects with Gaps / Pending   : ${summaryStats.gapCount}`,
      ``,
      `2. KEY GAPS, DEFICIENCIES & ACTION ITEMS FOR LGU FOLLOW-THROUGH`,
      ...(gaps.length === 0
        ? ['   No critical reporting gaps or pending bottlenecks identified within the selected scope.']
        : gaps.map(
            (g, i) =>
              `   ${i + 1}. [${g.code || '—'}] ${g.title} (${g.municipality}, ${g.province})\n      Status: ${g.status} | Action Required: ${g.issues.join('; ')}`
          )),
    ];
    return lines.join('\n');
  }, [scopeLabel, activeUser, generatedDate, summaryStats, gaps]);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(plainExecutiveSummary);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setCopiedSummary(false);
    }
  };

  const handleResetAllFilters = () => {
    setSelectedProvince('All');
    setSelectedMunicipality('All');
    setSelectedProgram('All');
    setSearchQuery('');
    resetPages();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col print:bg-white">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body {
            background: #ffffff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .print-brief-sheet {
            box-shadow: none !important;
            border: 1px solid #cbd5e1 !important;
            border-radius: 0 !important;
            padding: 16px !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          .print-gap-row {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <div className="no-print bg-[#061534] text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.1 • DILG Caraga Region XIII
      </div>
      <div className="no-print">
        <Navbar />
      </div>

      <main className="flex-1 w-full max-w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 print:p-0">
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="text-xs font-semibold text-blue-800 hover:underline">
            ← Back to Home
          </Link>
          {activeUser && (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setActiveUser(null);
                  setAccessCode('');
                  setLoginError(null);
                  handleResetAllFilters();
                  setShowExecSummary(false);
                }}
                className="text-xs font-bold text-[#061534] hover:underline"
              >
                Switch Province / Focal
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveUser(null);
                  setAccessCode('');
                  setShowExecSummary(false);
                }}
                className="text-xs font-bold text-rose-700 hover:underline"
              >
                Sign Out ({activeUser.name})
              </button>
            </div>
          )}
        </div>

        <div className="no-print w-full bg-[#061534] text-white rounded-2xl p-6 sm:p-8 border-b-4 border-amber-500 shadow-md mb-6">
          <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-3">
            PDMU Focal Workspace • Restricted Access
          </span>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
            Provincial Focal Dashboard &amp; MLGOO/Mayor Brief
          </h1>
          <p className="text-sm text-slate-200 mt-1.5">
            Restricted to authorized PDMU focal accounts. Area-of-responsibility tracking per municipality and program, project gap detection, and 1-click executive summary.
          </p>
        </div>

        {loading && (
          <div className="no-print w-full bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
            Loading PULSE project records...
          </div>
        )}

        {error && (
          <div className="no-print w-full bg-red-50 border border-red-200 rounded-2xl p-5 text-sm text-red-800 mb-6">
            {error}
          </div>
        )}

        {!loading && !error && !activeUser && (
          <div className="no-print w-full bg-white border border-slate-200/90 rounded-3xl shadow-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-5 bg-gradient-to-br from-[#061534] via-[#091f4a] to-indigo-950 text-white p-7 sm:p-10 flex flex-col justify-between relative">
              <div>
                <div className="inline-flex items-center gap-3 bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl p-2.5 pr-4 mb-6">
                  {!logoError ? (
                    <img
                      src="/logo/dilg-logo.png"
                      alt="DILG Official Logo"
                      onError={() => setLogoError(true)}
                      className="h-11 w-11 rounded-xl bg-white p-1 object-contain shrink-0"
                    />
                  ) : (
                    <div className="h-11 w-11 rounded-xl bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
                      DILG
                    </div>
                  )}
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                      DILG Caraga Region XIII
                    </p>
                    <p className="text-xs font-bold text-white">PDMU Focal Portal</p>
                  </div>
                </div>

                <h2 className="text-2xl sm:text-3xl font-black leading-tight tracking-tight">
                  Streamlined Focal Monitoring &amp; LGU Briefings
                </h2>
                <p className="text-xs sm:text-sm text-blue-100/90 mt-3 leading-relaxed">
                  Monitor municipal project accomplishments per program, detect reporting gaps, and generate print-ready executive briefs for MLGOOs and Local Chief Executives.
                </p>
              </div>

              <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-2 gap-3 text-xs">
                <div className="bg-white/5 rounded-2xl p-3 border border-white/10">
                  <p className="font-black text-amber-400 text-sm">Regional &amp; 5 Prov.</p>
                  <p className="text-[11px] text-blue-100/80 mt-0.5">
                    Scoped area access &amp; program filter
                  </p>
                </div>
                <div className="bg-white/5 rounded-2xl p-3 border border-white/10">
                  <p className="font-black text-amber-400 text-sm">1-Click Brief</p>
                  <p className="text-[11px] text-blue-100/80 mt-0.5">
                    Formal English layout ready for print
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center bg-white">
              <div className="max-w-xl w-full mx-auto">
                <span className="inline-block text-[10px] font-black uppercase tracking-widest text-[#061534] bg-blue-50 border border-blue-200 px-3 py-1 rounded-full mb-2">
                  Authorized Focal Sign-In
                </span>
                <h3 className="text-2xl font-black text-slate-900 tracking-tight">
                  Welcome Back, Focal Lead
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Enter your assigned PDMU username and temporary password to access your workspace.
                </p>

                <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Username
                    </label>
                    <input
                      type="text"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="e.g. pdmu.adn or pdmu.regional"
                      required
                      className="w-full bg-slate-50/70 border border-slate-300 rounded-2xl px-4 py-3 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534] transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Temporary Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={accessCode}
                        onChange={(e) => setAccessCode(e.target.value)}
                        placeholder="Enter temporary password"
                        required
                        className="w-full bg-slate-50/70 border border-slate-300 rounded-2xl px-4 py-3 pr-12 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534] transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-[#061534]"
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </div>

                  {loginError && (
                    <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-800">
                      {loginError}
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      className="w-full sm:w-auto bg-[#061534] hover:bg-[#0d2558] text-white text-xs sm:text-sm font-extrabold px-7 py-3 rounded-2xl shadow-sm transition cursor-pointer"
                    >
                      Unlock Area Dashboard →
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {!loading && !error && activeUser && (
          <>
            <div className="no-print w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 mb-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-block text-[10px] font-black uppercase tracking-wider bg-blue-100 text-[#061534] px-2.5 py-0.5 rounded-full">
                    {activeUser.role}
                  </span>
                  {isRegionalLevel && (
                    <span className="inline-block text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full">
                      Regional Full Access (All Provinces)
                    </span>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                  {activeUser.name} — <span className="text-[#061534]">{scopeLabel}</span>
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {(selectedProvince !== 'All' ||
                  selectedMunicipality !== 'All' ||
                  selectedProgram !== 'All') && (
                  <button
                    type="button"
                    onClick={handleResetAllFilters}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold px-3.5 py-2.5 rounded-xl transition"
                  >
                    ↺ All Provinces &amp; Programs
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowExecSummary((prev) => !prev)}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider px-4 py-2.5 rounded-xl shadow transition"
                >
                  {showExecSummary
                    ? 'Hide Executive Summary'
                    : `⚡ 1-Click Executive Summary (${selectedProgram !== 'All' ? selectedProgram : selectedProvince !== 'All' ? selectedProvince : 'MLGOO / Mayor'})`}
                </button>
              </div>
            </div>

            {showExecSummary && (
              <section className="print-brief-sheet w-full bg-white border border-slate-300 rounded-2xl p-6 sm:p-8 mb-6 shadow-md">
                <div className="border-b-2 border-[#061534] pb-4 mb-5 flex items-start gap-4">
                  <div className="shrink-0 flex flex-col items-center pt-0.5">
                    {!logoError ? (
                      <img
                        src="/logo/dilg-logo.png"
                        alt="DILG Official Logo"
                        onError={() => setLogoError(true)}
                        className="h-16 w-16 sm:h-20 sm:w-20 object-contain"
                      />
                    ) : (
                      <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full border-2 border-[#061534] bg-slate-50 flex flex-col items-center justify-center text-center p-1">
                        <span className="text-[10px] font-black text-[#061534] leading-tight">
                          DILG XIII
                        </span>
                        <span className="text-[9px] font-bold text-slate-600 leading-tight">
                          PDMU
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#061534]">
                      Department of the Interior and Local Government • Region XIII (Caraga)
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      Project Development and Management Unit (PDMU)
                    </p>
                    <h3 className="text-xl sm:text-2xl font-black text-[#061534] mt-2">
                      Executive Summary Brief for MLGOO / Local Chief Executive
                    </h3>

                    <div className="no-print flex flex-wrap items-center gap-2 mt-4">
                      <button
                        type="button"
                        onClick={handleCopySummary}
                        className="bg-[#061534] hover:bg-[#0d2558] text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
                      >
                        {copiedSummary ? '✓ Copied Brief' : 'Copy Summary'}
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold px-3.5 py-2 rounded-xl transition"
                      >
                        🖨 Print Formal Brief ({scopeLabel})
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 text-xs">
                  <div>
                    <span className="block font-bold uppercase text-[10px] text-slate-500">
                      Area / Program Scope
                    </span>
                    <span className="font-extrabold text-slate-900 text-sm">{scopeLabel}</span>
                  </div>
                  <div>
                    <span className="block font-bold uppercase text-[10px] text-slate-500">
                      Prepared By
                    </span>
                    <span className="font-bold text-slate-900">
                      {activeUser.name} ({activeUser.role})
                    </span>
                  </div>
                  <div>
                    <span className="block font-bold uppercase text-[10px] text-slate-500">
                      Date Generated
                    </span>
                    <span className="font-bold text-slate-900">{generatedDate}</span>
                  </div>
                </div>

                <div className="mb-6">
                  <h4 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-2.5">
                    1. Portfolio &amp; Financial Accomplishment Summary
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-100 text-slate-800 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 font-bold">Total Projects</th>
                          <th className="py-2.5 px-3 font-bold">Completed</th>
                          <th className="py-2.5 px-3 font-bold">On-Going</th>
                          <th className="py-2.5 px-3 font-bold">National Subsidy</th>
                          <th className="py-2.5 px-3 font-bold">Financial Accomplishment (FA2)</th>
                          <th className="py-2.5 px-3 font-bold">Projects with Gaps</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="font-semibold text-slate-900">
                          <td className="py-3 px-3 font-black">{summaryStats.totalProjects}</td>
                          <td className="py-3 px-3 text-emerald-700 font-bold">
                            {summaryStats.completed} ({summaryStats.completionRate}%)
                          </td>
                          <td className="py-3 px-3 text-sky-700 font-bold">
                            {summaryStats.ongoing}
                          </td>
                          <td className="py-3 px-3">{formatPeso(summaryStats.totalSubsidy)}</td>
                          <td className="py-3 px-3 text-[#061534] font-bold">
                            {formatPeso(summaryStats.totalFa)} ({summaryStats.utilizationRate}%)
                          </td>
                          <td className="py-3 px-3 text-rose-700 font-extrabold">
                            {summaryStats.gapCount}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#061534]">
                      2. Identified Gaps, Pending Requirements &amp; Action Items ({gaps.length})
                    </h4>
                    {gaps.length > GAPS_PER_PAGE && (
                      <span className="no-print text-[11px] font-semibold text-slate-500">
                        Page {safeGapPage} of {totalGapPages} (Showing {paginatedGaps.length} per page)
                      </span>
                    )}
                  </div>

                  {gaps.length === 0 ? (
                    <div className="border border-slate-200 rounded-xl p-4 text-xs text-slate-600 bg-slate-50">
                      No reporting gaps, missing accomplishments, or pending bottlenecks were detected for the selected scope.
                    </div>
                  ) : (
                    <>
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-100 text-slate-800 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-2.5 font-bold w-9">#</th>
                              <th className="py-2.5 px-2.5 font-bold w-[16%]">Project Code</th>
                              <th className="py-2.5 px-2.5 font-bold w-[24%]">Project Title</th>
                              <th className="py-2.5 px-2.5 font-bold w-[16%]">LGU / Province</th>
                              <th className="py-2.5 px-2.5 font-bold w-[12%]">Status</th>
                              <th className="py-2.5 px-2.5 font-bold w-[24%]">Gaps / Action Required</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {paginatedGaps.map((g) => (
                              <tr
                                key={`${g.code}-${g.overallIndex}`}
                                className="print-gap-row align-top hover:bg-slate-50"
                              >
                                <td className="py-2.5 px-2.5 font-semibold text-slate-500">
                                  {g.overallIndex + 1}
                                </td>
                                <td className="py-2.5 px-2.5 font-bold text-[#061534] break-words">
                                  {g.code || '—'}
                                </td>
                                <td className="py-2.5 px-2.5 text-slate-800 break-words">
                                  {g.title}
                                </td>
                                <td className="py-2.5 px-2.5 text-slate-700">
                                  <span className="block font-semibold">{g.municipality}</span>
                                  <span className="text-[11px] text-slate-500">{g.province}</span>
                                </td>
                                <td className="py-2.5 px-2.5 font-semibold text-slate-800">
                                  {g.status}
                                </td>
                                <td className="py-2.5 px-2.5 text-rose-700 font-medium break-words">
                                  {g.issues.join(' • ')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {totalGapPages > 1 && (
                        <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500">
                            Showing {(safeGapPage - 1) * GAPS_PER_PAGE + 1}–
                            {Math.min(safeGapPage * GAPS_PER_PAGE, gaps.length)} of {gaps.length} gap items
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              disabled={safeGapPage <= 1}
                              onClick={() => setGapsPage((p) => Math.max(1, p - 1))}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-50"
                            >
                              Prev
                            </button>
                            {getPageNumbers(safeGapPage, totalGapPages).map((page, idx) =>
                              page === '...' ? (
                                <span key={`gap-dots-${idx}`} className="px-2 text-slate-400">
                                  ...
                                </span>
                              ) : (
                                <button
                                  key={`gap-page-${page}`}
                                  type="button"
                                  onClick={() => setGapsPage(page)}
                                  className={`min-w-[30px] px-2.5 py-1 rounded-lg border font-bold transition ${
                                    safeGapPage === page
                                      ? 'bg-[#061534] text-white border-[#061534]'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                  }`}
                                >
                                  {page}
                                </button>
                              )
                            )}
                            <button
                              type="button"
                              disabled={safeGapPage >= totalGapPages}
                              onClick={() => setGapsPage((p) => Math.min(totalGapPages, p + 1))}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-50"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="mt-8 pt-4 border-t border-slate-200 flex flex-wrap items-end justify-between gap-6 text-xs">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400">Submitted By</p>
                    <p className="font-extrabold text-slate-900 mt-4 border-t border-slate-400 pt-1 pr-8">
                      {activeUser.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {activeUser.role}, PDMU • DILG Caraga Region XIII
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase font-bold text-slate-400">
                      For Appropriate Action &amp; Guidance
                    </p>
                    <p className="font-bold text-slate-800 mt-4 border-t border-slate-400 pt-1 pl-8">
                      Municipal LGOO / Local Chief Executive
                    </p>
                    <p className="text-[11px] text-slate-500">{scopeLabel}</p>
                  </div>
                </div>
              </section>
            )}

            <div className="no-print w-full bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 mb-6 shadow-sm">
              {provinceOptions.length > 0 && (
                <div className="mb-4 pb-3 border-b border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Select Province to View &amp; Print Summary / Report:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProvince('All');
                        setSelectedMunicipality('All');
                        resetPages();
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                        selectedProvince === 'All'
                          ? 'bg-[#061534] text-white border-[#061534]'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-[#061534]'
                      }`}
                    >
                      All Provinces ({provinceOptions.length})
                    </button>

                    {provinceOptions.map((prov) => {
                      const active = selectedProvince === prov;
                      return (
                        <button
                          key={prov}
                          type="button"
                          onClick={() => {
                            setSelectedProvince(prov);
                            setSelectedMunicipality('All');
                            resetPages();
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                            active
                              ? 'bg-amber-500 text-slate-950 border-amber-500 font-black'
                              : 'bg-white text-slate-800 border-slate-300 hover:border-[#061534] hover:bg-blue-50/40'
                          }`}
                        >
                          {prov}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {programOptions.length > 0 && (
                <div className="mb-4 pb-3 border-b border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Filter per Program:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProgram('All');
                        resetPages();
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                        selectedProgram === 'All'
                          ? 'bg-[#061534] text-white border-[#061534]'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-[#061534]'
                      }`}
                    >
                      All Programs ({programOptions.length})
                    </button>

                    {programOptions.map((prog) => {
                      const active = selectedProgram === prog;
                      return (
                        <button
                          key={prog}
                          type="button"
                          onClick={() => {
                            setSelectedProgram(active ? 'All' : prog);
                            resetPages();
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                            active
                              ? 'bg-amber-500 text-slate-950 border-amber-500 font-black'
                              : 'bg-white text-slate-800 border-slate-300 hover:border-[#061534] hover:bg-blue-50/40'
                          }`}
                        >
                          {prog}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <select
                  value={selectedProvince}
                  onChange={(e) => {
                    setSelectedProvince(e.target.value);
                    setSelectedMunicipality('All');
                    resetPages();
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
                  onChange={(e) => {
                    setSelectedMunicipality(e.target.value);
                    resetPages();
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white text-slate-900"
                >
                  <option value="All">All City/Municipality</option>
                  {municipalityOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedProgram}
                  onChange={(e) => {
                    setSelectedProgram(e.target.value);
                    resetPages();
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white text-slate-900"
                >
                  <option value="All">All Programs</option>
                  {programOptions.map((prog) => (
                    <option key={prog} value={prog}>
                      {prog}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    resetPages();
                  }}
                  placeholder="Search project code, title, program, status..."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white text-slate-900 lg:col-span-2"
                />
              </div>

              {(selectedProvince !== 'All' ||
                selectedMunicipality !== 'All' ||
                selectedProgram !== 'All' ||
                searchQuery) && (
                <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    Active Filter: <strong className="text-slate-900">{scopeLabel}</strong>
                    {searchQuery ? ` • Search: "${searchQuery}"` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetAllFilters}
                    className="font-bold text-blue-800 hover:underline"
                  >
                    Back to All Provinces &amp; Reset Filters
                  </button>
                </div>
              )}
            </div>

            {/* 1. Municipality Boxes / Cards on Top */}
            <div className="no-print w-full bg-white border-2 border-slate-200 rounded-2xl p-4 sm:p-6 mb-6 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-[#061534]">
                    Project Updates per Municipality ({municipalityBreakdown.length} LGUs)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Click any municipality box to view its projects directly below.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {totalLguPages > 1 && (
                    <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">
                      Page {safeLguPage} of {totalLguPages}
                    </span>
                  )}
                  {(selectedProvince !== 'All' ||
                    selectedMunicipality !== 'All' ||
                    selectedProgram !== 'All') && (
                    <button
                      type="button"
                      onClick={handleResetAllFilters}
                      className="text-xs font-extrabold text-blue-900 hover:underline"
                    >
                      Reset Scope
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {paginatedMunicipalities.map((item) => {
                  const isSelected = selectedMunicipality === item.municipality;
                  return (
                    <button
                      key={item.municipality}
                      type="button"
                      onClick={() => {
                        setSelectedMunicipality(isSelected ? 'All' : item.municipality);
                        resetPages();
                      }}
                      className={`text-left rounded-2xl border-2 p-4 shadow-sm transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#061534] border-t-4 border-t-amber-500 bg-blue-50/80 ring-2 ring-[#061534]/20 shadow-md'
                          : 'border-slate-300 border-t-4 border-t-[#061534]/75 bg-white hover:border-[#061534] hover:shadow-md hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                        <div>
                          <p className="text-sm sm:text-[15px] font-black text-[#061534]">
                            {item.municipality}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500">{item.province}</p>
                        </div>
                        <span className="text-xs font-black bg-[#061534] text-amber-300 px-2.5 py-1 rounded-lg shrink-0">
                          {item.total} proj
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px]">
                        <div className="bg-emerald-50 text-emerald-800 border border-emerald-200/80 rounded-lg py-1.5 font-extrabold">
                          {item.completed} Done
                        </div>
                        <div className="bg-sky-50 text-sky-800 border border-sky-200/80 rounded-lg py-1.5 font-extrabold">
                          {item.ongoing} On-Going
                        </div>
                        <div className="bg-amber-50 text-amber-900 border border-amber-200/80 rounded-lg py-1.5 font-extrabold">
                          {item.issues} Gaps
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-500">FA2 Accomplishment:</span>
                        <strong className="text-slate-900 font-black">
                          {formatPeso(item.finAccomplishment)}
                        </strong>
                      </div>
                    </button>
                  );
                })}
              </div>

              {totalLguPages > 1 && (
                <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 font-medium">
                    Showing {(safeLguPage - 1) * LGUS_PER_PAGE + 1}–
                    {Math.min(safeLguPage * LGUS_PER_PAGE, municipalityBreakdown.length)} of{' '}
                    {municipalityBreakdown.length} LGUs
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      disabled={safeLguPage <= 1}
                      onClick={() => setLguPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-50"
                    >
                      Prev
                    </button>
                    {getPageNumbers(safeLguPage, totalLguPages).map((page, idx) =>
                      page === '...' ? (
                        <span key={`lgu-dots-${idx}`} className="px-2 text-slate-400">
                          ...
                        </span>
                      ) : (
                        <button
                          key={`lgu-page-${page}`}
                          type="button"
                          onClick={() => setLguPage(page)}
                          className={`min-w-[30px] px-2.5 py-1 rounded-lg border font-bold transition ${
                            safeLguPage === page
                              ? 'bg-[#061534] text-white border-[#061534]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {page}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      disabled={safeLguPage >= totalLguPages}
                      onClick={() => setLguPage((p) => Math.min(totalLguPages, p + 1))}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Project List Below When a Municipality or Filter Is Active */}
            {(selectedMunicipality !== 'All' ||
              selectedProvince !== 'All' ||
              selectedProgram !== 'All' ||
              searchQuery.trim() !== '') && (
              <div className="no-print w-full bg-white border-2 border-slate-200 rounded-2xl p-4 sm:p-6 shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-[#061534]">
                      Project List — {scopeLabel} ({projectItems.length} Projects)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Showing projects directly for the selected municipality, program, or filter.
                    </p>
                  </div>
                  {selectedMunicipality !== 'All' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMunicipality('All');
                        setProjectsPage(1);
                      }}
                      className="text-xs font-extrabold text-blue-900 hover:underline"
                    >
                      Show All Municipalities in Scope
                    </button>
                  )}
                </div>

                {projectItems.length === 0 ? (
                  <div className="border border-slate-200 rounded-xl p-4 text-xs text-slate-600 bg-slate-50">
                    No projects match the current filter.
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-100 text-slate-800 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-2.5 font-bold w-10">#</th>
                            <th className="py-2.5 px-2.5 font-bold w-[16%]">Project Code</th>
                            <th className="py-2.5 px-2.5 font-bold w-[24%]">Project Title</th>
                            <th className="py-2.5 px-2.5 font-bold w-[14%]">Program</th>
                            <th className="py-2.5 px-2.5 font-bold w-[15%]">Municipality / Province</th>
                            <th className="py-2.5 px-2.5 font-bold w-[10%]">Status</th>
                            <th className="py-2.5 px-2.5 font-bold w-[10%]">National Subsidy</th>
                            <th className="py-2.5 px-2.5 font-bold w-[11%]">FA2</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {paginatedProjects.map((proj, i) => {
                            const rowNum = (safeProjectPage - 1) * PROJECTS_PER_PAGE + i + 1;
                            return (
                              <tr
                                key={`${proj.code || 'no-code'}-${proj.index}`}
                                className="align-top hover:bg-slate-50"
                              >
                                <td className="py-2.5 px-2.5 font-semibold text-slate-500">
                                  {rowNum}
                                </td>
                                <td className="py-2.5 px-2.5 font-bold text-[#061534] break-words">
                                  {proj.code || '—'}
                                </td>
                                <td className="py-2.5 px-2.5 text-slate-800 break-words">
                                  {proj.title}
                                </td>
                                <td className="py-2.5 px-2.5 font-semibold text-slate-700 break-words">
                                  {proj.program}
                                </td>
                                <td className="py-2.5 px-2.5 text-slate-700">
                                  <span className="block font-semibold">{proj.municipality}</span>
                                  <span className="text-[11px] text-slate-500">{proj.province}</span>
                                </td>
                                <td className="py-2.5 px-2.5 font-semibold text-slate-800">
                                  {proj.status}
                                </td>
                                <td className="py-2.5 px-2.5 font-medium text-slate-800">
                                  {formatPeso(proj.subsidy)}
                                </td>
                                <td className="py-2.5 px-2.5 font-bold text-[#061534]">
                                  {formatPeso(proj.fa2)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {totalProjectPages > 1 && (
                      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500">
                          Showing {(safeProjectPage - 1) * PROJECTS_PER_PAGE + 1}–
                          {Math.min(safeProjectPage * PROJECTS_PER_PAGE, projectItems.length)} of{' '}
                          {projectItems.length} projects
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            disabled={safeProjectPage <= 1}
                            onClick={() => setProjectsPage((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-50"
                          >
                            Prev
                          </button>
                          {getPageNumbers(safeProjectPage, totalProjectPages).map((page, idx) =>
                            page === '...' ? (
                              <span key={`proj-dots-${idx}`} className="px-2 text-slate-400">
                                ...
                              </span>
                            ) : (
                              <button
                                key={`proj-page-${page}`}
                                type="button"
                                onClick={() => setProjectsPage(page)}
                                className={`min-w-[30px] px-2.5 py-1 rounded-lg border font-bold transition ${
                                  safeProjectPage === page
                                    ? 'bg-[#061534] text-white border-[#061534]'
                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                {page}
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            disabled={safeProjectPage >= totalProjectPages}
                            onClick={() =>
                              setProjectsPage((p) => Math.min(totalProjectPages, p + 1))
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-50"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
