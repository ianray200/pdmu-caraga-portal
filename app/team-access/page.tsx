'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

interface FocalAccount {
  username: string;
  label: string;
  province: string; // 'ALL' for Regional
  code: string;
}

interface PulseProjectRow {
  [key: string]: string;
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

interface EnrichedProject {
  code: string;
  title: string;
  program: string;
  year: string;
  province: string;
  municipality: string;
  barangay: string;
  status: string;
  subsidy: number;
  fa2: number;
  physical: number;
  lackingDocs: LackingDocEntry[];
}

type BriefMode = 'filtered' | 'single';

const FOCAL_ACCOUNTS: FocalAccount[] = [
  {
    username: 'pdmu.regional',
    label: 'PDMU Regional Focal (All Provinces)',
    province: 'ALL',
    code: 'PDMU-REG-2026',
  },
  {
    username: 'pdmu.adn',
    label: 'Agusan del Norte Focal',
    province: 'Agusan del Norte',
    code: 'PDMU-ADN-2026',
  },
  {
    username: 'pdmu.ads',
    label: 'Agusan del Sur Focal',
    province: 'Agusan del Sur',
    code: 'PDMU-ADS-2026',
  },
  {
    username: 'pdmu.sdn',
    label: 'Surigao del Norte Focal',
    province: 'Surigao del Norte',
    code: 'PDMU-SDN-2026',
  },
  {
    username: 'pdmu.sds',
    label: 'Surigao del Sur Focal',
    province: 'Surigao del Sur',
    code: 'PDMU-SDS-2026',
  },
  {
    username: 'pdmu.pdi',
    label: 'Dinagat Islands Focal',
    province: 'Dinagat Islands',
    code: 'PDMU-PDI-2026',
  },
];

const DILG_LOGO_CANDIDATES = [
  '/logo/dilg-logo.png',
  '/logo/dilg-logo.webp',
  '/logo/pdmu-logo.png',
  '/dilg-logo.png',
  '/dilg-caraga-logo.png',
  '/dilg.png',
];

function parseCsvRows(csvText: string): string[][] {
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

  return rows.filter((r) => r.some((cell) => cell !== ''));
}

function csvToObjects(csvText: string): PulseProjectRow[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const objects: PulseProjectRow[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const obj: PulseProjectRow = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (row[idx] ?? '').trim();
    });
    if (Object.values(obj).some((v) => v !== '')) {
      objects.push(obj);
    }
  }
  return objects;
}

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

function parseAmount(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]+/g, '');
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function parsePercent(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]+/g, '');
  const num = parseFloat(cleaned);
  if (Number.isNaN(num)) return 0;
  return num > 1 ? num : num * 100;
}

function normalizeProvince(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^province of\s+/i, '')
    .trim();
}

