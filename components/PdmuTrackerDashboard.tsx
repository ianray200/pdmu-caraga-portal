'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type ProvinceCode = 'ADN' | 'ADS' | 'SDN' | 'SDS' | 'PDI';
type NavSection =
  | 'overview'
  | 'summary'
  | 'projects'
  | 'aor'
  | 'visits'
  | 'lacking';
type TableViewMode = 'smart' | 'procurement' | 'financials' | 'full';

export interface PdmuTrackerDashboardProps {
  assignedProvince?: string;
  focalUsername?: string;
  canSwitchProvince?: boolean;
}

interface RawRow {
  _rowNumber?: number;
  [key: string]: unknown;
}

interface ProjectRecord {
  rowNumber: number;
  code: string;
  program: string;
  year: string;
  lgu: string;
  barangay: string;
  title: string;
  projectType: string;
  allocation: number;
  contractAmount: number;
  contractor: string;
  itbDate: string;
  bidsDate: string;
  noaDate: string;
  contractDate: string;
  ntpDate: string;
  startedDate: string;
  duration: string;
  targetDate: string;
  physicalPct: number;
  status: string;
  disbursement: number;
  returnedBtr: number;
  balance: number;
  completionDate: string;
  siteVisited: boolean;
  lastVisitDate: string;
  inspectingEngineer: string;
  siteVisitFindings: string;
  lackingDocs: string;
  aiifStatus: string;
  subaybayanStatus: string;
  counterpart: string;
  remarks: string;
}

interface AorAssignment {
  rowNumber: number;
  lgu: string;
  engineer: string;
  designation: string;
  contact: string;
  email: string;
}

interface SiteVisitEntry {
  rowNumber: number;
  visitDate: string;
  projectCode: string;
  lgu: string;
  barangay: string;
  projectTitle: string;
  engineer: string;
  physicalPct: string;
  findings: string;
  actionRequired: string;
  photoLink: string;
}

interface ProgramItem {
  program: string;
  fullName: string;
  fundingSource: string;
  status: string;
}

const POLL_INTERVAL_MS = 2000;

const PROVINCE_OPTIONS: { code: ProvinceCode; name: string }[] = [
  { code: 'ADN', name: 'Agusan del Norte' },
  { code: 'ADS', name: 'Agusan del Sur' },
  { code: 'SDN', name: 'Surigao del Norte' },
  { code: 'SDS', name: 'Surigao del Sur' },
  { code: 'PDI', name: 'Province of Dinagat Islands' },
];

const DEFAULT_PROGRAMS = [
  'SBDP',
  'SBDP-UA',
  'FALGU',
  'GEF',
  'RDP',
  'RAPID',
  'SAFPB',
  'SGLGIF',
];

const DEFAULT_YEARS = ['2027', '2026', '2025-UA', '2025', '2024-UA', '2024', '2023', '2022', '2021'];

const STATUS_OPTIONS = [
  'NOT YET STARTED',
  'PROCUREMENT',
  'ON-GOING',
  'COMPLETED',
  'CANCELLED',
];

function toProvinceCode(raw?: string): ProvinceCode {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'adn' || val.includes('agusan del norte')) return 'ADN';
  if (val === 'ads' || val.includes('agusan del sur')) return 'ADS';
  if (val === 'sdn' || val.includes('surigao del norte')) return 'SDN';
  if (val === 'sds' || val.includes('surigao del sur')) return 'SDS';
  if (val === 'pdi' || val.includes('dinagat')) return 'PDI';
  return 'ADN';
}

function getProvinceName(code: ProvinceCode): string {
  return PROVINCE_OPTIONS.find((p) => p.code === code)?.name || code;
}

function parseNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val ?? '')
    .replace(/[₱,\s%]/g, '')
    .replace(/php/gi, '')
    .trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parsePercent(val: unknown, status: string): number {
  const raw = String(val ?? '').trim();
  if (!raw && status.toUpperCase().includes('COMPLET')) return 100;
  const hasPct = raw.includes('%');
  const num = parseNumber(raw);
  if (!hasPct && num > 0 && num <= 1) return Math.round(num * 1000) / 10;
  if (num > 100) return 100;
  if (num < 0) return 0;
  return Math.round(num * 10) / 10;
}

function normalizeStatus(raw: unknown): string {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s.includes('COMPLET')) return 'COMPLETED';
  if (s.includes('ON-GOING') || s.includes('ONGOING')) return 'ON-GOING';
  if (s.includes('PROCURE')) return 'PROCUREMENT';
  if (s.includes('CANCEL')) return 'CANCELLED';
  if (s.includes('NOT YET') || s === 'NYS') return 'NOT YET STARTED';
  return s || 'NOT YET STARTED';
}