function formatCurrency(val: number): string {
  return (
    '₱' +
    val.toLocaleString('en-PH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export default function TeamAccessPage() {
  const [usernameInput, setUsernameInput] = useState<string>('');
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [activeAccount, setActiveAccount] = useState<FocalAccount | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [pulseProjects, setPulseProjects] = useState<PulseProjectRow[]>([]);
  const [lackingByCode, setLackingByCode] = useState<Record<string, LackingDocRecord>>({});
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [lackingError, setLackingError] = useState<string | null>(null);

  const [selectedProvince, setSelectedProvince] = useState<string>('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>('All');
  const [selectedProgram, setSelectedProgram] = useState<string>('All');
  const [selectedYear, setSelectedYear] = useState<string>('All');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyLacking, setOnlyLacking] = useState<boolean>(false);

  const [selectedProjectCode, setSelectedProjectCode] = useState<string | null>(null);
  const [projectPage, setProjectPage] = useState<number>(1);
  const pageSize = 10;

  const [showExecutiveBrief, setShowExecutiveBrief] = useState<boolean>(false);
  const [briefMode, setBriefMode] = useState<BriefMode>('filtered');
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [generatedDateStr, setGeneratedDateStr] = useState<string>('');
  const [logoCandidateIdx, setLogoCandidateIdx] = useState<number>(0);

  const briefSectionRef = useRef<HTMLElement | null>(null);
  const currentLogoSrc = DILG_LOGO_CANDIDATES[logoCandidateIdx] || null;

  useEffect(() => {
    setGeneratedDateStr(
      new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    );
  }, []);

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
        const rawText = await pulseRes.text();
        const trimmed = rawText.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          const parsedJson = JSON.parse(trimmed);
          if (Array.isArray(parsedJson)) {
            setPulseProjects(parsedJson);
          } else if (Array.isArray(parsedJson?.rows)) {
            setPulseProjects(parsedJson.rows);
          } else if (Array.isArray(parsedJson?.projects)) {
            setPulseProjects(parsedJson.projects);
          } else if (Array.isArray(parsedJson?.data)) {
            setPulseProjects(parsedJson.data);
          } else {
            setPulseProjects([]);
          }
        } else {
          setPulseProjects(csvToObjects(rawText));
        }
      } else {
        setDataError(`Unable to load PULSE data (status ${pulseRes.status}).`);
      }

      if (lackingRes.ok) {
        const lackingJson = await lackingRes.json().catch(() => null);
        if (lackingJson?.ok && lackingJson?.byProjectCode) {
          setLackingByCode(lackingJson.byProjectCode);
        } else {
          setLackingError(
            lackingJson?.error || 'Unable to load PULSE Lacking Docs sheet.'
          );
        }
      } else {
        const errJson = await lackingRes.json().catch(() => null);
        setLackingError(
          errJson?.error ||
            `Unable to load PULSE Lacking Docs sheet (${lackingRes.status}).`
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
    const u = usernameInput.trim().toLowerCase();
    const p = passcodeInput.trim();

    const matched = FOCAL_ACCOUNTS.find(
      (acc) =>
        acc.username.toLowerCase() === u &&
        acc.code.toLowerCase() === p.toLowerCase()
    );

    if (!matched) {
      setAuthError('Invalid username or access code.');
      return;
    }

    setAuthError(null);
    setActiveAccount(matched);
    setUsernameInput('');
    setPasscodeInput('');
    setSelectedProvince(matched.province === 'ALL' ? 'All' : matched.province);
    setSelectedMunicipality('All');
    setSelectedProgram('All');
    setSelectedYear('All');
    setSelectedProjectId('All');
    setSelectedStatus('All');
    setSearchQuery('');
    setOnlyLacking(false);
    setSelectedProjectCode(null);
    setShowExecutiveBrief(false);
    setBriefMode('filtered');
  }

  function handleResetProvinceScope() {
    if (!activeAccount) return;
    setSelectedProvince(activeAccount.province === 'ALL' ? 'All' : activeAccount.province);
    setSelectedMunicipality('All');
    setSelectedProgram('All');
    setSelectedYear('All');
    setSelectedProjectId('All');
    setSelectedStatus('All');
    setSearchQuery('');
    setOnlyLacking(false);
    setSelectedProjectCode(null);
    setProjectPage(1);
  }

  function handleClearSubFilters() {
    setSelectedMunicipality('All');
    setSelectedProgram('All');
    setSelectedYear('All');
    setSelectedProjectId('All');
    setSelectedStatus('All');
    setSearchQuery('');
    setOnlyLacking(false);
    setSelectedProjectCode(null);
    setProjectPage(1);
  }

  function handleSwitchAccount() {
    setActiveAccount(null);
    setShowExecutiveBrief(false);
    setAuthError(null);
  }

  const scopedProjects: EnrichedProject[] = useMemo(() => {
    const accountProvinceNorm =
      activeAccount && activeAccount.province !== 'ALL'
        ? normalizeProvince(activeAccount.province)
        : null;

    return pulseProjects
      .map((row, idx) => {
        const code =
          getField(row, [
            'Project Code/ID',
            'Project Code',
            'Project ID',
            'project_code',
            'project_id',
            'id',
          ]) || `ROW-${idx + 1}`;
        const title =
          getField(row, ['Project Title', 'project_title', 'title']) ||
          'Untitled Project';
        const program =
          getField(row, [
            'Program',
            'Funding Program',
            'Sub-program',
            'program',
            'funding_program',
          ]) || 'Unspecified';
        const year =
          getField(row, [
            'Year',
            'Funding Year',
            'Implementation Year',
            'year',
            'funding_year',
          ]) || 'Unspecified';
        const province = getField(row, ['Province', 'province']);
        const municipality = getField(row, [
          'City/Municipality',
          'Municipality',
          'city_municipality',
          'municipality',
        ]);
        const barangay = getField(row, ['Barangay', 'barangay']);
        const status =
          getField(row, [
            'Status',
            'Project Status',
            'Implementation Status',
            'status',
            'project_status',
          ]) || 'Unspecified';
        const subsidy = parseAmount(
          getField(row, ['National Subsidy', 'Allocation', 'Subsidy', 'national_subsidy'])
        );
        const fa2 = parseAmount(
          getField(row, [
            'Financial Accomplishment 2',
            'Financial Accomplishment',
            'FA2',
            'financial_accomplishment_2',
          ])
        );
        const physical = parsePercent(
          getField(row, [
            'Actual Physical Accomplishment',
            'Physical Accomplishment',
            'actual_physical_accomplishment',
          ])
        );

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
          subsidy,
          fa2,
          physical,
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

  const provinceOptions = useMemo(() => {
    const set = new Set<string>();
    scopedProjects.forEach((p) => {
      if (p.province) set.add(p.province);
    });
    return Array.from(set).sort();
  }, [scopedProjects]);

  const municipalityOptions = useMemo(() => {
    const set = new Set<string>();
    scopedProjects.forEach((p) => {
      const provOk =
        selectedProvince === 'All' ||
        normalizeProvince(p.province) === normalizeProvince(selectedProvince);
      if (provOk && p.municipality) {
        set.add(p.municipality);
      }
    });
    return Array.from(set).sort();
  }, [scopedProjects, selectedProvince]);

  const areaScopedProjects = useMemo(() => {
    return scopedProjects.filter((p) => {
      if (
        selectedProvince !== 'All' &&
        normalizeProvince(p.province) !== normalizeProvince(selectedProvince)
      ) {
        return false;
      }
      if (
        selectedMunicipality !== 'All' &&
        p.municipality.toLowerCase() !== selectedMunicipality.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [scopedProjects, selectedProvince, selectedMunicipality]);

  const programOptions = useMemo(() => {
    const set = new Set<string>();
    areaScopedProjects.forEach((p) => {
      if (p.program) set.add(p.program);
    });
    return Array.from(set).sort();
  }, [areaScopedProjects]);

  const yearOptions = useMemo(() => {
    const set = new Set<string>();
    areaScopedProjects.forEach((p) => {
      if (p.year) set.add(p.year);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [areaScopedProjects]);

  const projectIdOptions = useMemo(() => {
    const set = new Set<string>();
    areaScopedProjects.forEach((p) => {
      if (
        selectedProgram !== 'All' &&
        p.program.toLowerCase() !== selectedProgram.toLowerCase()
      ) {
        return;
      }
      if (selectedYear !== 'All' && p.year !== selectedYear) {
        return;
      }
      if (p.code) set.add(p.code);
    });
    return Array.from(set).sort();
  }, [areaScopedProjects, selectedProgram, selectedYear]);

  const statusOptions = useMemo(() => {
    const set = new Set<string>();
    areaScopedProjects.forEach((p) => {
      if (p.status) set.add(p.status);
    });
    return Array.from(set).sort();
  }, [areaScopedProjects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isSearchingSpecific = q.length > 0 || selectedProjectId !== 'All';

    return areaScopedProjects.filter((proj) => {
      if (
        selectedProgram !== 'All' &&
        !isSearchingSpecific &&
        proj.program.toLowerCase() !== selectedProgram.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedYear !== 'All' &&
        !isSearchingSpecific &&
        proj.year !== selectedYear
      ) {
        return false;
      }
      if (
        selectedProjectId !== 'All' &&
        proj.code.toLowerCase() !== selectedProjectId.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedStatus !== 'All' &&
        !isSearchingSpecific &&
        proj.status.toLowerCase() !== selectedStatus.toLowerCase()
      ) {
        return false;
      }
      if (onlyLacking && proj.lackingDocs.length === 0) {
        return false;
      }
      if (!q) return true;
      return (
        proj.code.toLowerCase().includes(q) ||
        proj.title.toLowerCase().includes(q) ||
        proj.municipality.toLowerCase().includes(q) ||
        proj.province.toLowerCase().includes(q) ||
        proj.program.toLowerCase().includes(q) ||
        proj.year.toLowerCase().includes(q) ||
        proj.status.toLowerCase().includes(q)
      );
    });
  }, [
    areaScopedProjects,
    selectedProgram,
    selectedYear,
    selectedProjectId,
    selectedStatus,
    onlyLacking,
    searchQuery,
  ]);

  useEffect(() => {
    setProjectPage(1);
  }, [
    selectedProvince,
    selectedMunicipality,
    selectedProgram,
    selectedYear,
    selectedProjectId,
    selectedStatus,
    onlyLacking,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / pageSize));
  const safePage = Math.min(projectPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, filteredProjects.length);
  const paginatedProjects = useMemo(
    () => filteredProjects.slice(startIdx, endIdx),
    [filteredProjects, startIdx, endIdx]
  );

  const selectedProject = useMemo(() => {
    if (!filteredProjects.length) return null;
    if (selectedProjectId !== 'All') {
      const exactMatch = filteredProjects.find(
        (p) => p.code.toLowerCase() === selectedProjectId.toLowerCase()
      );
      if (exactMatch) return exactMatch;
    }
    return (
      filteredProjects.find((p) => p.code === selectedProjectCode) ||
      filteredProjects[0]
    );
  }, [filteredProjects, selectedProjectCode, selectedProjectId]);

  const municipalitySummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        municipality: string;
        province: string;
        totalProjects: number;
        lackingProjects: number;
        totalLackingItems: number;
        totalSubsidy: number;
        totalFa2: number;
      }
    >();

    scopedProjects.forEach((p) => {
      if (
        selectedProvince !== 'All' &&
        normalizeProvince(p.province) !== normalizeProvince(selectedProvince)
      ) {
        return;
      }
      const key = `${p.municipality || 'Unspecified'}||${p.province || ''}`;
      const existing = map.get(key) || {
        municipality: p.municipality || 'Unspecified',
        province: p.province || '',
        totalProjects: 0,
        lackingProjects: 0,
        totalLackingItems: 0,
        totalSubsidy: 0,
        totalFa2: 0,
      };
      existing.totalProjects += 1;
      if (p.lackingDocs.length > 0) {
        existing.lackingProjects += 1;
        existing.totalLackingItems += p.lackingDocs.length;
      }
      existing.totalSubsidy += p.subsidy;
      existing.totalFa2 += p.fa2;
      map.set(key, existing);
    });

    return Array.from(map.values()).sort((a, b) =>
      a.municipality.localeCompare(b.municipality)
    );
  }, [scopedProjects, selectedProvince]);

  const briefSourceProjects = useMemo(() => {
    if (briefMode === 'single' && selectedProject) {
      return [selectedProject];
    }
    return filteredProjects;
  }, [briefMode, selectedProject, filteredProjects]);

  const briefData = useMemo(() => {
    const totalProjects = briefSourceProjects.length;
    const totalSubsidy = briefSourceProjects.reduce((acc, p) => acc + p.subsidy, 0);
    const totalFa2 = briefSourceProjects.reduce((acc, p) => acc + p.fa2, 0);
    const financialUtilizationPct =
      totalSubsidy > 0 ? (totalFa2 / totalSubsidy) * 100 : 0;

    const physValid = briefSourceProjects.filter((p) => p.physical > 0);
    const avgPhysical =
      physValid.length > 0
        ? physValid.reduce((acc, p) => acc + p.physical, 0) / physValid.length
        : 0;

    const statusMap = new Map<string, { count: number; subsidy: number; fa2: number }>();
    let completedCount = 0;

    briefSourceProjects.forEach((p) => {
      const st = p.status || 'Unspecified';
      if (st.toLowerCase().includes('complet')) {
        completedCount += 1;
      }
      const existing = statusMap.get(st) || { count: 0, subsidy: 0, fa2: 0 };
      existing.count += 1;
      existing.subsidy += p.subsidy;
      existing.fa2 += p.fa2;
      statusMap.set(st, existing);
    });

    const completionRatePct =
      totalProjects > 0 ? (completedCount / totalProjects) * 100 : 0;

    const statusBreakdown = Array.from(statusMap.entries())
      .map(([status, info]) => ({
        status,
        count: info.count,
        sharePct: totalProjects > 0 ? (info.count / totalProjects) * 100 : 0,
        subsidy: info.subsidy,
        fa2: info.fa2,
      }))
      .sort((a, b) => b.count - a.count);

    const projectsWithLacking = briefSourceProjects.filter((p) => p.lackingDocs.length > 0);
    const totalLackingEntries = projectsWithLacking.reduce(
      (acc, p) => acc + p.lackingDocs.length,
      0
    );

    const docFrequencyMap = new Map<string, { count: number; remarks: Set<string> }>();
    projectsWithLacking.forEach((p) => {
      p.lackingDocs.forEach((d) => {
        const entry = docFrequencyMap.get(d.documentName) || {
          count: 0,
          remarks: new Set<string>(),
        };
        entry.count += 1;
        if (d.remark) entry.remarks.add(d.remark);
        docFrequencyMap.set(d.documentName, entry);
      });
    });

    const topLackingDocuments = Array.from(docFrequencyMap.entries())
      .map(([documentName, info]) => ({
        documentName,
        projectCount: info.count,
        remarks: Array.from(info.remarks).join('; '),
      }))
      .sort((a, b) => b.projectCount - a.projectCount);

    const baseScope =
      selectedMunicipality !== 'All'
        ? `${selectedMunicipality}${selectedProvince !== 'All' ? `, ${selectedProvince}` : ''}`
        : selectedProvince !== 'All'
        ? `Province of ${selectedProvince}`
        : activeAccount?.province === 'ALL'
        ? 'Caraga Region (All Provinces)'
        : activeAccount?.province || 'Assigned Area';

    const extraFilters: string[] = [];
    if (selectedProgram !== 'All') extraFilters.push(`Program: ${selectedProgram}`);
    if (selectedYear !== 'All') extraFilters.push(`Year: ${selectedYear}`);
    if (selectedProjectId !== 'All') extraFilters.push(`Project ID: ${selectedProjectId}`);
    if (selectedStatus !== 'All') extraFilters.push(`Status: ${selectedStatus}`);

    const filteredScopeLabel =
      extraFilters.length > 0 ? `${baseScope} (${extraFilters.join(' • ')})` : baseScope;

    const scopeLabel =
      briefMode === 'single' && selectedProject
        ? `Single Project: [${selectedProject.code}] ${selectedProject.title}`
        : filteredScopeLabel;

    return {
      filteredScopeLabel,
      scopeLabel,
      totalProjects,
      completedCount,
      completionRatePct,
      totalSubsidy,
      totalFa2,
      financialUtilizationPct,
      avgPhysical,
      statusBreakdown,
      projectsWithLacking,
      totalLackingEntries,
      topLackingDocuments,
    };
  }, [
    briefSourceProjects,
    briefMode,
    selectedProject,
    selectedProvince,
    selectedMunicipality,
    selectedProgram,
    selectedYear,
    selectedProjectId,
    selectedStatus,
    activeAccount,
  ]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedProvince !== 'All') count += 1;
    if (selectedMunicipality !== 'All') count += 1;
    if (selectedProgram !== 'All') count += 1;
    if (selectedYear !== 'All') count += 1;
    if (selectedProjectId !== 'All') count += 1;
    if (selectedStatus !== 'All') count += 1;
    if (searchQuery.trim().length > 0) count += 1;
    if (onlyLacking) count += 1;
    return count;
  }, [
    selectedProvince,
    selectedMunicipality,
    selectedProgram,
    selectedYear,
    selectedProjectId,
    selectedStatus,
    searchQuery,
    onlyLacking,
  ]);

  function scrollToBriefBottom() {
    setTimeout(() => {
      briefSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 80);
  }

  function handleToggleFilteredBrief() {
    if (showExecutiveBrief && briefMode === 'filtered') {
      setShowExecutiveBrief(false);
      return;
    }
    setBriefMode('filtered');
    setShowExecutiveBrief(true);
    scrollToBriefBottom();
  }

  function handlePrintFilteredBrief() {
    setBriefMode('filtered');
    setShowExecutiveBrief(true);
    scrollToBriefBottom();
    setTimeout(() => {
      window.print();
    }, 250);
  }

  function handlePrintSingleProject() {
    if (!selectedProject) return;
    setBriefMode('single');
    setShowExecutiveBrief(true);
    scrollToBriefBottom();
    setTimeout(() => {
      window.print();
    }, 250);
  }

  function buildPlainExecutiveText(): string {
    const lines: string[] = [
      'REPUBLIC OF THE PHILIPPINES',
      'DEPARTMENT OF THE INTERIOR AND LOCAL GOVERNMENT - CARAGA REGION XIII',
      'PROJECT DEVELOPMENT AND MANAGEMENT UNIT (PDMU)',
      briefMode === 'single'
        ? 'SINGLE PROJECT BRIEF — STATUS, ACCOMPLISHMENT & LACKING DOCUMENTS'
        : 'EXECUTIVE SUMMARY BRIEF (FILTERED PORTFOLIO) — STATUS, ACCOMPLISHMENT & LACKING DOCUMENTS',
      `Scope: ${briefData.scopeLabel}`,
      `Prepared By: ${activeAccount?.label || 'PDMU Focal'} (${activeAccount?.username || ''})`,
      `Date Generated: ${generatedDateStr || 'Current'}`,
      '',
      '1. SUMMARY AT A GLANCE (PULSE)',
      `- Projects Covered: ${briefData.totalProjects}`,
      `- Completion Rate: ${briefData.completionRatePct.toFixed(1)}% (${briefData.completedCount} Completed)`,
      `- Average Physical Accomplishment: ${briefData.avgPhysical.toFixed(1)}%`,
      `- Financial Utilization: ${briefData.financialUtilizationPct.toFixed(1)}% (${formatCurrency(briefData.totalFa2)} FA2 of ${formatCurrency(briefData.totalSubsidy)} Subsidy)`,
      `- Projects with Lacking Documents: ${briefData.projectsWithLacking.length} (${briefData.totalLackingEntries} lacking entries)`,
      '',
      '2. STATUS BREAKDOWN (PULSE)',
    ];

    if (briefData.statusBreakdown.length === 0) {
      lines.push('- No projects under current scope.');
    } else {
      briefData.statusBreakdown.forEach((st) => {
        lines.push(
          `- ${st.status}: ${st.count} project(s) (${st.sharePct.toFixed(1)}%) | Subsidy: ${formatCurrency(st.subsidy)} | FA2: ${formatCurrency(st.fa2)}`
        );
      });
    }

    lines.push('', '3. LACKING DOCUMENTS SUMMARY');
    if (briefData.topLackingDocuments.length === 0) {
      lines.push('- No lacking documents recorded under the current scope.');
    } else {
      briefData.topLackingDocuments.forEach((doc, idx) => {
        lines.push(
          `${idx + 1}. ${doc.documentName} — ${doc.projectCount} project(s)${
            doc.remarks ? ` [${doc.remarks}]` : ''
          }`
        );
      });
    }

    lines.push('', '4. PROJECT-LEVEL LACKING DOCUMENTS ACTION LIST');
    if (briefData.projectsWithLacking.length === 0) {
      lines.push('- All projects in this scope have complied (no lacking document remarks).');
    } else {
      briefData.projectsWithLacking.forEach((p) => {
        const docList = p.lackingDocs
          .map((d) => `${d.documentName} (${d.remark})`)
          .join('; ');
        lines.push(
          `- [${p.code}] ${p.title} | Program: ${p.program || 'N/A'} | Year: ${p.year || 'N/A'} | LGU: ${p.municipality || 'N/A'}, ${p.province || 'N/A'} | Status: ${p.status} | Physical: ${p.physical.toFixed(1)}% | FA2: ${formatCurrency(p.fa2)} | Lacking: ${docList}`
        );
      });
    }

    return lines.join('\n');
  }

  async function handleCopySummary() {
    try {
      await navigator.clipboard.writeText(buildPlainExecutiveText());
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setCopiedSummary(false);
    }
  }

  const filterSelectClass = (isActive: boolean) =>
    `w-full rounded-xl border px-3 py-2 text-xs font-semibold transition focus:outline-none ${
      isActive
        ? 'border-amber-400 bg-amber-50/70 text-[#061534] ring-2 ring-amber-400/30'
        : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 focus:border-[#061534]'
    }`;

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 flex flex-col">
      <style jsx global>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .print-only-container {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
          .print-logo {
            display: block !important;
            opacity: 1 !important;
            visibility: visible !important;
          }
        }
      `}</style>

      <div className="no-print bg-[#061534] text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web Portal • DILG Caraga Region XIII • Team Access
      </div>
      <div className="no-print">
        <Navbar />
      </div>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 print-only-container">
        {/* Top Action Bar */}
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="text-xs font-bold text-[#061534] hover:underline">
              &larr; Back to Home
            </Link>
            {activeAccount && (
              <button
                type="button"
                onClick={handleResetProvinceScope}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              >
                &#8634; All Provinces
              </button>
            )}
          </div>

          {activeAccount && (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-950">
                {activeAccount.label} ({activeAccount.username})
              </span>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Switch Province / Focal
              </button>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>

        {/* Hero Header */}
        <div className="no-print w-full bg-[#061534] text-white rounded-2xl p-6 sm:p-7 border-b-4 border-amber-500 shadow-md mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            {currentLogoSrc && (
              <img
                src={currentLogoSrc}
                alt="DILG Caraga Logo"
                onError={() => setLogoCandidateIdx((prev) => prev + 1)}
                className="hidden sm:block h-12 w-12 rounded-xl border border-amber-400/40 bg-white/10 object-contain p-1 shrink-0"
              />
            )}
            <div>
              <span className="inline-block bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full mb-2">
                PDMU Caraga &bull; Project Monitoring &amp; Briefing Hub
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                Project Status, Accomplishment &amp; Lacking Docs Tracker
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-3xl">
                PULSE Updating &amp; Document Tracker &bull; Real-time project status &amp; accomplishments via PULSE, lacking documents tracking, multi-filters, and print-ready Executive Summary briefs.
              </p>
            </div>
          </div>

          {activeAccount && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleFilteredBrief}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow transition cursor-pointer"
              >
                {showExecutiveBrief && briefMode === 'filtered'
                  ? 'Hide Filtered Brief'
                  : `Filtered Brief (${filteredProjects.length})`}
              </button>
              <button
                type="button"
                onClick={handlePrintFilteredBrief}
                className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
              >
                Print Filtered Brief
              </button>
            </div>
          )}
        </div>

        {!activeAccount ? (
          <div className="max-w-md mx-auto rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            <div className="mb-5">
              <span className="inline-block rounded-full bg-amber-100 border border-amber-300 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-950">
                Restricted Team Portal
              </span>
              <h2 className="mt-2.5 text-xl font-black text-[#061534]">
                Focal / Regional Sign-In
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Sign in with your assigned username and access code.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Focal Username
                </label>
                <input
                  type="text"
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="e.g., pdmu.regional or pdmu.ads"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#061534] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Access Code
                </label>
                <input
                  type="password"
                  required
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter access code"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#061534] focus:bg-white focus:outline-none"
                />
              </div>

              {authError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full cursor-pointer rounded-xl bg-[#061534] px-4 py-3 text-xs font-black uppercase tracking-wider text-amber-300 shadow transition hover:bg-[#0c2456]"
              >
                Sign In to Tracker
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Highlighted Multi-Filter Panel */}
            <section className="no-print rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 bg-white p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-lg bg-[#061534] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-amber-300">
                    Filters
                  </span>
                  <h2 className="text-sm sm:text-base font-black text-[#061534]">
                    Province, LGU, Program, Year &amp; Project ID Filters
                  </h2>
                  {activeFilterCount > 0 && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                      {activeFilterCount} active
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearSubFilters}
                    className="cursor-pointer rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                  >
                    Clear Filters
                  </button>
                  <button
                    type="button"
                    onClick={handleResetProvinceScope}
                    className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                  >
                    Reset Scope
                  </button>
                  <button
                    type="button"
                    onClick={loadAllData}
                    disabled={loadingData}
                    className="cursor-pointer rounded-xl bg-[#061534] px-3.5 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-[#0c2456] disabled:opacity-50"
                  >
                    {loadingData ? 'Refreshing...' : 'Refresh Data'}
                  </button>
                </div>
              </div>

              {/* Quick Province Pills */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProvince('All');
                    setSelectedMunicipality('All');
                  }}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                    selectedProvince === 'All'
                      ? 'bg-[#061534] text-amber-300 shadow-xs'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  All Provinces
                </button>
                {provinceOptions.map((prov) => {
                  const isSelected =
                    normalizeProvince(selectedProvince) === normalizeProvince(prov);
                  return (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => {
                        setSelectedProvince(prov);
                        setSelectedMunicipality('All');
                      }}
                      className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                        isSelected
                          ? 'bg-[#061534] text-amber-300 shadow-xs'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {prov}
                    </button>
                  );
                })}
              </div>

              {/* Dropdown Grid */}
              <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Province
                  </label>
                  <select
                    value={selectedProvince}
                    onChange={(e) => {
                      setSelectedProvince(e.target.value);
                      setSelectedMunicipality('All');
                    }}
                    className={filterSelectClass(selectedProvince !== 'All')}
                  >
                    <option value="All">All Provinces</option>
                    {provinceOptions.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    City / Municipality
                  </label>
                  <select
                    value={selectedMunicipality}
                    onChange={(e) => setSelectedMunicipality(e.target.value)}
                    className={filterSelectClass(selectedMunicipality !== 'All')}
                  >
                    <option value="All">All Municipalities</option>
                    {municipalityOptions.map((muni) => (
                      <option key={muni} value={muni}>
                        {muni}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Program
                  </label>
                  <select
                    value={selectedProgram}
                    onChange={(e) => setSelectedProgram(e.target.value)}
                    className={filterSelectClass(selectedProgram !== 'All')}
                  >
                    <option value="All">All Programs</option>
                    {programOptions.map((prog) => (
                      <option key={prog} value={prog}>
                        {prog}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Funding Year
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className={filterSelectClass(selectedYear !== 'All')}
                  >
                    <option value="All">All Years</option>
                    {yearOptions.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Project ID ({projectIdOptions.length})
                  </label>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedProjectId(val);
                      if (val !== 'All') {
                        setSelectedProjectCode(val);
                      }
                    }}
                    className={filterSelectClass(selectedProjectId !== 'All')}
                  >
                    <option value="All">All Project IDs ({projectIdOptions.length})</option>
                    {projectIdOptions.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Status + Keyword Search + Lacking Docs Toggle */}
              <div className="mt-3.5 grid grid-cols-1 gap-3.5 border-t border-slate-100 pt-3.5 md:grid-cols-12 items-end">
                <div className="md:col-span-3">
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Project Status
                  </label>
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className={filterSelectClass(selectedStatus !== 'All')}
                  >
                    <option value="All">All Statuses</option>
                    {statusOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-6">
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Search Project ID, Title, Program, or LGU
                  </label>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Type project code, title, municipality, or program..."
                    className={`w-full rounded-xl border px-3.5 py-2 text-xs font-medium transition focus:outline-none ${
                      searchQuery.trim().length > 0
                        ? 'border-amber-400 bg-amber-50/70 text-[#061534] ring-2 ring-amber-400/30'
                        : 'border-slate-300 bg-slate-50/70 text-slate-900 focus:border-[#061534] focus:bg-white'
                    }`}
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-amber-50/60">
                    <input
                      type="checkbox"
                      checked={onlyLacking}
                      onChange={(e) => setOnlyLacking(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-400 accent-[#061534]"
                    />
                    <span>With Lacking Docs Only</span>
                  </label>
                </div>
              </div>
            </section>

            {/* Error Banners */}
            {(dataError || lackingError) && (
              <div className="no-print space-y-2">
                {dataError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                    {dataError}
                  </div>
                )}
                {lackingError && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950">
                    {lackingError}
                  </div>
                )}
              </div>
            )}

            {/* KPI Summary Row */}
            <section className="no-print grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Projects
                </p>
                <p className="mt-2 text-3xl font-black text-[#061534] tabular-nums">
                  {filteredProjects.length.toLocaleString()}
                </p>
                <p className="mt-1.5 text-xs font-semibold text-emerald-700 tabular-nums">
                  {filteredProjects.length > 0
                    ? `${(
                        (filteredProjects.filter((p) =>
                          p.status.toLowerCase().includes('complet')
                        ).length /
                          filteredProjects.length) *
                        100
                      ).toFixed(1)}% (${
                        filteredProjects.filter((p) =>
                          p.status.toLowerCase().includes('complet')
                        ).length
                      } Completed)`
                    : '0.0% (0 Completed)'}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  With Lacking Documents
                </p>
                <p className="mt-2 text-3xl font-black text-rose-700 tabular-nums">
                  {filteredProjects
                    .filter((p) => p.lackingDocs.length > 0)
                    .length.toLocaleString()}
                </p>
                <p className="mt-1.5 text-xs font-medium text-slate-500 tabular-nums">
                  {filteredProjects.reduce((acc, p) => acc + p.lackingDocs.length, 0)} total lacking document items
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  National Subsidy
                </p>
                <p className="mt-2 text-xl sm:text-2xl font-black text-[#061534] tabular-nums">
                  {formatCurrency(
                    filteredProjects.reduce((acc, p) => acc + p.subsidy, 0)
                  )}
                </p>
                <p className="mt-1.5 text-xs font-medium text-slate-500 tabular-nums">
                  Financial Utilization:{' '}
                  {(() => {
                    const sub = filteredProjects.reduce((acc, p) => acc + p.subsidy, 0);
                    const fa = filteredProjects.reduce((acc, p) => acc + p.fa2, 0);
                    return sub > 0 ? `${((fa / sub) * 100).toFixed(1)}%` : '0.0%';
                  })()}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Financial Accomplishment (FA2)
                </p>
                <p className="mt-2 text-xl sm:text-2xl font-black text-[#061534] tabular-nums">
                  {formatCurrency(
                    filteredProjects.reduce((acc, p) => acc + p.fa2, 0)
                  )}
                </p>
                <p className="mt-1.5 text-xs font-medium text-slate-500 tabular-nums">
                  Avg. Physical:{' '}
                  {(() => {
                    const valid = filteredProjects.filter((p) => p.physical > 0);
                    return valid.length > 0
                      ? `${(
                          valid.reduce((acc, p) => acc + p.physical, 0) / valid.length
                        ).toFixed(1)}%`
                      : '0.0%';
                  })()}
                </p>
              </div>
            </section>

            {/* Municipalities Summary Section */}
            <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-[#061534]">
                    Municipalities ({municipalitySummaries.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click any municipality card to filter the project list below.
                  </p>
                </div>

                {selectedMunicipality !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedMunicipality('All')}
                    className="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-950 hover:bg-amber-100"
                  >
                    Clear Municipality: {selectedMunicipality} &times;
                  </button>
                )}
              </div>

              {municipalitySummaries.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  No municipality records available for the selected scope.
                </p>
              ) : (
                <div className="mt-4 max-h-64 overflow-y-auto pr-1 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {municipalitySummaries.map((m) => {
                    const isActive =
                      selectedMunicipality.toLowerCase() === m.municipality.toLowerCase();
                    return (
                      <button
                        key={`${m.municipality}-${m.province}`}
                        type="button"
                        onClick={() =>
                          setSelectedMunicipality(isActive ? 'All' : m.municipality)
                        }
                        className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                          isActive
                            ? 'border-amber-400 bg-amber-50/80 ring-2 ring-amber-400/40'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-black text-[#061534] line-clamp-1">
                            {m.municipality}
                          </span>
                          <span className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 tabular-nums">
                            {m.totalProjects} proj
                          </span>
                        </div>
                        {m.province && (
                          <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                            {m.province}
                          </p>
                        )}
                        <div className="mt-2.5 flex items-center justify-between text-[11px] tabular-nums">
                          {m.lackingProjects > 0 ? (
                            <span className="font-bold text-rose-700">
                              {m.lackingProjects} w/ lacking docs
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-700">
                              Complete docs
                            </span>
                          )}
                          <span className="font-semibold text-slate-600">
                            {formatCurrency(m.totalFa2)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Split View: Project List + Project Details */}
            <section className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Left Column: Project List (Filtered Portfolio Brief) */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-[#061534]">
                      Project List &mdash; {briefData.filteredScopeLabel}
                    </h2>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {filteredProjects.length === 0
                        ? 'Showing 0 of 0 projects'
                        : `Showing ${startIdx + 1}-${endIdx} of ${filteredProjects.length} projects`}
                    </p>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleFilteredBrief}
                      className="cursor-pointer rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-xs transition hover:bg-amber-400"
                    >
                      {showExecutiveBrief && briefMode === 'filtered'
                        ? 'Hide Filtered Brief'
                        : `Filtered Brief (${filteredProjects.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintFilteredBrief}
                      className="cursor-pointer rounded-xl bg-[#061534] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 shadow-xs transition hover:bg-[#0c2456]"
                    >
                      Print Filtered Brief
                    </button>
                  </div>
                </div>

                {loadingData ? (
                  <p className="mt-5 text-xs font-medium text-slate-500">
                    Loading PULSE projects and lacking documents...
                  </p>
                ) : paginatedProjects.length === 0 ? (
                  <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
                    No projects match the current filter criteria.
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {paginatedProjects.map((proj) => {
                      const isSelected = selectedProject?.code === proj.code;
                      return (
                        <div
                          key={proj.code}
                          onClick={() => setSelectedProjectCode(proj.code)}
                          className={`cursor-pointer rounded-xl border p-4 transition ${
                            isSelected
                              ? 'border-amber-400 bg-amber-50/40 ring-2 ring-amber-400/40'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700">
                              {proj.code}
                            </span>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-[#061534]">
                                {proj.status}
                              </span>
                              {proj.lackingDocs.length > 0 && (
                                <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 tabular-nums">
                                  {proj.lackingDocs.length} lacking
                                </span>
                              )}
                            </div>
                          </div>

                          <h3 className="mt-2 text-sm font-bold text-[#061534] leading-snug">
                            {proj.title}
                          </h3>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              {[proj.municipality, proj.province, proj.program, proj.year]
                                .filter(Boolean)
                                .join(' • ')}
                            </span>
                            <span className="font-bold text-slate-800 tabular-nums">
                              FA2: {formatCurrency(proj.fa2)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pagination */}
                {filteredProjects.length > pageSize && (
                  <div className="no-print mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                    <span className="font-medium text-slate-500 tabular-nums">
                      Page {safePage} of {totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setProjectPage((p) => Math.max(1, p - 1))}
                        className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        &larr; Prev
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setProjectPage((p) => Math.min(totalPages, p + 1))}
                        className="cursor-pointer rounded-lg bg-[#061534] px-3 py-1.5 font-bold text-amber-300 hover:bg-[#0c2456] disabled:opacity-40"
                      >
                        Next &rarr;
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Selected Project Details & Lacking Docs (Single Project Print) */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm lg:sticky lg:top-6">
                {!selectedProject ? (
                  <p className="text-xs text-slate-500">
                    Select a project from the list to view full accomplishment and lacking documents details.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#061534] px-2.5 py-1 text-[11px] font-mono font-bold text-amber-300">
                          {selectedProject.code}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-0.5 text-xs font-bold text-[#061534]">
                          {selectedProject.status}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handlePrintSingleProject}
                        className="cursor-pointer rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider shadow-xs transition"
                      >
                        Print This Project
                      </button>
                    </div>

                    <div>
                      <h3 className="text-base font-black text-[#061534] leading-snug">
                        {selectedProject.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {[
                          selectedProject.barangay,
                          selectedProject.municipality,
                          selectedProject.province,
                        ]
                          .filter(Boolean)
                          .join(', ')}{' '}
                        &bull; {selectedProject.program} ({selectedProject.year})
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Subsidy
                        </p>
                        <p className="mt-1 text-xs font-black text-[#061534] tabular-nums">
                          {formatCurrency(selectedProject.subsidy)}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          FA2
                        </p>
                        <p className="mt-1 text-xs font-black text-[#061534] tabular-nums">
                          {formatCurrency(selectedProject.fa2)}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Physical
                        </p>
                        <p className="mt-1 text-xs font-black text-[#061534] tabular-nums">
                          {selectedProject.physical.toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-3.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-black uppercase tracking-wider text-[#061534]">
                          Lacking Documents ({selectedProject.lackingDocs.length})
                        </h4>
                      </div>

                      {selectedProject.lackingDocs.length === 0 ? (
                        <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs font-semibold text-emerald-800">
                          No lacking documents recorded for this project.
                        </div>
                      ) : (
                        <div className="mt-2.5 max-h-64 overflow-y-auto space-y-2 pr-1">
                          {selectedProject.lackingDocs.map((doc, idx) => (
                            <div
                              key={`${doc.documentName}-${idx}`}
                              className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 text-xs"
                            >
                              <p className="font-bold text-rose-950">
                                {doc.documentName}
                              </p>
                              {doc.remark && (
                                <p className="mt-1 text-[11px] font-medium text-rose-700">
                                  {doc.remark}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Bottom Section: Formal Print-Ready Brief (Filtered or Single Project) */}
            {showExecutiveBrief && (
              <section
                ref={briefSectionRef}
                className="rounded-2xl border border-slate-300 bg-white p-6 sm:p-8 shadow-md print-only-container space-y-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#061534] pb-5">
                  <div className="flex items-start gap-4">
                    {currentLogoSrc ? (
                      <img
                        src={currentLogoSrc}
                        alt="DILG Caraga Logo"
                        onError={() => setLogoCandidateIdx((prev) => prev + 1)}
                        className="print-logo h-16 w-16 rounded-xl border border-slate-200 bg-white object-contain p-1 shrink-0"
                      />
                    ) : (
                      <div className="print-logo flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-[#061534] bg-[#061534] text-center text-amber-300">
                        <span className="text-xs font-black tracking-wider">DILG</span>
                        <span className="text-[9px] font-bold uppercase text-white">Caraga</span>
                      </div>
                    )}
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Republic of the Philippines
                      </p>
                      <p className="text-xs font-extrabold uppercase tracking-wide text-[#061534]">
                        Department of the Interior and Local Government &bull; Caraga Region XIII
                      </p>
                      <p className="text-[11px] font-semibold text-amber-800">
                        Project Development and Management Unit (PDMU)
                      </p>
                      <h2 className="mt-2 text-lg sm:text-xl font-black uppercase tracking-tight text-[#061534]">
                        {briefMode === 'single'
                          ? 'Single Project Brief — Status, Accomplishment & Lacking Docs'
                          : 'Executive Summary Brief (Filtered Portfolio) — Status, Accomplishment & Lacking Docs'}
                      </h2>
                      <p className="mt-1 text-xs text-slate-600">
                        <span className="font-bold text-slate-800">Scope:</span>{' '}
                        {briefData.scopeLabel}
                        {briefMode === 'filtered'
                          ? ` (${briefData.totalProjects} filtered projects)`
                          : ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">Prepared by:</span>{' '}
                        {activeAccount.label} ({activeAccount.username}) &bull;{' '}
                        <span className="font-semibold text-slate-700">Date Generated:</span>{' '}
                        {generatedDateStr || 'Current Date'}
                      </p>
                    </div>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setBriefMode((prev) =>
                          prev === 'filtered' ? 'single' : 'filtered'
                        )
                      }
                      className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                    >
                      {briefMode === 'single'
                        ? 'Switch to Filtered Brief'
                        : 'Switch to Single Project'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="cursor-pointer rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                    >
                      {copiedSummary ? 'Copied Brief!' : 'Copy Brief Text'}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="cursor-pointer rounded-xl bg-[#061534] px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-[#0c2456]"
                    >
                      {briefMode === 'single'
                        ? 'Print This Project'
                        : 'Print Filtered Brief'}
                    </button>
                  </div>
                </div>

                {/* 1. Summary at a Glance */}
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-3">
                    1. Summary at a Glance (PULSE)
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {briefMode === 'single' ? 'Project Covered' : 'Total Projects'}
                      </p>
                      <p className="mt-1 text-xl font-black text-[#061534] tabular-nums">
                        {briefData.totalProjects.toLocaleString()}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold text-emerald-700 tabular-nums">
                        {briefData.completionRatePct.toFixed(1)}% ({briefData.completedCount} Completed)
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Avg. Physical Accomplishment
                      </p>
                      <p className="mt-1 text-xl font-black text-[#061534] tabular-nums">
                        {briefData.avgPhysical.toFixed(1)}%
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {briefMode === 'single'
                          ? 'Selected project accomplishment'
                          : 'Across filtered PULSE records'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Financial Utilization
                      </p>
                      <p className="mt-1 text-xl font-black text-[#061534] tabular-nums">
                        {briefData.financialUtilizationPct.toFixed(1)}%
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
                        {formatCurrency(briefData.totalFa2)} of {formatCurrency(briefData.totalSubsidy)}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Projects w/ Lacking Docs
                      </p>
                      <p className="mt-1 text-xl font-black text-rose-700 tabular-nums">
                        {briefData.projectsWithLacking.length.toLocaleString()}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
                        {briefData.totalLackingEntries} lacking document entry(ies)
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. Status Breakdown */}
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-3">
                    2. Status Breakdown (PULSE)
                  </h3>
                  {briefData.statusBreakdown.length === 0 ? (
                    <p className="text-xs text-slate-500">No projects under current scope.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-[#061534] border-b border-slate-200">
                            <th className="py-2.5 px-3 font-black uppercase">Status</th>
                            <th className="py-2.5 px-3 font-black uppercase text-right">Projects</th>
                            <th className="py-2.5 px-3 font-black uppercase text-right">Share</th>
                            <th className="py-2.5 px-3 font-black uppercase text-right">Subsidy</th>
                            <th className="py-2.5 px-3 font-black uppercase text-right">FA2</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {briefData.statusBreakdown.map((st) => (
                            <tr key={st.status}>
                              <td className="py-2 px-3 font-bold text-slate-800">{st.status}</td>
                              <td className="py-2 px-3 text-right font-semibold">{st.count}</td>
                              <td className="py-2 px-3 text-right">{st.sharePct.toFixed(1)}%</td>
                              <td className="py-2 px-3 text-right">{formatCurrency(st.subsidy)}</td>
                              <td className="py-2 px-3 text-right font-semibold text-[#061534]">
                                {formatCurrency(st.fa2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 3. Lacking Documents Summary */}
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-3">
                    3. Lacking Documents Summary
                  </h3>
                  {briefData.topLackingDocuments.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No lacking documents recorded under the current scope.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-rose-50 text-rose-950 border-b border-rose-200">
                            <th className="py-2.5 px-3 font-black uppercase">#</th>
                            <th className="py-2.5 px-3 font-black uppercase">Document Name</th>
                            <th className="py-2.5 px-3 font-black uppercase text-right">
                              Affected Projects
                            </th>
                            <th className="py-2.5 px-3 font-black uppercase">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {briefData.topLackingDocuments.map((doc, idx) => (
                            <tr key={doc.documentName}>
                              <td className="py-2 px-3 font-bold text-slate-500 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2 px-3 font-bold text-slate-900">
                                {doc.documentName}
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-rose-700 tabular-nums">
                                {doc.projectCount}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{doc.remarks || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 4. Project-Level Lacking Documents Action List */}
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-3">
                    4. Project-Level Lacking Documents Action List (
                    {briefData.projectsWithLacking.length})
                  </h3>
                  {briefData.projectsWithLacking.length === 0 ? (
                    <p className="text-xs text-emerald-700 font-semibold">
                      No lacking document remarks recorded under this scope.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-[#061534] border-b border-slate-200">
                            <th className="py-2.5 px-3 font-black uppercase">Project Code &amp; Title</th>
                            <th className="py-2.5 px-3 font-black uppercase">LGU / Program / Year</th>
                            <th className="py-2.5 px-3 font-black uppercase">Status &amp; Accomplishment</th>
                            <th className="py-2.5 px-3 font-black uppercase">Lacking Documents</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {briefData.projectsWithLacking.map((p) => (
                            <tr key={p.code} className="align-top">
                              <td className="py-2.5 px-3">
                                <p className="font-mono text-[11px] font-bold text-[#061534]">
                                  {p.code}
                                </p>
                                <p className="font-semibold text-slate-800">{p.title}</p>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                <p className="font-semibold text-slate-800">
                                  {[p.municipality, p.province].filter(Boolean).join(', ') || 'N/A'}
                                </p>
                                <p className="text-[11px]">
                                  {p.program || 'N/A'} &bull; {p.year || 'N/A'}
                                </p>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 tabular-nums">
                                <p className="font-bold">{p.status}</p>
                                <p className="text-[11px]">
                                  Phys: {p.physical.toFixed(1)}% &bull; FA2: {formatCurrency(p.fa2)}
                                </p>
                              </td>
                              <td className="py-2.5 px-3">
                                <ul className="space-y-1">
                                  {p.lackingDocs.map((d, i) => (
                                    <li key={`${d.documentName}-${i}`} className="text-rose-800">
                                      <span className="font-bold">{d.documentName}</span>
                                      {d.remark ? ` (${d.remark})` : ''}
                                    </li>
                                  ))}
                                </ul>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