function formatPhp(n: number): string {
  return (
    '₱' +
    (Number.isFinite(n) ? n : 0).toLocaleString('en-PH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function formatPhpCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `₱${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `₱${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `₱${(n / 1e3).toFixed(1)}K`;
  return formatPhp(n);
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getStatusPillClass(status: string): string {
  const s = status.toUpperCase();
  if (s === 'COMPLETED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (s === 'ON-GOING') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  if (s === 'PROCUREMENT') return 'bg-amber-50 text-amber-700 border-amber-200';
  if (s === 'CANCELLED') return 'bg-slate-100 text-slate-500 border-slate-200 line-through';
  return 'bg-rose-50 text-rose-700 border-rose-200';
}

function mapRawProject(r: RawRow): ProjectRecord {
  const get = (k: string) => String(r[k] ?? '').trim();
  const status = normalizeStatus(r['STATUS'] ?? r['Status']);
  const alloc = parseNumber(r['ALLOCATION (PHP)'] ?? r['National Subsidy']);
  const disb = parseNumber(r['DISBURSEMENT (PHP)'] ?? r['Disbursements']);
  const btr = parseNumber(r['RETURNED TO BTR (PHP)'] ?? r['Reverted Allocation']);
  const balRaw = r['BALANCE (PHP)'];
  const balance =
    balRaw !== undefined && String(balRaw).trim() !== ''
      ? Math.max(0, parseNumber(balRaw))
      : Math.max(0, alloc - disb - btr);

  return {
    rowNumber: Number(r._rowNumber || 0),
    code: get('PROJECT CODE') || get('Project Code'),
    program: get('PROGRAM') || 'LGSF',
    year: get('YEAR') || '2026',
    lgu: get('CITY/MUNICIPALITY') || get('City/Municipality'),
    barangay: get('BARANGAY') || get('Barangay'),
    title: get('PROJECT TITLE') || get('Project Title'),
    projectType: get('PROJECT TYPE'),
    allocation: alloc,
    contractAmount: parseNumber(r['CONTRACT AMOUNT (PHP)'] ?? r['Contract Amount']),
    contractor: get('NAME OF CONTRACTOR'),
    itbDate: get('ITB PhilGEPS POSTING'),
    bidsDate: get('OPENING OF BIDS'),
    noaDate: get('NOA'),
    contractDate: get('CONTRACT AGREEMENT DATE'),
    ntpDate: get('DATE RECEIPT OF NTP'),
    startedDate: get('ACTUAL DATE STARTED'),
    duration: get('CONTRACT DURATION (CD)'),
    targetDate: get('TARGET COMPLETION DATE'),
    physicalPct: parsePercent(r['PHYSICAL %'], status),
    status,
    disbursement: disb,
    returnedBtr: btr,
    balance,
    completionDate: get('COMPLETION DATE'),
    siteVisited: get('SITE VISITED').toLowerCase() === 'yes',
    lastVisitDate: get('LAST VISIT DATE'),
    inspectingEngineer: get('INSPECTING ENGINEER'),
    siteVisitFindings: get('SITE VISIT FINDINGS'),
    lackingDocs: get('LACKING DOCUMENTS') || get('Lacking Documents'),
    aiifStatus: get('AIIF MONITORING') || get('AIIF Monitoring'),
    subaybayanStatus: get('SUBAYBAYAN STATUS'),
    counterpart: get('COUNTERPART / FOCAL') || get('Counterpart'),
    remarks: get('REMARKS') || get('Remarks'),
  };
}

function projectToSheetRecord(
  p: Omit<ProjectRecord, 'rowNumber' | 'balance'>
): Record<string, string | number> {
  return {
    'PROJECT CODE': p.code,
    PROGRAM: p.program,
    YEAR: p.year,
    'CITY/MUNICIPALITY': p.lgu,
    BARANGAY: p.barangay,
    'PROJECT TITLE': p.title,
    'PROJECT TYPE': p.projectType,
    'ALLOCATION (PHP)': p.allocation || '',
    'CONTRACT AMOUNT (PHP)': p.contractAmount || '',
    'NAME OF CONTRACTOR': p.contractor,
    'ITB PhilGEPS POSTING': p.itbDate,
    'OPENING OF BIDS': p.bidsDate,
    NOA: p.noaDate,
    'CONTRACT AGREEMENT DATE': p.contractDate,
    'DATE RECEIPT OF NTP': p.ntpDate,
    'ACTUAL DATE STARTED': p.startedDate,
    'CONTRACT DURATION (CD)': p.duration,
    'TARGET COMPLETION DATE': p.targetDate,
    'PHYSICAL %': p.physicalPct,
    STATUS: p.status,
    'DISBURSEMENT (PHP)': p.disbursement || '',
    'RETURNED TO BTR (PHP)': p.returnedBtr || '',
    'COMPLETION DATE': p.completionDate,
    'SITE VISITED': p.siteVisited ? 'Yes' : 'No',
    'LAST VISIT DATE': p.lastVisitDate,
    'INSPECTING ENGINEER': p.inspectingEngineer,
    'SITE VISIT FINDINGS': p.siteVisitFindings,
    'LACKING DOCUMENTS': p.lackingDocs,
    'AIIF MONITORING': p.aiifStatus,
    'SUBAYBAYAN STATUS': p.subaybayanStatus,
    'COUNTERPART / FOCAL': p.counterpart,
    REMARKS: p.remarks,
  };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes('"') || s.includes(',') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const EMPTY_FORM: Omit<ProjectRecord, 'rowNumber' | 'balance'> = {
  code: '',
  program: 'SBDP',
  year: '2026',
  lgu: '',
  barangay: '',
  title: '',
  projectType: '',
  allocation: 0,
  contractAmount: 0,
  contractor: '',
  itbDate: '',
  bidsDate: '',
  noaDate: '',
  contractDate: '',
  ntpDate: '',
  startedDate: '',
  duration: '',
  targetDate: '',
  physicalPct: 0,
  status: 'NOT YET STARTED',
  disbursement: 0,
  returnedBtr: 0,
  completionDate: '',
  siteVisited: false,
  lastVisitDate: '',
  inspectingEngineer: '',
  siteVisitFindings: '',
  lackingDocs: '',
  aiifStatus: 'NONE',
  subaybayanStatus: '',
  counterpart: '',
  remarks: '',
};

export default function PdmuTrackerDashboard({
  assignedProvince,
  focalUsername,
  canSwitchProvince = false,
}: PdmuTrackerDashboardProps) {
  const [selectedProvince, setSelectedProvince] = useState<ProvinceCode>(() =>
    toProvinceCode(assignedProvince)
  );
  const [activeNav, setActiveNav] = useState<NavSection>('overview');

  // Data state from live Google Sheet
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [assignments, setAssignments] = useState<AorAssignment[]>([]);
  const [siteVisits, setSiteVisits] = useState<SiteVisitEntry[]>([]);
  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [legacyWarning, setLegacyWarning] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Sync refs to prevent overlapping requests & unnecessary re-renders
  const inFlightRef = useRef<boolean>(false);
  const lastSignatureRef = useRef<string>('');
  const activeProvinceRef = useRef<ProvinceCode>(selectedProvince);

  // Master Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [programFilter, setProgramFilter] = useState<string>('ALL');
  const [lguFilter, setLguFilter] = useState<string>('ALL');
  const [barangayFilter, setBarangayFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [visitFilter, setVisitFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<TableViewMode>('smart');
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  // Pagination
  const [pageSize, setPageSize] = useState<number>(12);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageJump, setPageJump] = useState<string>('');

  // Summary Matrix filters
  const [summaryProgFilter, setSummaryProgFilter] = useState<string>('ALL');
  const [collapsedProgs, setCollapsedProgs] = useState<Record<string, boolean>>({});

  // Modals & Drawers
  const [inspectProject, setInspectProject] = useState<ProjectRecord | null>(null);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState<boolean>(false);
  const [editingRowNumber, setEditingRowNumber] = useState<number | null>(null);
  const [formState, setFormState] = useState<Omit<ProjectRecord, 'rowNumber' | 'balance'>>(EMPTY_FORM);
  const [customProgMode, setCustomProgMode] = useState<boolean>(false);
  const [customProgName, setCustomProgName] = useState<string>('');

  const [visitTarget, setVisitTarget] = useState<ProjectRecord | null>(null);
  const [visitForm, setVisitForm] = useState({
    visited: true,
    visitDate: getTodayIso(),
    engineer: '',
    physicalPct: '',
    findings: '',
    actionRequired: '',
    photoLink: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<ProjectRecord | null>(null);
  const [isAorModalOpen, setIsAorModalOpen] = useState<boolean>(false);
  const [aorDraft, setAorDraft] = useState<AorAssignment[]>([]);
  const [letterProject, setLetterProject] = useState<ProjectRecord | null>(null);

  const showToast = useCallback((type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4000);
  }, []);

  const fetchWorkspace = useCallback(
    async (silent = false, provCode: ProvinceCode = selectedProvince, forceApply = false) => {
      if (silent && inFlightRef.current) return;
      inFlightRef.current = true;
      if (!silent) setIsLoading(true);
      if (!silent) setErrorMsg('');

      try {
        const res = await fetch(
          `/api/pdmu-tracker?province=${encodeURIComponent(provCode)}&mode=workspace&_t=${Date.now()}`,
          { method: 'GET', cache: 'no-store', credentials: 'include' }
        );
        const data = await res.json();
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || `Failed to load tracker (${res.status})`);
        }

        if (activeProvinceRef.current !== provCode) return;

        const signature = JSON.stringify({
          p: data.projects ?? data.rows ?? [],
          a: data.assignments ?? [],
          v: data.siteVisits ?? [],
          g: data.programs ?? [],
        });

        setLastSyncedAt(
          new Date().toLocaleTimeString([], {
            hour: 'numeric',
            minute: '2-digit',
            second: '2-digit',
          })
        );

        if (!forceApply && silent && signature === lastSignatureRef.current) {
          return;
        }
        lastSignatureRef.current = signature;

        setLegacyWarning(!Array.isArray(data.projects) && Array.isArray(data.rows));

        if (Array.isArray(data.projects)) {
          setProjects((data.projects as RawRow[]).map(mapRawProject));
        } else if (Array.isArray(data.rows)) {
          setProjects((data.rows as RawRow[]).map(mapRawProject));
        } else {
          setProjects([]);
        }

        if (Array.isArray(data.assignments)) {
          setAssignments(
            (data.assignments as RawRow[]).map((a) => ({
              rowNumber: Number(a._rowNumber || 0),
              lgu: String(a['CITY/MUNICIPALITY'] ?? '').trim(),
              engineer: String(a['ASSIGNED ENGINEER / FOCAL'] ?? '').trim(),
              designation: String(a['DESIGNATION'] ?? '').trim(),
              contact: String(a['CONTACT NO.'] ?? '').trim(),
              email: String(a['EMAIL'] ?? '').trim(),
            }))
          );
        } else {
          setAssignments([]);
        }

        if (Array.isArray(data.siteVisits)) {
          setSiteVisits(
            (data.siteVisits as RawRow[]).map((v) => ({
              rowNumber: Number(v._rowNumber || 0),
              visitDate: String(v['VISIT DATE'] ?? '').trim(),
              projectCode: String(v['PROJECT CODE'] ?? '').trim(),
              lgu: String(v['CITY/MUNICIPALITY'] ?? '').trim(),
              barangay: String(v['BARANGAY'] ?? '').trim(),
              projectTitle: String(v['PROJECT TITLE'] ?? '').trim(),
              engineer: String(v['INSPECTING ENGINEER'] ?? '').trim(),
              physicalPct: String(v['PHYSICAL % OBSERVED'] ?? '').trim(),
              findings: String(v['FINDINGS / RECOMMENDATIONS'] ?? '').trim(),
              actionRequired: String(v['ACTION REQUIRED'] ?? '').trim(),
              photoLink: String(v['PHOTO / MOV LINK'] ?? '').trim(),
            }))
          );
        } else {
          setSiteVisits([]);
        }

        if (Array.isArray(data.programs)) {
          setPrograms(
            (data.programs as RawRow[])
              .map((p) => ({
                program: String(p['PROGRAM'] ?? '').trim(),
                fullName: String(p['FULL PROGRAM NAME'] ?? '').trim(),
                fundingSource: String(p['FUNDING SOURCE'] ?? 'LGSF').trim(),
                status: String(p['STATUS'] ?? 'Active').trim(),
              }))
              .filter((p) => p.program !== '')
          );
        } else {
          setPrograms([]);
        }
      } catch (err) {
        if (!silent) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to sync Provincial Tracker.'
          );
        }
      } finally {
        inFlightRef.current = false;
        if (!silent) setIsLoading(false);
      }
    },
    [selectedProvince]
  );

  // Fast 2-Second Non-Overlapping Live Sync + Instant Tab-Focus Refresh
  useEffect(() => {
    activeProvinceRef.current = selectedProvince;
    lastSignatureRef.current = '';
    setLguFilter('ALL');
    setBarangayFilter('ALL');
    setProgramFilter('ALL');
    setYearFilter('ALL');
    setStatusFilter('ALL');
    setVisitFilter('ALL');
    setCurrentPage(1);
    setInspectProject(null);

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (cancelled) return;
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(async () => {
        if (cancelled) return;
        if (document.visibilityState === 'visible') {
          await fetchWorkspace(true, selectedProvince);
        }
        scheduleNext();
      }, POLL_INTERVAL_MS);
    };

    (async () => {
      await fetchWorkspace(false, selectedProvince, true);
      scheduleNext();
    })();

    const handleInstantFocus = () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      fetchWorkspace(true, selectedProvince);
    };

    window.addEventListener('focus', handleInstantFocus);
    document.addEventListener('visibilitychange', handleInstantFocus);

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      window.removeEventListener('focus', handleInstantFocus);
      document.removeEventListener('visibilitychange', handleInstantFocus);
    };
  }, [selectedProvince, fetchWorkspace]);

  // Derived lists
  const allPrograms = useMemo(() => {
    const set = new Set<string>(DEFAULT_PROGRAMS);
    programs.forEach((p) => p.program && set.add(p.program));
    projects.forEach((p) => p.program && set.add(p.program));
    return Array.from(set);
  }, [programs, projects]);

  const allYears = useMemo(() => {
    const set = new Set<string>(DEFAULT_YEARS);
    projects.forEach((p) => p.year && set.add(p.year));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [projects]);

  const allLgus = useMemo(() => {
    const set = new Set<string>();
    assignments.forEach((a) => a.lgu && set.add(a.lgu));
    projects.forEach((p) => p.lgu && set.add(p.lgu));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [assignments, projects]);

  const availableBarangays = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (lguFilter !== 'ALL' && p.lgu.toLowerCase() !== lguFilter.toLowerCase()) return;
      if (p.barangay) set.add(p.barangay);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects, lguFilter]);

  const aorByLgu = useMemo(() => {
    const map = new Map<string, AorAssignment>();
    assignments.forEach((a) => {
      if (a.lgu) map.set(a.lgu.toLowerCase(), a);
    });
    return map;
  }, [assignments]);

  // Filtered Projects
  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (yearFilter !== 'ALL' && p.year !== yearFilter) return false;
      if (programFilter !== 'ALL' && p.program.toLowerCase() !== programFilter.toLowerCase()) {
        return false;
      }
      if (lguFilter !== 'ALL' && p.lgu.toLowerCase() !== lguFilter.toLowerCase()) return false;
      if (
        barangayFilter !== 'ALL' &&
        p.barangay.toLowerCase() !== barangayFilter.toLowerCase()
      ) {
        return false;
      }
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (visitFilter === 'VISITED' && !p.siteVisited) return false;
      if (visitFilter === 'NOT_VISITED' && p.siteVisited) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.lgu.toLowerCase().includes(q) ||
        p.barangay.toLowerCase().includes(q) ||
        p.contractor.toLowerCase().includes(q) ||
        p.lackingDocs.toLowerCase().includes(q)
      );
    });
  }, [
    projects,
    searchQuery,
    yearFilter,
    programFilter,
    lguFilter,
    barangayFilter,
    statusFilter,
    visitFilter,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    yearFilter,
    programFilter,
    lguFilter,
    barangayFilter,
    statusFilter,
    visitFilter,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedProjects = useMemo(
    () => filteredProjects.slice(startIdx, startIdx + pageSize),
    [filteredProjects, startIdx, pageSize]
  );

  // Overall KPI metrics
  const kpis = useMemo(() => {
    const total = projects.length;
    let completed = 0;
    let ongoing = 0;
    let proc = 0;
    let nys = 0;
    let cancelled = 0;
    let visited = 0;
    let lacking = 0;
    let alloc = 0;
    let disb = 0;
    let btr = 0;
    let bal = 0;
    let pctSum = 0;

    projects.forEach((p) => {
      if (p.status === 'COMPLETED') completed++;
      else if (p.status === 'ON-GOING') ongoing++;
      else if (p.status === 'PROCUREMENT') proc++;
      else if (p.status === 'CANCELLED') cancelled++;
      else nys++;
      if (p.siteVisited) visited++;
      if (p.lackingDocs.trim()) lacking++;
      alloc += p.allocation;
      disb += p.disbursement;
      btr += p.returnedBtr;
      bal += p.balance;
      pctSum += p.physicalPct;
    });

    const avgPhysical = total > 0 ? Math.round((pctSum / total) * 10) / 10 : 0;
    const disbPct = alloc > 0 ? Math.round((disb / alloc) * 1000) / 10 : 0;
    const visitPct = total > 0 ? Math.round((visited / total) * 100) : 0;

    return {
      total,
      completed,
      ongoing,
      proc,
      nys,
      cancelled,
      visited,
      lacking,
      alloc,
      disb,
      btr,
      bal,
      avgPhysical,
      disbPct,
      visitPct,
    };
  }, [projects]);

  // Dynamic LGSF Summary Matrix grouped by Program -> Year
  const summaryMatrix = useMemo(() => {
    const groupMap = new Map<
      string,
      {
        program: string;
        years: {
          year: string;
          total: number;
          nys: number;
          proc: number;
          ongoing: number;
          completed: number;
          cancelled: number;
          avgPct: number;
          alloc: number;
          disb: number;
          btr: number;
          bal: number;
          visited: number;
          lacking: number;
        }[];
        subtotal: {
          total: number;
          nys: number;
          proc: number;
          ongoing: number;
          completed: number;
          cancelled: number;
          avgPct: number;
          alloc: number;
          disb: number;
          btr: number;
          bal: number;
          visited: number;
          lacking: number;
        };
      }
    >();

    const byProgYear = new Map<string, ProjectRecord[]>();
    projects.forEach((p) => {
      const key = `${p.program}|||${p.year}`;
      const list = byProgYear.get(key) || [];
      list.push(p);
      byProgYear.set(key, list);
    });

    const progNames = Array.from(new Set(projects.map((p) => p.program))).sort();

    progNames.forEach((prog) => {
      const yearsForProg = Array.from(
        new Set(projects.filter((p) => p.program === prog).map((p) => p.year))
      ).sort();

      const yearRows = yearsForProg.map((yr) => {
        const list = byProgYear.get(`${prog}|||${yr}`) || [];
        const total = list.length;
        const nys = list.filter((x) => x.status === 'NOT YET STARTED').length;
        const proc = list.filter((x) => x.status === 'PROCUREMENT').length;
        const ongoing = list.filter((x) => x.status === 'ON-GOING').length;
        const completed = list.filter((x) => x.status === 'COMPLETED').length;
        const cancelled = list.filter((x) => x.status === 'CANCELLED').length;
        const avgPct =
          total > 0
            ? Math.round((list.reduce((s, x) => s + x.physicalPct, 0) / total) * 10) / 10
            : 0;
        const alloc = list.reduce((s, x) => s + x.allocation, 0);
        const disb = list.reduce((s, x) => s + x.disbursement, 0);
        const btr = list.reduce((s, x) => s + x.returnedBtr, 0);
        const bal = list.reduce((s, x) => s + x.balance, 0);
        const visited = list.filter((x) => x.siteVisited).length;
        const lacking = list.filter((x) => x.lackingDocs.trim() !== '').length;
        return {
          year: yr,
          total,
          nys,
          proc,
          ongoing,
          completed,
          cancelled,
          avgPct,
          alloc,
          disb,
          btr,
          bal,
          visited,
          lacking,
        };
      });

      const subTotal = yearRows.reduce((s, y) => s + y.total, 0);
      const subPct =
        subTotal > 0
          ? Math.round(
              (yearRows.reduce((s, y) => s + y.avgPct * y.total, 0) / subTotal) * 10
            ) / 10
          : 0;

      groupMap.set(prog, {
        program: prog,
        years: yearRows,
        subtotal: {
          total: subTotal,
          nys: yearRows.reduce((s, y) => s + y.nys, 0),
          proc: yearRows.reduce((s, y) => s + y.proc, 0),
          ongoing: yearRows.reduce((s, y) => s + y.ongoing, 0),
          completed: yearRows.reduce((s, y) => s + y.completed, 0),
          cancelled: yearRows.reduce((s, y) => s + y.cancelled, 0),
          avgPct: subPct,
          alloc: yearRows.reduce((s, y) => s + y.alloc, 0),
          disb: yearRows.reduce((s, y) => s + y.disb, 0),
          btr: yearRows.reduce((s, y) => s + y.btr, 0),
          bal: yearRows.reduce((s, y) => s + y.bal, 0),
          visited: yearRows.reduce((s, y) => s + y.visited, 0),
          lacking: yearRows.reduce((s, y) => s + y.lacking, 0),
        },
      });
    });

    return Array.from(groupMap.values());
  }, [projects]);

  // Engineer AOR cards grouped by assigned engineer
  const engineerCards = useMemo(() => {
    const groups = new Map<
      string,
      {
        engineer: string;
        designation: string;
        contact: string;
        email: string;
        lgus: string[];
        total: number;
        completed: number;
        ongoing: number;
        proc: number;
        nys: number;
        visited: number;
        lacking: number;
        alloc: number;
        disb: number;
      }
    >();

    assignments.forEach((a) => {
      const key = a.engineer || 'Unassigned AOR';
      const existing = groups.get(key) || {
        engineer: key,
        designation: a.designation || (a.engineer ? 'PDMU Engineer / Focal' : 'Assign in Manage AOR'),
        contact: a.contact,
        email: a.email,
        lgus: [],
        total: 0,
        completed: 0,
        ongoing: 0,
        proc: 0,
        nys: 0,
        visited: 0,
        lacking: 0,
        alloc: 0,
        disb: 0,
      };
      if (a.lgu && !existing.lgus.includes(a.lgu)) existing.lgus.push(a.lgu);
      groups.set(key, existing);
    });

    projects.forEach((p) => {
      const aor = aorByLgu.get(p.lgu.toLowerCase());
      const key = aor?.engineer || 'Unassigned AOR';
      const g = groups.get(key) || {
        engineer: key,
        designation: aor?.designation || 'Assign in Manage AOR',
        contact: aor?.contact || '',
        email: aor?.email || '',
        lgus: p.lgu ? [p.lgu] : [],
        total: 0,
        completed: 0,
        ongoing: 0,
        proc: 0,
        nys: 0,
        visited: 0,
        lacking: 0,
        alloc: 0,
        disb: 0,
      };
      if (p.lgu && !g.lgus.includes(p.lgu)) g.lgus.push(p.lgu);
      g.total++;
      if (p.status === 'COMPLETED') g.completed++;
      else if (p.status === 'ON-GOING') g.ongoing++;
      else if (p.status === 'PROCUREMENT') g.proc++;
      else if (p.status === 'NOT YET STARTED') g.nys++;
      if (p.siteVisited) g.visited++;
      if (p.lackingDocs.trim()) g.lacking++;
      g.alloc += p.allocation;
      g.disb += p.disbursement;
      groups.set(key, g);
    });

    return Array.from(groups.values()).sort((a, b) => b.total - a.total);
  }, [assignments, projects, aorByLgu]);

  const lackingProjects = useMemo(
    () => projects.filter((p) => p.lackingDocs.trim() !== ''),
    [projects]
  );

  // Actions
  function openAddProjectModal() {
    setEditingRowNumber(null);
    setCustomProgMode(false);
    setCustomProgName('');
    setFormState({
      ...EMPTY_FORM,
      lgu: lguFilter !== 'ALL' ? lguFilter : allLgus[0] || '',
      program: programFilter !== 'ALL' ? programFilter : 'SBDP',
      year: yearFilter !== 'ALL' ? yearFilter : '2026',
    });
    setIsProjectModalOpen(true);
  }

  function openEditProjectModal(p: ProjectRecord) {
    setEditingRowNumber(p.rowNumber);
    setCustomProgMode(false);
    setCustomProgName('');
    setFormState({
      code: p.code,
      program: p.program,
      year: p.year,
      lgu: p.lgu,
      barangay: p.barangay,
      title: p.title,
      projectType: p.projectType,
      allocation: p.allocation,
      contractAmount: p.contractAmount,
      contractor: p.contractor,
      itbDate: p.itbDate,
      bidsDate: p.bidsDate,
      noaDate: p.noaDate,
      contractDate: p.contractDate,
      ntpDate: p.ntpDate,
      startedDate: p.startedDate,
      duration: p.duration,
      targetDate: p.targetDate,
      physicalPct: p.physicalPct,
      status: p.status,
      disbursement: p.disbursement,
      returnedBtr: p.returnedBtr,
      completionDate: p.completionDate,
      siteVisited: p.siteVisited,
      lastVisitDate: p.lastVisitDate,
      inspectingEngineer: p.inspectingEngineer,
      siteVisitFindings: p.siteVisitFindings,
      lackingDocs: p.lackingDocs,
      aiifStatus: p.aiifStatus,
      subaybayanStatus: p.subaybayanStatus,
      counterpart: p.counterpart,
      remarks: p.remarks,
    });
    setIsProjectModalOpen(true);
  }

  async function handleSaveProject(e: React.FormEvent) {
    e.preventDefault();
    const finalProg = customProgMode ? customProgName.trim().toUpperCase() : formState.program;
    if (!finalProg) {
      showToast('error', 'Please enter or select a Program name.');
      return;
    }
    if (!formState.title.trim() || !formState.lgu.trim()) {
      showToast('error', 'City/Municipality and Project Title are required.');
      return;
    }

    setIsSaving(true);
    try {
      const action = editingRowNumber ? 'update_project' : 'add_project';
      const payload = {
        action,
        province: selectedProvince,
        rowNumber: editingRowNumber,
        record: projectToSheetRecord({ ...formState, program: finalProg }),
      };

      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to save project.');
      }

      showToast(
        'success',
        editingRowNumber
          ? `Project updated in ${getProvinceName(selectedProvince)} Google Sheet.`
          : `New project saved to ${getProvinceName(selectedProvince)} Google Sheet.`
      );
      setIsProjectModalOpen(false);
      setInspectProject(null);
      await fetchWorkspace(true, selectedProvince, true);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'delete_project',
          province: selectedProvince,
          rowNumber: deleteTarget.rowNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to delete project.');
      }
      showToast('success', `Deleted Row #${deleteTarget.rowNumber} from Google Sheet.`);
      setDeleteTarget(null);
      setInspectProject(null);
      await fetchWorkspace(true, selectedProvince, true);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setIsSaving(false);
    }
  }

  function openVisitModal(p: ProjectRecord) {
    const aor = aorByLgu.get(p.lgu.toLowerCase());
    setVisitTarget(p);
    setVisitForm({
      visited: true,
      visitDate: p.lastVisitDate || getTodayIso(),
      engineer: p.inspectingEngineer || aor?.engineer || focalUsername || '',
      physicalPct: String(p.physicalPct),
      findings: p.siteVisitFindings || '',
      actionRequired: '',
      photoLink: '',
    });
  }

  async function handleSaveSiteVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!visitTarget) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'log_site_visit',
          province: selectedProvince,
          rowNumber: visitTarget.rowNumber,
          visit: {
            ...visitForm,
            projectCode: visitTarget.code,
            lgu: visitTarget.lgu,
            barangay: visitTarget.barangay,
            projectTitle: visitTarget.title,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to log site visit.');
      }
      showToast('success', 'Site visit status synced to ALL PROJECTS & SITE VISIT LOG.');
      setVisitTarget(null);
      setInspectProject(null);
      await fetchWorkspace(true, selectedProvince, true);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Site visit save failed.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveAor(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch('/api/pdmu-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'update_aor',
          province: selectedProvince,
          assignments: aorDraft.map((a) => ({
            'CITY/MUNICIPALITY': a.lgu,
            'ASSIGNED ENGINEER / FOCAL': a.engineer,
            DESIGNATION: a.designation,
            'CONTACT NO.': a.contact,
            EMAIL: a.email,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to save AOR assignments.');
      }
      showToast('success', 'AOR Assignments saved to Google Sheet.');
      setIsAorModalOpen(false);
      await fetchWorkspace(true, selectedProvince, true);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'AOR update failed.');
    } finally {
      setIsSaving(false);
    }
  }

  function handleExportProjectsCsv() {
    const cols = [
      'PROJECT CODE', 'PROGRAM', 'YEAR', 'CITY/MUNICIPALITY', 'BARANGAY',
      'PROJECT TITLE', 'PROJECT TYPE', 'ALLOCATION (PHP)', 'CONTRACT AMOUNT (PHP)',
      'NAME OF CONTRACTOR', 'PHYSICAL %', 'STATUS', 'DISBURSEMENT (PHP)',
      'RETURNED TO BTR (PHP)', 'BALANCE (PHP)', 'SITE VISITED', 'LAST VISIT DATE',
      'INSPECTING ENGINEER', 'LACKING DOCUMENTS', 'REMARKS',
    ];
    const lines = [
      cols.map(escapeCsvCell).join(','),
      ...filteredProjects.map((p) =>
        [
          p.code, p.program, p.year, p.lgu, p.barangay, p.title, p.projectType,
          p.allocation, p.contractAmount, p.contractor, p.physicalPct, p.status,
          p.disbursement, p.returnedBtr, p.balance, p.siteVisited ? 'Yes' : 'No',
          p.lastVisitDate, p.inspectingEngineer, p.lackingDocs, p.remarks,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pdmu-${selectedProvince.toLowerCase()}-projects-${getTodayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportSummaryCsv() {
    const cols = [
      'PROGRAM', 'YEAR', 'TOTAL PROJECTS', 'NOT YET STARTED', 'PROCUREMENT',
      'ON-GOING', 'COMPLETED', 'CANCELLED', '% ACCOMPLISHMENT',
      'ALLOCATION (PHP)', 'DISBURSED (PHP)', 'RETURNED TO BTR (PHP)', 'BALANCE (PHP)',
      'SITE VISITED', 'WITH LACKING DOCS',
    ];
    const lines = [cols.map(escapeCsvCell).join(',')];
    summaryMatrix.forEach((g) => {
      g.years.forEach((y) => {
        lines.push(
          [
            g.program, y.year, y.total, y.nys, y.proc, y.ongoing, y.completed,
            y.cancelled, `${y.avgPct}%`, y.alloc, y.disb, y.btr, y.bal,
            y.visited, y.lacking,
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pdmu-${selectedProvince.toLowerCase()}-lgsf-summary-${getTodayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function drillDownToProjects(opts: {
    program?: string;
    year?: string;
    lgu?: string;
    status?: string;
    visit?: string;
  }) {
    setProgramFilter(opts.program || 'ALL');
    setYearFilter(opts.year || 'ALL');
    setLguFilter(opts.lgu || 'ALL');
    setBarangayFilter('ALL');
    setStatusFilter(opts.status || 'ALL');
    setVisitFilter(opts.visit || 'ALL');
    setActiveNav('projects');
  }

  function buildLetterText(p: ProjectRecord): string {
    const aor = aorByLgu.get(p.lgu.toLowerCase());
    return `Republic of the Philippines
DEPARTMENT OF THE INTERIOR AND LOCAL GOVERNMENT
Caraga Region — ${getProvinceName(selectedProvince)} Provincial Office
Project Development and Management Unit (PDMU)

Date: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}

HON. LOCAL CHIEF EXECUTIVE
Municipality/City of ${p.lgu}
${getProvinceName(selectedProvince)}

Subject: FOLLOW-UP ON LACKING DOCUMENTARY REQUIREMENTS — ${p.program} FY ${p.year}

Dear Mayor:

Greetings from DILG ${getProvinceName(selectedProvince)}!

In line with our continuous monitoring of Locally-Funded Projects, our records indicate the following pending documentary requirement(s) for your LGU's project:

• Project Code: ${p.code || 'N/A'}
• Project Title: ${p.title}
• Location: ${p.barangay ? `${p.barangay}, ` : ''}${p.lgu}
• Allocation: ${formatPhp(p.allocation)} | Disbursed: ${formatPhp(p.disbursement)}
• Current Status: ${p.status} (${p.physicalPct}% Physical)
• Lacking Document(s): ${p.lackingDocs || 'Please coordinate for documentary compliance'}

May we respectfully request your good office, through the Municipal/City Engineering Office, to submit the required document(s) at the earliest possible time to ensure timely compliance and fund utilization.

For coordination, please contact your assigned PDMU Engineer:
${aor?.engineer || 'PDMU Provincial Focal'}${aor?.designation ? ` (${aor.designation})` : ''}${aor?.contact ? ` • ${aor.contact}` : ''}${aor?.email ? ` • ${aor.email}` : ''}

Very truly yours,

PDMU Provincial Monitoring Team
DILG ${getProvinceName(selectedProvince)}`;
  }

  const navItems: { id: NavSection; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'summary', label: 'LGSF Summary' },
    { id: 'projects', label: 'All Projects', count: projects.length },
    { id: 'aor', label: 'AOR Assignments', count: allLgus.length },
    { id: 'visits', label: 'Site Visits', count: kpis.visited },
    { id: 'lacking', label: 'Lacking Docs', count: kpis.lacking },
  ];

  const visibleSummaryGroups =
    summaryProgFilter === 'ALL'
      ? summaryMatrix
      : summaryMatrix.filter((g) => g.program === summaryProgFilter);

  const maxProgramAlloc = Math.max(
    1,
    ...summaryMatrix.map((g) => g.subtotal.alloc)
  );

  return (
    <div className="min-h-[82vh] rounded-2xl border border-[#eaecf0] bg-[#f5f7fb] font-sans text-[#111827] shadow-sm overflow-hidden flex flex-col">
      {/* Clean Minimalist Top Bar */}
      <div className="bg-white border-b border-[#eaecf0] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#566cf5] text-white flex items-center justify-center font-black text-xs shadow-sm">
            PM
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#111827]">PDMU Monitor</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live • 2s Sync
              </span>
            </div>
            <div className="text-[11px] text-[#667085] tabular-nums">
              {getProvinceName(selectedProvince)} • LGSF Tracker
              {lastSyncedAt ? ` • Synced ${lastSyncedAt}` : ''}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSwitchProvince && (
            <select
              aria-label="Select province"
              value={selectedProvince}
              onChange={(e) => setSelectedProvince(e.target.value as ProvinceCode)}
              className="rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] focus:border-[#566cf5] focus:outline-none cursor-pointer"
            >
              {PROVINCE_OPTIONS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={isLoading}
            onClick={() => fetchWorkspace(false, selectedProvince, true)}
            className="rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#f9fafb] disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? 'Syncing...' : 'Sync Now'}
          </button>

          <button
            type="button"
            onClick={openAddProjectModal}
            className="rounded-full bg-[#566cf5] hover:bg-[#4357e0] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
          >
            + Log Project
          </button>
        </div>
      </div>

      {/* Main Split: White Monitoring Flow Sidebar + Light Canvas */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <aside className="lg:w-56 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#eaecf0] py-3">
          <div className="px-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-[#98a2b3]">
            Monitoring Flow
          </div>
          <nav className="flex lg:flex-col overflow-x-auto lg:overflow-visible px-2 lg:px-0 gap-1 lg:gap-0.5">
            {navItems.map((item) => {
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveNav(item.id)}
                  className={`flex items-center justify-between whitespace-nowrap px-4 py-2.5 text-xs font-semibold transition cursor-pointer rounded-lg lg:rounded-none ${
                    active
                      ? 'bg-[#eff2fe] text-[#566cf5] lg:border-l-[3px] lg:border-[#566cf5]'
                      : 'text-[#475467] hover:bg-[#f9fafb] hover:text-[#111827] lg:border-l-[3px] lg:border-transparent'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                        item.id === 'lacking' && item.count > 0
                          ? 'bg-rose-50 text-rose-700'
                          : active
                          ? 'bg-[#566cf5]/15 text-[#566cf5]'
                          : 'bg-[#f2f4f7] text-[#667085]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 overflow-x-hidden">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => fetchWorkspace(false, selectedProvince, true)}
                className="rounded-lg bg-rose-600 px-3 py-1 text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {legacyWarning && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <strong>Heads-up:</strong> This province&apos;s Google Sheet is still running the old Apps Script. Deploy the new unified <strong className="font-semibold">Code.gs</strong> as a <strong>New version</strong> on its Google Sheet.
            </div>
          )}

          {/* ==================== 1. OVERVIEW ==================== */}
          {activeNav === 'overview' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold text-[#111827]">
                    {getProvinceName(selectedProvince)} — Executive Overview
                  </h1>
                  <p className="text-xs text-[#667085]">
                    Real-time snapshot of LGSF physical accomplishment, financial utilization, site inspections, and LGU compliance.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNav('summary')}
                  className="text-xs font-semibold text-[#566cf5] hover:underline cursor-pointer"
                >
                  Open Full LGSF Summary &rarr;
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#eaecf0] bg-white p-5">
                  <div className="text-xs font-medium text-[#667085]">Total Projects</div>
                  <div className="mt-1 text-2xl font-bold text-[#111827] tabular-nums">
                    {isLoading ? '—' : kpis.total.toLocaleString()}
                  </div>
                  <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-[#f2f4f7]">
                    {kpis.total > 0 && (
                      <>
                        <div style={{ width: `${(kpis.completed / kpis.total) * 100}%` }} className="bg-emerald-500" />
                        <div style={{ width: `${(kpis.ongoing / kpis.total) * 100}%` }} className="bg-[#566cf5]" />
                        <div style={{ width: `${(kpis.proc / kpis.total) * 100}%` }} className="bg-amber-400" />
                        <div style={{ width: `${(kpis.nys / kpis.total) * 100}%` }} className="bg-rose-400" />
                      </>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-3 text-[11px] text-[#667085] tabular-nums">
                    <span className="text-emerald-700 font-semibold">{kpis.completed} Done</span>
                    <span className="text-[#566cf5] font-semibold">{kpis.ongoing} On-going</span>
                    <span>{kpis.nys} NYS</span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#eaecf0] bg-white p-5">
                  <div className="text-xs font-medium text-[#667085]">Total Allocation</div>
                  <div className="mt-1 text-2xl font-bold text-[#111827] tabular-nums">
                    {isLoading ? '—' : formatPhpCompact(kpis.alloc)}
                  </div>
                  <div className="mt-2 text-xs text-[#667085] tabular-nums">
                    Disbursed:{' '}
                    <strong className="text-emerald-700 font-semibold">
                      {formatPhpCompact(kpis.disb)} ({kpis.disbPct}%)
                    </strong>
                  </div>
                  <div className="mt-1 text-[11px] text-[#98a2b3] tabular-nums">
                    Balance: {formatPhpCompact(kpis.bal)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveNav('visits')}
                  className="rounded-xl border border-[#eaecf0] bg-white p-5 text-left hover:border-[#566cf5] transition cursor-pointer"
                >
                  <div className="text-xs font-medium text-[#667085]">Engineer Site Visits</div>
                  <div className="mt-1 text-2xl font-bold text-[#111827] tabular-nums">
                    {isLoading ? '—' : `${kpis.visited} / ${kpis.total}`}
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f2f4f7]">
                    <div
                      style={{ width: `${kpis.visitPct}%` }}
                      className="h-full bg-[#566cf5] rounded-full"
                    />
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-[#566cf5] tabular-nums">
                    {kpis.visitPct}% inspected • View Site Visits &rarr;
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveNav('lacking')}
                  className="rounded-xl border border-[#eaecf0] bg-white p-5 text-left hover:border-rose-300 transition cursor-pointer"
                >
                  <div className="text-xs font-medium text-[#667085]">Projects w/ Lacking Docs</div>
                  <div className="mt-1 text-2xl font-bold text-rose-600 tabular-nums">
                    {isLoading ? '—' : kpis.lacking}
                  </div>
                  <div className="mt-2 text-xs text-[#667085] tabular-nums">
                    Avg Physical Progress:{' '}
                    <strong className="text-[#111827] font-semibold">{kpis.avgPhysical}%</strong>
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-rose-600">
                    Open Action Queue &rarr;
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#eaecf0] bg-white p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#111827]">Financials by Program</h3>
                      <p className="text-[11px] text-[#667085]">Allocation vs. Disbursed (click to filter)</p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[#667085]">
                      <span className="flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-[#566cf5]" /> Allocation
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Disbursed
                      </span>
                    </div>
                  </div>
                  {summaryMatrix.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#98a2b3]">
                      No projects logged yet. Click &ldquo;+ Log Project&rdquo; to begin.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {summaryMatrix.map((g) => {
                        const allocW = Math.max(4, (g.subtotal.alloc / maxProgramAlloc) * 100);
                        const disbW =
                          g.subtotal.alloc > 0
                            ? (g.subtotal.disb / maxProgramAlloc) * 100
                            : 0;
                        return (
                          <button
                            key={g.program}
                            type="button"
                            onClick={() => drillDownToProjects({ program: g.program })}
                            className="w-full text-left group rounded-lg p-2 hover:bg-[#f9fafb] transition cursor-pointer"
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-bold text-[#111827] group-hover:text-[#566cf5]">
                                {g.program}{' '}
                                <span className="font-normal text-[#98a2b3] tabular-nums">
                                  ({g.subtotal.total})
                                </span>
                              </span>
                              <span className="text-xs font-medium text-[#475467] tabular-nums">
                                {formatPhpCompact(g.subtotal.disb)} /{' '}
                                <strong className="font-semibold text-[#111827]">
                                  {formatPhpCompact(g.subtotal.alloc)}
                                </strong>
                              </span>
                            </div>
                            <div className="space-y-1">
                              <div className="h-2 w-full rounded-full bg-[#f2f4f7] overflow-hidden">
                                <div
                                  style={{ width: `${allocW}%` }}
                                  className="h-full rounded-full bg-[#566cf5]"
                                />
                              </div>
                              <div className="h-2 w-full rounded-full bg-[#f2f4f7] overflow-hidden">
                                <div
                                  style={{ width: `${disbW}%` }}
                                  className="h-full rounded-full bg-emerald-500"
                                />
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#eaecf0] bg-white p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#111827]">AOR Status Snapshot</h3>
                      <p className="text-[11px] text-[#667085]">Projects &amp; visits per assigned engineer</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveNav('aor')}
                      className="text-xs font-semibold text-[#566cf5] hover:underline cursor-pointer"
                    >
                      Manage AOR &rarr;
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {engineerCards.slice(0, 6).map((eng) => (
                      <div
                        key={eng.engineer}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#eaecf0] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#111827] truncate">
                            {eng.engineer}
                          </div>
                          <div className="text-[11px] text-[#667085] truncate tabular-nums">
                            {eng.lgus.length} LGU(s): {eng.lgus.slice(0, 3).join(', ')}
                            {eng.lgus.length > 3 ? ` +${eng.lgus.length - 3}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[11px] tabular-nums">
                          <span className="rounded-full bg-[#f2f4f7] px-2 py-0.5 font-bold text-[#344054]">
                            {eng.total} proj
                          </span>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                            {eng.visited} visited
                          </span>
                          {eng.lacking > 0 && (
                            <span className="rounded-full bg-rose-50 px-2 py-0.5 font-bold text-rose-700">
                              {eng.lacking} lacking
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                    {engineerCards.length === 0 && (
                      <div className="py-8 text-center text-xs text-[#98a2b3]">
                        No AOR assignments loaded yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 2. LGSF SUMMARY ==================== */}
          {activeNav === 'summary' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-[#111827]">
                    LGSF Summary Matrix (Dynamic)
                  </h1>
                  <p className="text-xs text-[#667085]">
                    Auto-calculated live from <strong className="font-semibold text-[#344054]">ALL PROJECTS</strong>. Click any Program-Year row to view its projects.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportSummaryCsv}
                  className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-2 text-xs font-semibold text-[#344054] hover:bg-[#f9fafb] cursor-pointer"
                >
                  Export Summary CSV
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <button
                  type="button"
                  onClick={() => setSummaryProgFilter('ALL')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    summaryProgFilter === 'ALL'
                      ? 'bg-[#566cf5] text-white'
                      : 'bg-white border border-[#eaecf0] text-[#475467] hover:bg-[#f9fafb]'
                  }`}
                >
                  All Programs ({projects.length})
                </button>
                {summaryMatrix.map((g) => (
                  <button
                    key={g.program}
                    type="button"
                    onClick={() => setSummaryProgFilter(g.program)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      summaryProgFilter === g.program
                        ? 'bg-[#566cf5] text-white'
                        : 'bg-white border border-[#eaecf0] text-[#475467] hover:bg-[#f9fafb]'
                    }`}
                  >
                    {g.program} ({g.subtotal.total})
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-[#eaecf0] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#eaecf0] bg-[#f9fafb] text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                      <tr>
                        <th className="px-4 py-3">Program / Year</th>
                        <th className="px-3 py-3 text-center">Total</th>
                        <th className="px-3 py-3 text-center">NYS</th>
                        <th className="px-3 py-3 text-center">Proc.</th>
                        <th className="px-3 py-3 text-center">On-going</th>
                        <th className="px-3 py-3 text-center">Completed</th>
                        <th className="px-3 py-3 text-center">% Phys.</th>
                        <th className="px-3 py-3 text-right">Allocation</th>
                        <th className="px-3 py-3 text-right">Disbursed</th>
                        <th className="px-3 py-3 text-right">Returned BTr</th>
                        <th className="px-3 py-3 text-right">Balance</th>
                        <th className="px-3 py-3 text-center">Visited</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eaecf0]">
                      {visibleSummaryGroups.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="px-4 py-10 text-center text-[#98a2b3]">
                            No projects yet in {getProvinceName(selectedProvince)}.
                          </td>
                        </tr>
                      ) : (
                        visibleSummaryGroups.map((g) => {
                          const collapsed = Boolean(collapsedProgs[g.program]);
                          return (
                            <React.Fragment key={g.program}>
                              <tr className="bg-[#f5f7fb] font-bold text-[#111827]">
                                <td className="px-4 py-2.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCollapsedProgs((prev) => ({
                                        ...prev,
                                        [g.program]: !prev[g.program],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1.5 text-[#566cf5] cursor-pointer"
                                  >
                                    <span>{collapsed ? '▸' : '▾'}</span>
                                    <span>{g.program} TOTAL</span>
                                  </button>
                                </td>
                                <td className="px-3 py-2.5 text-center">{g.subtotal.total}</td>
                                <td className="px-3 py-2.5 text-center text-rose-600">{g.subtotal.nys}</td>
                                <td className="px-3 py-2.5 text-center text-amber-600">{g.subtotal.proc}</td>
                                <td className="px-3 py-2.5 text-center text-[#566cf5]">{g.subtotal.ongoing}</td>
                                <td className="px-3 py-2.5 text-center text-emerald-700">{g.subtotal.completed}</td>
                                <td className="px-3 py-2.5 text-center">{g.subtotal.avgPct}%</td>
                                <td className="px-3 py-2.5 text-right">{formatPhp(g.subtotal.alloc)}</td>
                                <td className="px-3 py-2.5 text-right text-emerald-700">{formatPhp(g.subtotal.disb)}</td>
                                <td className="px-3 py-2.5 text-right text-[#667085]">{formatPhp(g.subtotal.btr)}</td>
                                <td className="px-3 py-2.5 text-right">{formatPhp(g.subtotal.bal)}</td>
                                <td className="px-3 py-2.5 text-center">{g.subtotal.visited}</td>
                              </tr>
                              {!collapsed &&
                                g.years.map((y) => (
                                  <tr
                                    key={`${g.program}-${y.year}`}
                                    onClick={() =>
                                      drillDownToProjects({ program: g.program, year: y.year })
                                    }
                                    className="hover:bg-[#eff2fe]/50 transition cursor-pointer"
                                  >
                                    <td className="pl-9 pr-4 py-2.5 font-medium text-[#344054]">
                                      FY {y.year}
                                    </td>
                                    <td className="px-3 py-2.5 text-center font-semibold">{y.total}</td>
                                    <td className="px-3 py-2.5 text-center text-rose-600">{y.nys}</td>
                                    <td className="px-3 py-2.5 text-center text-amber-600">{y.proc}</td>
                                    <td className="px-3 py-2.5 text-center text-[#566cf5]">{y.ongoing}</td>
                                    <td className="px-3 py-2.5 text-center text-emerald-700">{y.completed}</td>
                                    <td className="px-3 py-2.5 text-center">{y.avgPct}%</td>
                                    <td className="px-3 py-2.5 text-right font-medium text-[#111827]">{formatPhp(y.alloc)}</td>
                                    <td className="px-3 py-2.5 text-right font-medium text-emerald-700">{formatPhp(y.disb)}</td>
                                    <td className="px-3 py-2.5 text-right text-[#667085]">{formatPhp(y.btr)}</td>
                                    <td className="px-3 py-2.5 text-right font-medium text-[#111827]">{formatPhp(y.bal)}</td>
                                    <td className="px-3 py-2.5 text-center">{y.visited}</td>
                                  </tr>
                                ))}
                            </React.Fragment>
                          );
                        })
                      )}

                      {visibleSummaryGroups.length > 0 && (
                        <tr className="bg-[#111827] text-white font-bold">
                          <td className="px-4 py-3">GRAND TOTAL</td>
                          <td className="px-3 py-3 text-center">{kpis.total}</td>
                          <td className="px-3 py-3 text-center text-rose-300">{kpis.nys}</td>
                          <td className="px-3 py-3 text-center text-amber-300">{kpis.proc}</td>
                          <td className="px-3 py-3 text-center text-indigo-300">{kpis.ongoing}</td>
                          <td className="px-3 py-3 text-center text-emerald-300">{kpis.completed}</td>
                          <td className="px-3 py-3 text-center">{kpis.avgPhysical}%</td>
                          <td className="px-3 py-3 text-right">{formatPhp(kpis.alloc)}</td>
                          <td className="px-3 py-3 text-right text-emerald-300">{formatPhp(kpis.disb)}</td>
                          <td className="px-3 py-3 text-right text-slate-300">{formatPhp(kpis.btr)}</td>
                          <td className="px-3 py-3 text-right">{formatPhp(kpis.bal)}</td>
                          <td className="px-3 py-3 text-center">{kpis.visited}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 3. ALL PROJECTS ==================== */}
          {activeNav === 'projects' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-[#111827]">All Projects</h1>
                  <p className="text-xs text-[#667085] tabular-nums">
                    {filteredProjects.length} matching of {projects.length} total projects in {getProvinceName(selectedProvince)}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-[#eaecf0] bg-white p-0.5 text-[11px] font-semibold">
                    {(
                      [
                        ['smart', 'Smart View'],
                        ['procurement', 'Procurement'],
                        ['financials', 'Financials'],
                        ['full', 'All Columns'],
                      ] as [TableViewMode, string][]
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setViewMode(m)}
                        className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                          viewMode === m
                            ? 'bg-[#eff2fe] text-[#566cf5]'
                            : 'text-[#667085] hover:text-[#111827]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={filteredProjects.length === 0}
                    onClick={handleExportProjectsCsv}
                    className="rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#f9fafb] disabled:opacity-50 cursor-pointer"
                  >
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#eaecf0] bg-white p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, code, contractor..."
                    className="xl:col-span-2 rounded-lg border border-[#d0d5dd] bg-[#f9fafb] focus:bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#566cf5] focus:outline-none"
                  />
                  <select
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-2 text-xs font-medium text-[#344054] tabular-nums"
                  >
                    <option value="ALL">All Years</option>
                    {allYears.map((y) => (
                      <option key={y} value={y}>
                        FY {y}
                      </option>
                    ))}
                  </select>
                  <select
                    value={programFilter}
                    onChange={(e) => setProgramFilter(e.target.value)}
                    className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-2 text-xs font-medium text-[#344054]"
                  >
                    <option value="ALL">All Programs</option>
                    {allPrograms.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <select
                    value={lguFilter}
                    onChange={(e) => {
                      setLguFilter(e.target.value);
                      setBarangayFilter('ALL');
                    }}
                    className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-2 text-xs font-medium text-[#344054]"
                  >
                    <option value="ALL">All Municipalities/Cities</option>
                    {allLgus.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <select
                    value={barangayFilter}
                    onChange={(e) => setBarangayFilter(e.target.value)}
                    disabled={availableBarangays.length === 0}
                    className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-2 text-xs font-medium text-[#344054] disabled:opacity-50"
                  >
                    <option value="ALL">All Barangays</option>
                    {availableBarangays.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-2 text-xs font-medium text-[#344054]"
                  >
                    <option value="ALL">All Statuses</option>
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f2f4f7]">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[#667085] font-medium">Site Visit:</span>
                    {(
                      [
                        ['ALL', 'All'],
                        ['VISITED', 'Visited'],
                        ['NOT_VISITED', 'Not Yet Visited'],
                      ] as [string, string][]
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setVisitFilter(val)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          visitFilter === val
                            ? 'bg-[#eff2fe] text-[#566cf5]'
                            : 'text-[#667085] hover:bg-[#f2f4f7]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setYearFilter('ALL');
                      setProgramFilter('ALL');
                      setLguFilter('ALL');
                      setBarangayFilter('ALL');
                      setStatusFilter('ALL');
                      setVisitFilter('ALL');
                    }}
                    className="text-xs font-semibold text-[#566cf5] hover:underline cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#eaecf0] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#eaecf0] bg-white text-[10px] font-bold uppercase tracking-wider text-[#98a2b3]">
                      <tr>
                        {viewMode === 'smart' && <th className="w-8 px-2 py-3" />}
                        <th className="px-3 py-3 whitespace-nowrap">Code / Program</th>
                        <th className="px-3 py-3 min-w-[220px]">Project Title &amp; Location</th>
                        {viewMode === 'smart' && (
                          <>
                            <th className="px-3 py-3 whitespace-nowrap">Status &amp; %</th>
                            <th className="px-3 py-3 whitespace-nowrap">Allocation / Disb.</th>
                            <th className="px-3 py-3 whitespace-nowrap">Procurement</th>
                            <th className="px-3 py-3 whitespace-nowrap">Site Visit</th>
                          </>
                        )}
                        {viewMode === 'procurement' && (
                          <>
                            <th className="px-3 py-3 whitespace-nowrap">Contractor</th>
                            <th className="px-3 py-3 whitespace-nowrap">ITB PhilGEPS</th>
                            <th className="px-3 py-3 whitespace-nowrap">Bid Opening</th>
                            <th className="px-3 py-3 whitespace-nowrap">NOA</th>
                            <th className="px-3 py-3 whitespace-nowrap">Contract</th>
                            <th className="px-3 py-3 whitespace-nowrap">NTP</th>
                            <th className="px-3 py-3 whitespace-nowrap">Started</th>
                            <th className="px-3 py-3 whitespace-nowrap">Target</th>
                          </>
                        )}
                        {viewMode === 'financials' && (
                          <>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Allocation</th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Contract Amt</th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Disbursement</th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Returned BTr</th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Balance</th>
                            <th className="px-3 py-3 whitespace-nowrap">Status</th>
                          </>
                        )}
                        {viewMode === 'full' && (
                          <>
                            <th className="px-3 py-3 whitespace-nowrap">Type</th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Allocation</th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Contract</th>
                            <th className="px-3 py-3 whitespace-nowrap">Contractor</th>
                            <th className="px-3 py-3 whitespace-nowrap">NOA / NTP</th>
                            <th className="px-3 py-3 whitespace-nowrap">Phys % / Status</th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Disbursed</th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">Balance</th>
                            <th className="px-3 py-3 whitespace-nowrap">Site Visit</th>
                            <th className="px-3 py-3 min-w-[160px]">Lacking Docs</th>
                            <th className="px-3 py-3 min-w-[160px]">Remarks</th>
                          </>
                        )}
                        <th className="sticky right-0 bg-white px-3 py-3 text-right shadow-[-4px_0_8px_rgba(16,24,40,0.04)]">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f2f4f7]">
                      {isLoading ? (
                        <tr>
                          <td colSpan={14} className="px-4 py-12 text-center text-[#667085]">
                            Syncing live records from Google Sheet...
                          </td>
                        </tr>
                      ) : paginatedProjects.length === 0 ? (
                        <tr>
                          <td colSpan={14} className="px-4 py-12 text-center text-[#667085]">
                            No projects match your filters. Click <strong>+ Log Project</strong> to add one.
                          </td>
                        </tr>
                      ) : (
                        paginatedProjects.map((p) => {
                          const isExpanded = expandedRow === p.rowNumber;
                          const procSteps = [
                            p.itbDate,
                            p.bidsDate,
                            p.noaDate,
                            p.contractDate,
                            p.ntpDate,
                            p.startedDate,
                          ];
                          const procCount = procSteps.filter(Boolean).length;

                          return (
                            <React.Fragment key={p.rowNumber}>
                              <tr className="hover:bg-[#f9fafb] transition">
                                {viewMode === 'smart' && (
                                  <td className="px-2 py-3 text-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedRow(isExpanded ? null : p.rowNumber)
                                      }
                                      className="text-[#98a2b3] hover:text-[#566cf5] cursor-pointer"
                                      title="Expand all details"
                                    >
                                      {isExpanded ? '▾' : '▸'}
                                    </button>
                                  </td>
                                )}
                                <td className="px-3 py-3 whitespace-nowrap">
                                  <div className="text-xs font-semibold text-[#111827] tabular-nums">
                                    {p.code || `Row #${p.rowNumber}`}
                                  </div>
                                  <div className="mt-0.5 text-[10px] font-semibold text-[#566cf5] tabular-nums">
                                    {p.program} • {p.year}
                                  </div>
                                </td>
                                <td className="px-3 py-3 max-w-[300px]">
                                  <button
                                    type="button"
                                    onClick={() => setInspectProject(p)}
                                    className="text-left font-semibold text-[#111827] hover:text-[#566cf5] line-clamp-2 cursor-pointer"
                                  >
                                    {p.title || 'Untitled Project'}
                                  </button>
                                  <div className="mt-0.5 text-[11px] text-[#667085]">
                                    {p.lgu}
                                    {p.barangay ? ` • ${p.barangay}` : ''}
                                    {p.lackingDocs && (
                                      <span className="ml-1.5 inline-block rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                                        Lacking Docs
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {viewMode === 'smart' && (
                                  <>
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      <span
                                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getStatusPillClass(
                                          p.status
                                        )}`}
                                      >
                                        {p.status}
                                      </span>
                                      <div className="mt-1 flex items-center gap-1.5">
                                        <div className="h-1.5 w-16 rounded-full bg-[#f2f4f7] overflow-hidden">
                                          <div
                                            style={{ width: `${p.physicalPct}%` }}
                                            className="h-full bg-[#566cf5]"
                                          />
                                        </div>
                                        <span className="text-[11px] font-semibold text-[#475467] tabular-nums">
                                          {p.physicalPct}%
                                        </span>
                                      </div>
                                    </td>
                                    <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                                      <div className="font-semibold text-[#111827]">
                                        {formatPhpCompact(p.allocation)}
                                      </div>
                                      <div className="text-[11px] text-emerald-700 font-medium">
                                        Disb: {formatPhpCompact(p.disbursement)}
                                      </div>
                                    </td>
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      <div className="flex items-center gap-1">
                                        {procSteps.map((d, idx) => (
                                          <span
                                            key={idx}
                                            className={`h-2 w-2 rounded-full ${
                                              d ? 'bg-[#566cf5]' : 'bg-[#eaecf0]'
                                            }`}
                                          />
                                        ))}
                                      </div>
                                      <div className="mt-0.5 text-[11px] text-[#667085] tabular-nums">
                                        {procCount}/6 dates
                                      </div>
                                    </td>
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => openVisitModal(p)}
                                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                                          p.siteVisited
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                            : 'border-[#d0d5dd] bg-white text-[#667085] hover:border-[#566cf5] hover:text-[#566cf5]'
                                        }`}
                                      >
                                        {p.siteVisited ? '✓ Visited' : '○ Check In'}
                                      </button>
                                      {p.lastVisitDate && (
                                        <div className="mt-0.5 text-[10px] text-[#98a2b3] tabular-nums">
                                          {p.lastVisitDate}
                                        </div>
                                      )}
                                    </td>
                                  </>
                                )}

                                {viewMode === 'procurement' && (
                                  <>
                                    <td className="px-3 py-3 max-w-[160px] truncate text-[#344054]">
                                      {p.contractor || '—'}
                                    </td>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.itbDate || '—'}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.bidsDate || '—'}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.noaDate || '—'}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.contractDate || '—'}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.ntpDate || '—'}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.startedDate || '—'}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.targetDate || '—'}</td>
                                  </>
                                )}

                                {viewMode === 'financials' && (
                                  <>
                                    <td className="px-3 py-3 text-right font-medium text-[#111827]">{formatPhp(p.allocation)}</td>
                                    <td className="px-3 py-3 text-right text-[#344054]">{formatPhp(p.contractAmount)}</td>
                                    <td className="px-3 py-3 text-right font-medium text-emerald-700">{formatPhp(p.disbursement)}</td>
                                    <td className="px-3 py-3 text-right text-[#667085]">{formatPhp(p.returnedBtr)}</td>
                                    <td className="px-3 py-3 text-right font-semibold text-[#111827]">{formatPhp(p.balance)}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getStatusPillClass(p.status)}`}>
                                        {p.status}
                                      </span>
                                    </td>
                                  </>
                                )}

                                {viewMode === 'full' && (
                                  <>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.projectType || '—'}</td>
                                    <td className="px-3 py-3 text-right font-medium text-[#111827]">{formatPhp(p.allocation)}</td>
                                    <td className="px-3 py-3 text-right text-[#344054]">{formatPhp(p.contractAmount)}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">{p.contractor || '—'}</td>
                                    <td className="px-3 py-3 whitespace-nowrap text-[11px]">
                                      NOA: {p.noaDate || '—'}<br />NTP: {p.ntpDate || '—'}
                                    </td>
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getStatusPillClass(p.status)}`}>
                                        {p.status} ({p.physicalPct}%)
                                      </span>
                                    </td>
                                    <td className="px-3 py-3 text-right font-medium text-emerald-700">{formatPhp(p.disbursement)}</td>
                                    <td className="px-3 py-3 text-right font-semibold text-[#111827]">{formatPhp(p.balance)}</td>
                                    <td className="px-3 py-3 whitespace-nowrap">
                                      {p.siteVisited ? `Yes (${p.lastVisitDate || 'Logged'})` : 'No'}
                                    </td>
                                    <td className="px-3 py-3 text-rose-700">{p.lackingDocs || '—'}</td>
                                    <td className="px-3 py-3 text-[#667085]">{p.remarks || '—'}</td>
                                  </>
                                )}

                                <td className="sticky right-0 bg-white px-3 py-3 whitespace-nowrap text-right shadow-[-4px_0_8px_rgba(16,24,40,0.04)]">
                                  <div className="inline-flex items-center gap-2 text-[11px] font-semibold">
                                    <button
                                      type="button"
                                      onClick={() => setInspectProject(p)}
                                      className="text-[#566cf5] hover:underline cursor-pointer"
                                    >
                                      Inspect
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditProjectModal(p)}
                                      className="text-[#344054] hover:underline cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(p)}
                                      className="text-rose-600 hover:underline cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              </tr>

                              {viewMode === 'smart' && isExpanded && (
                                <tr className="bg-[#f9fafb]">
                                  <td colSpan={8} className="px-6 py-4">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs tabular-nums">
                                      <div className="rounded-lg border border-[#eaecf0] bg-white p-3 space-y-1">
                                        <div className="text-[10px] font-bold uppercase text-[#98a2b3]">
                                          Procurement &amp; Schedule
                                        </div>
                                        <div>
                                          Contractor:{' '}
                                          <strong className="font-semibold text-[#111827]">
                                            {p.contractor || '—'}
                                          </strong>
                                        </div>
                                        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                                          <div>
                                            ITB:{' '}
                                            <strong className="font-semibold text-[#111827]">
                                              {p.itbDate || '—'}
                                            </strong>
                                          </div>
                                          <div>
                                            Bids:{' '}
                                            <strong className="font-semibold text-[#111827]">
                                              {p.bidsDate || '—'}
                                            </strong>
                                          </div>
                                          <div>
                                            NOA:{' '}
                                            <strong className="font-semibold text-[#111827]">
                                              {p.noaDate || '—'}
                                            </strong>
                                          </div>
                                          <div>
                                            NTP:{' '}
                                            <strong className="font-semibold text-[#111827]">
                                              {p.ntpDate || '—'}
                                            </strong>
                                          </div>
                                          <div>
                                            Started:{' '}
                                            <strong className="font-semibold text-[#111827]">
                                              {p.startedDate || '—'}
                                            </strong>
                                          </div>
                                          <div>
                                            Target:{' '}
                                            <strong className="font-semibold text-[#111827]">
                                              {p.targetDate || '—'}
                                            </strong>
                                          </div>
                                        </div>
                                      </div>
                                      <div className="rounded-lg border border-[#eaecf0] bg-white p-3 space-y-1">
                                        <div className="text-[10px] font-bold uppercase text-[#98a2b3]">
                                          Financial Breakdown
                                        </div>
                                        <div>Allocation: <strong className="font-semibold text-[#111827]">{formatPhp(p.allocation)}</strong></div>
                                        <div>Contract: <strong className="font-semibold text-[#111827]">{formatPhp(p.contractAmount)}</strong></div>
                                        <div>Disbursed: <strong className="font-semibold text-emerald-700">{formatPhp(p.disbursement)}</strong></div>
                                        <div>Returned BTr: {formatPhp(p.returnedBtr)} • Balance: <strong className="font-semibold text-[#111827]">{formatPhp(p.balance)}</strong></div>
                                      </div>
                                      <div className="rounded-lg border border-[#eaecf0] bg-white p-3 space-y-1">
                                        <div className="text-[10px] font-bold uppercase text-[#98a2b3]">
                                          Monitoring &amp; Compliance
                                        </div>
                                        <div>Site Visit: <strong>{p.siteVisited ? `Visited (${p.lastVisitDate})` : 'Not Yet Visited'}</strong></div>
                                        <div>Inspector: {p.inspectingEngineer || '—'}</div>
                                        <div className="text-rose-700">Lacking Docs: <strong>{p.lackingDocs || 'None'}</strong></div>
                                        <div>Remarks: {p.remarks || '—'}</div>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {filteredProjects.length > 0 && (
                  <div className="border-t border-[#eaecf0] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#667085] tabular-nums">
                    <div className="flex items-center gap-2">
                      <span>Rows:</span>
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        className="rounded-md border border-[#d0d5dd] px-2 py-1 text-xs font-semibold text-[#111827]"
                      >
                        {[10, 12, 25, 50].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                      <span>
                        ({startIdx + 1}–{Math.min(startIdx + pageSize, filteredProjects.length)} of{' '}
                        {filteredProjects.length})
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="rounded-md border border-[#eaecf0] px-2.5 py-1 font-semibold hover:bg-[#f9fafb] disabled:opacity-40 cursor-pointer"
                      >
                        &larr;
                      </button>
                      <span className="rounded-md border border-[#566cf5] bg-[#eff2fe] px-2.5 py-1 font-bold text-[#566cf5]">
                        {safePage}
                      </span>
                      <span>/ {totalPages}</span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="rounded-md border border-[#eaecf0] px-2.5 py-1 font-semibold hover:bg-[#f9fafb] disabled:opacity-40 cursor-pointer"
                      >
                        &rarr;
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={totalPages}
                        value={pageJump}
                        onChange={(e) => setPageJump(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const n = Number(pageJump);
                            if (n >= 1 && n <= totalPages) setCurrentPage(n);
                            setPageJump('');
                          }
                        }}
                        placeholder="Page"
                        className="ml-2 w-14 rounded-md border border-[#d0d5dd] px-2 py-1 text-xs text-center tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== 4. AOR ASSIGNMENTS ==================== */}
          {activeNav === 'aor' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-[#111827]">AOR Assignments</h1>
                  <p className="text-xs text-[#667085]">
                    Assigned PDMU Engineers/Focals per Municipality/City — synced with <strong className="font-semibold text-[#344054]">AOR ASSIGNMENTS</strong> tab.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const base: AorAssignment[] =
                      assignments.length > 0
                        ? assignments
                        : allLgus.map((lgu, i) => ({
                            rowNumber: i + 2,
                            lgu,
                            engineer: '',
                            designation: '',
                            contact: '',
                            email: '',
                          }));
                    setAorDraft(base);
                    setIsAorModalOpen(true);
                  }}
                  className="rounded-full bg-[#566cf5] hover:bg-[#4357e0] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Manage AOR Assignments
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {engineerCards.map((eng) => {
                  const pctDone = eng.total > 0 ? Math.round((eng.completed / eng.total) * 100) : 0;
                  return (
                    <div
                      key={eng.engineer}
                      className="rounded-xl border border-[#eaecf0] bg-white p-5 flex flex-col justify-between space-y-4 tabular-nums"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-[#111827]">{eng.engineer}</h3>
                            <p className="text-[11px] text-[#667085]">{eng.designation}</p>
                            {eng.contact && (
                              <p className="text-[11px] text-[#98a2b3]">{eng.contact}</p>
                            )}
                          </div>
                          <span className="rounded-full bg-[#eff2fe] px-2.5 py-0.5 text-xs font-bold text-[#566cf5]">
                            {eng.total} proj
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {eng.lgus.map((l) => (
                            <button
                              key={l}
                              type="button"
                              onClick={() => drillDownToProjects({ lgu: l })}
                              className="rounded-md border border-[#eaecf0] bg-[#f9fafb] hover:border-[#566cf5] hover:text-[#566cf5] px-2 py-0.5 text-[11px] font-medium text-[#344054] cursor-pointer"
                            >
                              {l}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 pt-3 border-t border-[#f2f4f7]">
                        <div className="flex justify-between text-[11px] text-[#667085]">
                          <span>Completed: <strong className="text-emerald-700">{eng.completed}</strong> • On-going: <strong>{eng.ongoing}</strong></span>
                          <span className="font-bold text-[#111827]">{pctDone}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#f2f4f7] overflow-hidden">
                          <div style={{ width: `${pctDone}%` }} className="h-full bg-emerald-500" />
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="text-[#566cf5] font-semibold">
                            Visited: {eng.visited}/{eng.total}
                          </span>
                          <span className={eng.lacking > 0 ? 'text-rose-600 font-bold' : 'text-emerald-700'}>
                            {eng.lacking > 0 ? `${eng.lacking} Lacking Docs` : '0 Lacking Docs'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== 5. SITE VISITS ==================== */}
          {activeNav === 'visits' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-[#111827]">Engineer Site Visits</h1>
                <p className="text-xs text-[#667085] tabular-nums">
                  Track which projects have been physically inspected by PDMU Engineers ({kpis.visited} visited of {kpis.total} projects).
                </p>
              </div>

              <div className="rounded-xl border border-[#eaecf0] bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-[#eaecf0] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#111827]">
                    Project Inspection Checklist
                  </span>
                  <span className="text-[11px] text-[#667085]">
                    Click &ldquo;Check In&rdquo; to log a visit (saves to both ALL PROJECTS &amp; SITE VISIT LOG)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#eaecf0] bg-[#f9fafb] text-[10px] font-bold uppercase text-[#667085]">
                      <tr>
                        <th className="px-4 py-2.5">Visit Status</th>
                        <th className="px-3 py-2.5">Project</th>
                        <th className="px-3 py-2.5">LGU / Barangay</th>
                        <th className="px-3 py-2.5">Last Visit Date</th>
                        <th className="px-3 py-2.5">Inspecting Engineer</th>
                        <th className="px-3 py-2.5">Findings</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f2f4f7]">
                      {projects.map((p) => (
                        <tr key={p.rowNumber} className="hover:bg-[#f9fafb]">
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                                p.siteVisited
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {p.siteVisited ? '✓ Visited' : 'Not Visited'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-[#111827] max-w-[260px]">
                            <div className="truncate">{p.title}</div>
                            <div className="text-[10px] font-medium text-[#667085]">
                              {p.code} • {p.program} {p.year}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-[#475467]">
                            {p.lgu} {p.barangay ? `• ${p.barangay}` : ''}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{p.lastVisitDate || '—'}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{p.inspectingEngineer || '—'}</td>
                          <td className="px-3 py-2.5 max-w-[220px] truncate text-[#667085]">
                            {p.siteVisitFindings || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openVisitModal(p)}
                              className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#566cf5] hover:bg-[#eff2fe] cursor-pointer"
                            >
                              {p.siteVisited ? 'Update Visit' : 'Check In'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {siteVisits.length > 0 && (
                <div className="rounded-xl border border-[#eaecf0] bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#eaecf0] text-xs font-bold text-[#111827] tabular-nums">
                    Recent Site Visit Log History ({siteVisits.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-xs tabular-nums">
                      <thead className="border-b border-[#eaecf0] bg-[#f9fafb] text-[10px] font-bold uppercase text-[#667085]">
                        <tr>
                          <th className="px-4 py-2.5">Date</th>
                          <th className="px-3 py-2.5">Project</th>
                          <th className="px-3 py-2.5">Engineer</th>
                          <th className="px-3 py-2.5">Phys %</th>
                          <th className="px-3 py-2.5">Findings</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f2f4f7]">
                        {[...siteVisits].reverse().map((v) => (
                          <tr key={v.rowNumber}>
                            <td className="px-4 py-2.5 whitespace-nowrap">{v.visitDate}</td>
                            <td className="px-3 py-2.5 font-medium text-[#111827]">
                              {v.projectTitle} <span className="text-[#667085]">({v.lgu})</span>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{v.engineer}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{v.physicalPct || '—'}</td>
                            <td className="px-3 py-2.5 text-[#667085]">{v.findings || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== 6. LACKING DOCS ==================== */}
          {activeNav === 'lacking' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-[#111827] tabular-nums">
                  Lacking Documents Queue ({lackingProjects.length})
                </h1>
                <p className="text-xs text-[#667085]">
                  Follow up LGU documentary requirements and generate auto-filled reminder letters.
                </p>
              </div>

              <div className="rounded-xl border border-[#eaecf0] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#eaecf0] bg-[#f9fafb] text-[10px] font-bold uppercase text-[#667085]">
                      <tr>
                        <th className="px-4 py-3">LGU / Assigned Engineer</th>
                        <th className="px-3 py-3">Project</th>
                        <th className="px-3 py-3">Lacking Documents</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f2f4f7]">
                      {lackingProjects.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-12 text-center text-emerald-700 font-semibold">
                            All logged projects have zero pending lacking documents!
                          </td>
                        </tr>
                      ) : (
                        lackingProjects.map((p) => {
                          const aor = aorByLgu.get(p.lgu.toLowerCase());
                          return (
                            <tr key={p.rowNumber} className="hover:bg-[#f9fafb]">
                              <td className="px-4 py-3 whitespace-nowrap">
                                <div className="font-bold text-[#111827]">{p.lgu}</div>
                                <div className="text-[11px] text-[#667085]">
                                  {aor?.engineer || 'Unassigned Engineer'}
                                </div>
                              </td>
                              <td className="px-3 py-3 max-w-[260px]">
                                <div className="font-semibold text-[#111827] line-clamp-2">{p.title}</div>
                                <div className="text-[10px] text-[#667085]">
                                  {p.program} {p.year} • {p.code}
                                </div>
                              </td>
                              <td className="px-3 py-3 font-semibold text-rose-700 max-w-[260px]">
                                {p.lackingDocs}
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getStatusPillClass(p.status)}`}>
                                  {p.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                                <button
                                  type="button"
                                  onClick={() => setLetterProject(p)}
                                  className="rounded-lg bg-[#eff2fe] px-2.5 py-1 text-[11px] font-bold text-[#566cf5] hover:bg-[#566cf5] hover:text-white transition cursor-pointer"
                                >
                                  Follow-Up Letter
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditProjectModal(p)}
                                  className="text-[11px] font-semibold text-[#344054] hover:underline cursor-pointer"
                                >
                                  Update
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ==================== INSPECT SLIDE-OVER DRAWER ==================== */}
      {inspectProject && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close drawer"
            onClick={() => setInspectProject(null)}
            className="flex-1 bg-slate-900/35 backdrop-blur-[1px] cursor-pointer"
          />
          <aside className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col">
            <div className="border-b border-[#eaecf0] px-5 py-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#566cf5] tabular-nums">
                  {inspectProject.program} • FY {inspectProject.year} • {inspectProject.code || `Row #${inspectProject.rowNumber}`}
                </div>
                <h3 className="mt-1 text-base font-bold text-[#111827] leading-snug">
                  {inspectProject.title}
                </h3>
                <p className="text-xs text-[#667085]">
                  {inspectProject.lgu}
                  {inspectProject.barangay ? ` • ${inspectProject.barangay}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectProject(null)}
                className="rounded-lg border border-[#eaecf0] px-2.5 py-1 text-xs font-bold text-[#667085] hover:bg-[#f9fafb] cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs tabular-nums">
              <div className="rounded-xl border border-[#eaecf0] bg-[#f9fafb] p-4 grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'Logged', done: true },
                  { label: 'Awarded', done: Boolean(inspectProject.noaDate || inspectProject.ntpDate) },
                  { label: 'Visited', done: inspectProject.siteVisited },
                  { label: 'Completed', done: inspectProject.status === 'COMPLETED' },
                ].map((s) => (
                  <div key={s.label} className="flex flex-col items-center">
                    <div
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                        s.done
                          ? 'bg-[#566cf5] text-white'
                          : 'border border-[#d0d5dd] bg-white text-[#98a2b3]'
                      }`}
                    >
                      {s.done ? '✓' : '•'}
                    </div>
                    <span className="mt-1 text-[11px] font-semibold text-[#344054]">{s.label}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#eaecf0] divide-y divide-[#f2f4f7]">
                {[
                  ['Status / Physical %', `${inspectProject.status} (${inspectProject.physicalPct}%)`],
                  ['Allocation', formatPhp(inspectProject.allocation)],
                  ['Contract Amount', formatPhp(inspectProject.contractAmount)],
                  ['Disbursement', formatPhp(inspectProject.disbursement)],
                  ['Returned to BTr', formatPhp(inspectProject.returnedBtr)],
                  ['Balance', formatPhp(inspectProject.balance)],
                  ['Contractor', inspectProject.contractor || '—'],
                  ['ITB / Opening of Bids', `${inspectProject.itbDate || '—'} / ${inspectProject.bidsDate || '—'}`],
                  ['NOA / Contract Date', `${inspectProject.noaDate || '—'} / ${inspectProject.contractDate || '—'}`],
                  ['NTP / Started', `${inspectProject.ntpDate || '—'} / ${inspectProject.startedDate || '—'}`],
                  ['Target / Completion', `${inspectProject.targetDate || '—'} / ${inspectProject.completionDate || '—'}`],
                  ['Site Visited', inspectProject.siteVisited ? `Yes (${inspectProject.lastVisitDate || 'Logged'} by ${inspectProject.inspectingEngineer || 'Engineer'})` : 'Not Yet Visited'],
                  ['Site Visit Findings', inspectProject.siteVisitFindings || '—'],
                  ['Lacking Documents', inspectProject.lackingDocs || 'None'],
                  ['AIIF / SubayBAYAN', `${inspectProject.aiifStatus || '—'} / ${inspectProject.subaybayanStatus || '—'}`],
                  ['Remarks', inspectProject.remarks || '—'],
                ].map(([label, val]) => (
                  <div key={label} className="grid grid-cols-3 gap-2 px-3.5 py-2">
                    <span className="text-[#667085] font-medium">{label}</span>
                    <span className="col-span-2 font-semibold text-[#111827] whitespace-pre-line">
                      {val}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-[#eaecf0] px-5 py-3.5 bg-[#f9fafb] flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={() => openVisitModal(inspectProject)}
                className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 cursor-pointer"
              >
                Log Site Visit
              </button>
              <div className="flex gap-2">
                {inspectProject.lackingDocs && (
                  <button
                    type="button"
                    onClick={() => setLetterProject(inspectProject)}
                    className="rounded-lg border border-[#d0d5dd] bg-white px-3 py-2 text-xs font-bold text-[#344054] cursor-pointer"
                  >
                    Reminder Letter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditProjectModal(inspectProject)}
                  className="rounded-lg bg-[#566cf5] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Edit Project
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== ADD / EDIT PROJECT MODAL ==================== */}
      {isProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="border-b border-[#eaecf0] px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#111827] tabular-nums">
                  {editingRowNumber ? `Edit Project (Row #${editingRowNumber})` : 'Log New LGSF Project'}
                </h3>
                <p className="text-xs text-[#667085]">
                  Saves directly to <strong>{getProvinceName(selectedProvince)}</strong> → ALL PROJECTS tab.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsProjectModalOpen(false)}
                className="text-lg font-bold text-[#98a2b3] hover:text-[#111827] cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveProject} className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs tabular-nums">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Program *</label>
                    <select
                      value={customProgMode ? '__NEW__' : formState.program}
                      onChange={(e) => {
                        if (e.target.value === '__NEW__') {
                          setCustomProgMode(true);
                        } else {
                          setCustomProgMode(false);
                          setFormState((s) => ({ ...s, program: e.target.value }));
                        }
                      }}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    >
                      {allPrograms.map((pr) => (
                        <option key={pr} value={pr}>
                          {pr}
                        </option>
                      ))}
                      <option value="__NEW__">+ Add New Program...</option>
                    </select>
                    {customProgMode && (
                      <input
                        type="text"
                        value={customProgName}
                        onChange={(e) => setCustomProgName(e.target.value)}
                        placeholder="Type new program (e.g. RLIP, SGLGIF)"
                        required
                        className="mt-1.5 w-full rounded-lg border border-[#566cf5] bg-[#eff2fe]/40 px-3 py-1.5"
                      />
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Fiscal Year *</label>
                    <input
                      type="text"
                      value={formState.year}
                      onChange={(e) => setFormState((s) => ({ ...s, year: e.target.value }))}
                      placeholder="e.g. 2026 or 2027"
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Project Code</label>
                    <input
                      type="text"
                      value={formState.code}
                      onChange={(e) => setFormState((s) => ({ ...s, code: e.target.value }))}
                      placeholder="e.g. SBDP-26-16-001"
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">City / Municipality *</label>
                    <input
                      type="text"
                      list="pdmu-lgu-list"
                      required
                      value={formState.lgu}
                      onChange={(e) => setFormState((s) => ({ ...s, lgu: e.target.value }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    />
                    <datalist id="pdmu-lgu-list">
                      {allLgus.map((l) => (
                        <option key={l} value={l} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Barangay</label>
                    <input
                      type="text"
                      value={formState.barangay}
                      onChange={(e) => setFormState((s) => ({ ...s, barangay: e.target.value }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Project Type</label>
                    <input
                      type="text"
                      value={formState.projectType}
                      onChange={(e) => setFormState((s) => ({ ...s, projectType: e.target.value }))}
                      placeholder="FMR, Water System, School..."
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="mb-1 block font-semibold text-[#344054]">Project Title *</label>
                    <input
                      type="text"
                      required
                      value={formState.title}
                      onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#f2f4f7]">
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Allocation (PHP)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formState.allocation}
                      onChange={(e) => setFormState((s) => ({ ...s, allocation: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Contract Amount</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formState.contractAmount}
                      onChange={(e) => setFormState((s) => ({ ...s, contractAmount: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Disbursement</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formState.disbursement}
                      onChange={(e) => setFormState((s) => ({ ...s, disbursement: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Returned to BTr</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formState.returnedBtr}
                      onChange={(e) => setFormState((s) => ({ ...s, returnedBtr: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Status</label>
                    <select
                      value={formState.status}
                      onChange={(e) => setFormState((s) => ({ ...s, status: e.target.value }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Physical %</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={formState.physicalPct}
                      onChange={(e) => setFormState((s) => ({ ...s, physicalPct: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block font-semibold text-[#344054]">Contractor</label>
                    <input
                      type="text"
                      value={formState.contractor}
                      onChange={(e) => setFormState((s) => ({ ...s, contractor: e.target.value }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#f2f4f7]">
                  {(
                    [
                      ['itbDate', 'ITB PhilGEPS'],
                      ['bidsDate', 'Opening of Bids'],
                      ['noaDate', 'NOA'],
                      ['contractDate', 'Contract Agreement'],
                      ['ntpDate', 'NTP Receipt'],
                      ['startedDate', 'Actual Started'],
                      ['targetDate', 'Target Completion'],
                      ['completionDate', 'Actual Completion'],
                    ] as [keyof typeof formState, string][]
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="mb-1 block font-semibold text-[#344054]">{label}</label>
                      <input
                        type="date"
                        value={String(formState[key] || '')}
                        onChange={(e) => setFormState((s) => ({ ...s, [key]: e.target.value }))}
                        className="w-full rounded-lg border border-[#d0d5dd] px-2.5 py-1.5 tabular-nums"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#f2f4f7]">
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Lacking Documents</label>
                    <textarea
                      rows={2}
                      value={formState.lackingDocs}
                      onChange={(e) => setFormState((s) => ({ ...s, lackingDocs: e.target.value }))}
                      placeholder="Leave blank if complied..."
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#344054]">Remarks</label>
                    <textarea
                      rows={2}
                      value={formState.remarks}
                      onChange={(e) => setFormState((s) => ({ ...s, remarks: e.target.value }))}
                      className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-[#eaecf0] bg-[#f9fafb] px-5 py-3.5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsProjectModalOpen(false)}
                  className="rounded-lg border border-[#d0d5dd] bg-white px-4 py-2 text-xs font-semibold text-[#344054] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-full bg-[#566cf5] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Saving to Sheet...' : 'Save to Google Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== SITE VISIT CHECK-IN MODAL ==================== */}
      {visitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#111827]">Engineer Site Visit Check-In</h3>
            <p className="mt-1 text-xs text-[#667085] line-clamp-2">
              {visitTarget.title} ({visitTarget.lgu})
            </p>
            <form onSubmit={handleSaveSiteVisit} className="mt-4 space-y-3 text-xs tabular-nums">
              <label className="flex items-center gap-2 font-semibold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={visitForm.visited}
                  onChange={(e) => setVisitForm((f) => ({ ...f, visited: e.target.checked }))}
                  className="accent-[#566cf5]"
                />
                <span>Mark project as Site Visited by Engineer</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#344054]">Visit Date</label>
                  <input
                    type="date"
                    value={visitForm.visitDate}
                    onChange={(e) => setVisitForm((f) => ({ ...f, visitDate: e.target.value }))}
                    className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#344054]">Observed Phys %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={visitForm.physicalPct}
                    onChange={(e) => setVisitForm((f) => ({ ...f, physicalPct: e.target.value }))}
                    className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#344054]">Inspecting Engineer</label>
                <input
                  type="text"
                  required={visitForm.visited}
                  value={visitForm.engineer}
                  onChange={(e) => setVisitForm((f) => ({ ...f, engineer: e.target.value }))}
                  placeholder="e.g. Engr. Juan Dela Cruz"
                  className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#344054]">Findings / Recommendations</label>
                <textarea
                  rows={3}
                  value={visitForm.findings}
                  onChange={(e) => setVisitForm((f) => ({ ...f, findings: e.target.value }))}
                  placeholder="Site progress, quality notes, bottlenecks..."
                  className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVisitTarget(null)}
                  className="rounded-lg border border-[#d0d5dd] px-4 py-2 font-semibold text-[#344054] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-full bg-[#566cf5] px-5 py-2 font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Visit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MANAGE AOR ASSIGNMENTS MODAL ==================== */}
      {isAorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="border-b border-[#eaecf0] px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#111827]">
                  Manage AOR Assignments — {getProvinceName(selectedProvince)}
                </h3>
                <p className="text-xs text-[#667085]">
                  Assign Engineers/Focals per LGU. Syncs directly to <strong className="font-semibold text-[#344054]">AOR ASSIGNMENTS</strong> tab.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAorModalOpen(false)}
                className="text-lg font-bold text-[#98a2b3] cursor-pointer"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleSaveAor} className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5">
                <table className="min-w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#eaecf0] text-[10px] font-bold uppercase text-[#667085]">
                    <tr>
                      <th className="py-2 pr-2">City / Municipality</th>
                      <th className="py-2 px-2">Assigned Engineer / Focal</th>
                      <th className="py-2 px-2">Designation</th>
                      <th className="py-2 px-2">Contact No.</th>
                      <th className="py-2 pl-2">Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2f4f7]">
                    {aorDraft.map((row, idx) => (
                      <tr key={row.lgu}>
                        <td className="py-2 pr-2 font-bold text-[#111827] whitespace-nowrap">{row.lgu}</td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.engineer}
                            onChange={(e) => {
                              const next = [...aorDraft];
                              next[idx] = { ...next[idx], engineer: e.target.value };
                              setAorDraft(next);
                            }}
                            placeholder="Engr. Name"
                            className="w-full rounded-md border border-[#d0d5dd] px-2 py-1"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.designation}
                            onChange={(e) => {
                              const next = [...aorDraft];
                              next[idx] = { ...next[idx], designation: e.target.value };
                              setAorDraft(next);
                            }}
                            placeholder="Engr. II / PEO II"
                            className="w-full rounded-md border border-[#d0d5dd] px-2 py-1"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.contact}
                            onChange={(e) => {
                              const next = [...aorDraft];
                              next[idx] = { ...next[idx], contact: e.target.value };
                              setAorDraft(next);
                            }}
                            placeholder="09XX-XXX-XXXX"
                            className="w-full rounded-md border border-[#d0d5dd] px-2 py-1 tabular-nums"
                          />
                        </td>
                        <td className="py-1.5 pl-2">
                          <input
                            type="email"
                            value={row.email}
                            onChange={(e) => {
                              const next = [...aorDraft];
                              next[idx] = { ...next[idx], email: e.target.value };
                              setAorDraft(next);
                            }}
                            placeholder="email@dilg.gov.ph"
                            className="w-full rounded-md border border-[#d0d5dd] px-2 py-1"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-[#eaecf0] bg-[#f9fafb] px-5 py-3.5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAorModalOpen(false)}
                  className="rounded-lg border border-[#d0d5dd] bg-white px-4 py-2 text-xs font-semibold text-[#344054] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-full bg-[#566cf5] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Saving AOR...' : 'Save Assignments to Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== DELETE CONFIRMATION MODAL ==================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl tabular-nums">
            <h3 className="text-base font-bold text-[#111827]">Delete Project Record?</h3>
            <p className="mt-1 text-xs text-[#667085]">
              This permanently removes <strong>Row #{deleteTarget.rowNumber}</strong> from the{' '}
              <strong>{getProvinceName(selectedProvince)}</strong> Google Sheet.
            </p>
            <div className="mt-3 rounded-lg border border-[#eaecf0] bg-[#f9fafb] p-3 text-xs">
              <div className="font-bold text-[#566cf5]">{deleteTarget.code}</div>
              <div className="font-semibold text-[#111827] mt-0.5">{deleteTarget.title}</div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#d0d5dd] px-4 py-2 text-xs font-semibold text-[#344054] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmDelete}
                className="rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== LGU REMINDER LETTER MODAL ==================== */}
      {letterProject && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111827]">
                Auto-Filled LGU Follow-Up Letter ({letterProject.lgu})
              </h3>
              <button
                type="button"
                onClick={() => setLetterProject(null)}
                className="text-lg font-bold text-[#98a2b3] cursor-pointer"
              >
                &times;
              </button>
            </div>
            <textarea
              readOnly
              rows={16}
              value={buildLetterText(letterProject)}
              className="w-full rounded-xl border border-[#eaecf0] bg-[#f9fafb] p-4 font-sans text-xs leading-relaxed text-[#111827] tabular-nums"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(buildLetterText(letterProject));
                  showToast('success', 'Follow-up letter copied to clipboard.');
                }}
                className="rounded-full bg-[#566cf5] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Copy Letter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[70]">
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-bold shadow-lg ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}
