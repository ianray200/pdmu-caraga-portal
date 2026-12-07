'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [generatedDateStr, setGeneratedDateStr] = useState<string>('');
  const [logoLoadError, setLogoLoadError] = useState<boolean>(false);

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
    setShowExecutiveBrief(false);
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
    setProjectPage(1);
  }

  function handleClearSubFilters() {
    setSelectedProgram('All');
    setSelectedYear('All');
    setSelectedProjectId('All');
    setSelectedStatus('All');
    setSearchQuery('');
    setOnlyLacking(false);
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

  const briefData = useMemo(() => {
    const totalProjects = filteredProjects.length;
    const totalSubsidy = filteredProjects.reduce((acc, p) => acc + p.subsidy, 0);
    const totalFa2 = filteredProjects.reduce((acc, p) => acc + p.fa2, 0);
    const financialUtilizationPct =
      totalSubsidy > 0 ? (totalFa2 / totalSubsidy) * 100 : 0;

    const physValid = filteredProjects.filter((p) => p.physical > 0);
    const avgPhysical =
      physValid.length > 0
        ? physValid.reduce((acc, p) => acc + p.physical, 0) / physValid.length
        : 0;

    const statusMap = new Map<string, { count: number; subsidy: number; fa2: number }>();
    let completedCount = 0;

    filteredProjects.forEach((p) => {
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

    const projectsWithLacking = filteredProjects.filter((p) => p.lackingDocs.length > 0);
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

    const scopeLabel =
      extraFilters.length > 0 ? `${baseScope} (${extraFilters.join(' • ')})` : baseScope;

    return {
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
    filteredProjects,
    selectedProvince,
    selectedMunicipality,
    selectedProgram,
    selectedYear,
    selectedProjectId,
    selectedStatus,
    activeAccount,
  ]);

  function buildPlainExecutiveText(): string {
    const lines: string[] = [
      'REPUBLIC OF THE PHILIPPINES',
      'DEPARTMENT OF THE INTERIOR AND LOCAL GOVERNMENT - CARAGA REGION XIII',
      'PROJECT DEVELOPMENT AND MANAGEMENT UNIT (PDMU)',
      'EXECUTIVE SUMMARY BRIEF — PORTFOLIO STATUS, ACCOMPLISHMENT & LACKING DOCUMENTS',
      `Scope / Filters: ${briefData.scopeLabel}`,
      `Prepared By: ${activeAccount?.label || 'PDMU Focal'} (${activeAccount?.username || ''})`,
      `Date Generated: ${generatedDateStr || 'Current'}`,
      '',
      '1. PORTFOLIO AT A GLANCE (PULSE)',
      `- Total Projects: ${briefData.totalProjects}`,
      `- Completion Rate: ${briefData.completionRatePct.toFixed(1)}% (${briefData.completedCount} Completed)`,
      `- Average Physical Accomplishment: ${briefData.avgPhysical.toFixed(1)}%`,
      `- Financial Utilization: ${briefData.financialUtilizationPct.toFixed(1)}% (${formatCurrency(briefData.totalFa2)} FA2 of ${formatCurrency(briefData.totalSubsidy)} Subsidy)`,
      `- Projects with Lacking Documents: ${briefData.projectsWithLacking.length} (${briefData.totalLackingEntries} lacking entries)`,
      '',
      '2. PORTFOLIO STATUS BREAKDOWN (PULSE)',
    ];

    if (briefData.statusBreakdown.length === 0) {
      lines.push('- No projects under current filter.');
    } else {
      briefData.statusBreakdown.forEach((st) => {
        lines.push(
          `- ${st.status}: ${st.count} project(s) (${st.sharePct.toFixed(1)}%) | Subsidy: ${formatCurrency(st.subsidy)} | FA2: ${formatCurrency(st.fa2)}`
        );
      });
    }

    lines.push('', '3. LACKING DOCUMENTS SUMMARY');
    if (briefData.topLackingDocuments.length === 0) {
      lines.push('- No lacking documents recorded under the current filter.');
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

  function handlePrintBrief() {
    setShowExecutiveBrief(true);
    setTimeout(() => {
      window.print();
    }, 150);
  }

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
        }
      `}</style>

      <div className="no-print bg-[#061534] text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web Portal • DILG Caraga Region XIII • Team Access
      </div>
      <div className="no-print">
        <Navbar />
      </div>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 print-only-container">
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="text-xs font-semibold text-blue-900 hover:underline">
              &larr; Back to Home
            </Link>
            {activeAccount && (
              <button
                type="button"
                onClick={handleResetProvinceScope}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer"
              >
                &#8634; All Provinces
              </button>
            )}
          </div>

          {activeAccount && (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-950">
                {activeAccount.label} ({activeAccount.username})
              </span>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Switch Province / Focal
              </button>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>

        <div className="no-print w-full bg-[#061534] text-white rounded-2xl p-6 sm:p-7 border-b-4 border-amber-500 shadow-md mb-6 flex flex-wrap items-center justify-between gap-4">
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

          {activeAccount && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowExecutiveBrief((prev) => !prev)}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow transition cursor-pointer"
              >
                {showExecutiveBrief ? 'Hide Executive Summary' : 'Executive Summary Brief'}
              </button>
              <button
                type="button"
                onClick={handlePrintBrief}
                className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
              >
                Print Summary
              </button>
            </div>
          )}
        </div>

        {!activeAccount ? (
          <div className="max-w-md mx-auto rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm">
            <div className="mb-5">
              <span className="inline-block rounded-full bg-blue-50 border border-blue-200 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-900">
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
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  required
                  placeholder="Enter username"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534] transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Access Code
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  required
                  placeholder="Enter access code"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534] transition"
                />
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
                Sign In to Workspace &rarr;
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {dataError && (
              <div className="no-print rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
                {dataError}
              </div>
            )}
            {lackingError && (
              <div className="no-print rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950">
                Lacking Docs Source Notice: {lackingError}
              </div>
            )}

            <div className="no-print rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[#061534]">
                    Province, LGU, Program, Year &amp; Project ID Filters
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                    Active Scope: {briefData.scopeLabel}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearSubFilters}
                    className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition cursor-pointer"
                  >
                    Clear Filters
                  </button>
                  <button
                    type="button"
                    onClick={handleResetProvinceScope}
                    className="rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    &#8634; All Provinces
                  </button>
                  <button
                    type="button"
                    onClick={loadAllData}
                    className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition cursor-pointer"
                  >
                    {loadingData ? 'Refreshing...' : 'Refresh'}
                  </button>
                </div>
              </div>

              {provinceOptions.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProvince('All');
                      setSelectedMunicipality('All');
                      setSelectedProjectId('All');
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                      selectedProvince === 'All'
                        ? 'bg-[#061534] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    All Provinces
                  </button>
                  {provinceOptions.map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => {
                        setSelectedProvince(prov);
                        setSelectedMunicipality('All');
                        setSelectedProjectId('All');
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                        normalizeProvince(selectedProvince) === normalizeProvince(prov)
                          ? 'bg-[#061534] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {prov}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Province
                  </label>
                  <select
                    value={selectedProvince}
                    onChange={(e) => {
                      setSelectedProvince(e.target.value);
                      setSelectedMunicipality('All');
                      setSelectedProjectId('All');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#061534] focus:outline-none"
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
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    City / Municipality
                  </label>
                  <select
                    value={selectedMunicipality}
                    onChange={(e) => {
                      setSelectedMunicipality(e.target.value);
                      setSelectedProjectId('All');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#061534] focus:outline-none"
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
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Program
                  </label>
                  <select
                    value={selectedProgram}
                    onChange={(e) => {
                      setSelectedProgram(e.target.value);
                      setSelectedProjectId('All');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#061534] focus:outline-none"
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
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Year
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(e.target.value);
                      setSelectedProjectId('All');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#061534] focus:outline-none"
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
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Project ID / Code
                  </label>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => {
                      setSelectedProjectId(e.target.value);
                      if (e.target.value !== 'All') {
                        setSelectedProjectCode(e.target.value);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#061534] focus:outline-none"
                  >
                    <option value="All">All Project IDs ({projectIdOptions.length})</option>
                    {projectIdOptions.map((pid) => (
                      <option key={pid} value={pid}>
                        {pid}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Status (PULSE)
                  </label>
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#061534] focus:outline-none"
                  >
                    <option value="All">All Statuses</option>
                    {statusOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Search Project ID / Title / Program / Year
                  </label>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      if (val.trim().length > 0) {
                        setSelectedYear('All');
                        setSelectedProgram('All');
                        setSelectedStatus('All');
                        setSelectedProjectId('All');
                      }
                    }}
                    placeholder="Type Project ID, title, program, or year..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#061534] focus:outline-none"
                  />
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyLacking}
                      onChange={(e) => setOnlyLacking(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>With Lacking Docs Only</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Filtered Projects
                </div>
                <div className="mt-1 text-2xl font-black text-[#061534]">
                  {briefData.totalProjects.toLocaleString('en-PH')}
                </div>
                <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                  Completion Rate: {briefData.completionRatePct.toFixed(1)}% ({briefData.completedCount} Completed)
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Projects With Lacking Docs
                </div>
                <div className="mt-1 text-2xl font-black text-rose-700">
                  {briefData.projectsWithLacking.length.toLocaleString('en-PH')}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {briefData.totalLackingEntries} total lacking document items
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  National Subsidy
                </div>
                <div className="mt-1 text-xl font-black text-slate-900">
                  {formatCurrency(briefData.totalSubsidy)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  From PULSE &bull; Utilization: {briefData.financialUtilizationPct.toFixed(1)}%
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-[11px] font-bold uppercase text-slate-400">
                  Financial Accomplishment (FA2)
                </div>
                <div className="mt-1 text-xl font-black text-blue-900">
                  {formatCurrency(briefData.totalFa2)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Avg. Physical: {briefData.avgPhysical.toFixed(1)}%
                </div>
              </div>
            </div>

            {showExecutiveBrief && (
              <section className="rounded-2xl border border-slate-300 bg-white p-6 sm:p-8 shadow-sm space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#061534] pb-4">
                  <div className="flex items-start gap-3.5">
                    {!logoLoadError && (
                      <img
                        src="/logo/dilg-logo.png"
                        alt="DILG Caraga Logo"
                        onError={() => setLogoLoadError(true)}
                        className="h-16 w-16 sm:h-20 sm:w-20 object-contain shrink-0"
                      />
                    )}
                    <div>
                      <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Republic of the Philippines &bull; Department of the Interior and Local Government
                      </p>
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#061534]">
                        Caraga Region (Region XIII) &bull; Project Development and Management Unit (PDMU)
                      </p>
                      <h2 className="text-xl sm:text-2xl font-black text-[#061534] mt-1">
                        Executive Summary Brief &mdash; Portfolio Status &amp; Lacking Documents
                      </h2>
                      <p className="text-xs text-slate-600 mt-1">
                        <strong>Scope / Filters:</strong> {briefData.scopeLabel} &bull;{' '}
                        <strong>Prepared By:</strong> {activeAccount.label} &bull;{' '}
                        <strong>Date:</strong> {generatedDateStr || 'Current'}
                      </p>
                    </div>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      {copiedSummary ? 'Copied Summary!' : 'Copy Summary'}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintBrief}
                      className="rounded-lg bg-[#061534] hover:bg-[#0d2558] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Print Formal Brief
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-2">
                    1. Portfolio Accomplishment &amp; Completion Rate (PULSE)
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Total Projects
                      </div>
                      <div className="text-base font-black text-[#061534] mt-0.5">
                        {briefData.totalProjects}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Completion Rate
                      </div>
                      <div className="text-base font-black text-emerald-700 mt-0.5">
                        {briefData.completionRatePct.toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {briefData.completedCount} Completed
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Avg. Physical Acc.
                      </div>
                      <div className="text-base font-black text-blue-900 mt-0.5">
                        {briefData.avgPhysical.toFixed(1)}%
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Financial Utilization
                      </div>
                      <div className="text-base font-black text-slate-900 mt-0.5">
                        {briefData.financialUtilizationPct.toFixed(1)}%
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        National Subsidy
                      </div>
                      <div className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">
                        {formatCurrency(briefData.totalSubsidy)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        FA2 Accomplishment
                      </div>
                      <div className="text-xs sm:text-sm font-black text-blue-900 mt-0.5">
                        {formatCurrency(briefData.totalFa2)}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-2">
                    2. Portfolio Status Breakdown (All PULSE Statuses)
                  </h3>
                  {briefData.statusBreakdown.length === 0 ? (
                    <p className="text-xs text-slate-600 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      No status records under the selected filter.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {briefData.statusBreakdown.map((st) => (
                        <div
                          key={st.status}
                          className="rounded-xl border border-slate-200 bg-white p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-slate-900">
                              {st.status}
                            </span>
                            <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-blue-950">
                              {st.count} ({st.sharePct.toFixed(1)}%)
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-[#061534] rounded-full"
                              style={{ width: `${Math.min(100, Math.max(2, st.sharePct))}%` }}
                            />
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
                            <span>Subsidy: <strong>{formatCurrency(st.subsidy)}</strong></span>
                            <span>FA2: <strong>{formatCurrency(st.fa2)}</strong></span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-2">
                    3. Summary of Lacking Documents ({briefData.projectsWithLacking.length} Projects &bull; {briefData.totalLackingEntries} Items)
                  </h3>
                  {briefData.topLackingDocuments.length === 0 ? (
                    <p className="text-xs text-slate-600 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      No lacking documents recorded for the selected scope.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-100 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3 font-bold">Document Checklist Item</th>
                            <th className="py-2 px-3 font-bold">Affected Projects</th>
                            <th className="py-2 px-3 font-bold">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {briefData.topLackingDocuments.map((item) => (
                            <tr key={item.documentName}>
                              <td className="py-2 px-3 font-semibold text-slate-900">
                                {item.documentName}
                              </td>
                              <td className="py-2 px-3 font-bold text-rose-700">
                                {item.projectCount}
                              </td>
                              <td className="py-2 px-3 text-slate-700">
                                {item.remarks || 'Lacking'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#061534] mb-2">
                    4. Action Items &mdash; Projects With Lacking Documents
                  </h3>
                  {briefData.projectsWithLacking.length === 0 ? (
                    <p className="text-xs text-slate-600 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      All projects under this filter have complied with document requirements.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-100 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3 font-bold">Project Code</th>
                            <th className="py-2 px-3 font-bold">Project Title</th>
                            <th className="py-2 px-3 font-bold">Program / Year</th>
                            <th className="py-2 px-3 font-bold">Municipality / Province</th>
                            <th className="py-2 px-3 font-bold">Status / Physical / FA2</th>
                            <th className="py-2 px-3 font-bold">Lacking Documents</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {briefData.projectsWithLacking.map((proj) => (
                            <tr key={proj.code}>
                              <td className="py-2 px-3 font-mono font-bold whitespace-nowrap">
                                {proj.code}
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-900">
                                {proj.title}
                              </td>
                              <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                                {[proj.program, proj.year].filter(Boolean).join(' • ')}
                              </td>
                              <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                                {[proj.municipality, proj.province].filter(Boolean).join(', ')}
                              </td>
                              <td className="py-2 px-3 text-blue-950 whitespace-nowrap">
                                <div className="font-bold">{proj.status}</div>
                                <div className="text-[11px] text-slate-600">
                                  Phys: {proj.physical.toFixed(1)}% &bull; FA2: {formatCurrency(proj.fa2)}
                                </div>
                              </td>
                              <td className="py-2 px-3 text-rose-800">
                                {proj.lackingDocs
                                  .map((d) => `${d.documentName} (${d.remark})`)
                                  .join('; ')}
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

            <div className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider text-[#061534]">
                    Municipalities ({municipalitySummaries.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click any municipality (e.g., Buenavista) to view its project list directly below.
                  </p>
                </div>
                {selectedMunicipality !== 'All' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMunicipality('All');
                      setSelectedProjectId('All');
                    }}
                    className="rounded-lg bg-slate-100 hover:bg-slate-200 px-3 py-1 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    Show All Municipalities
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-h-[260px] overflow-y-auto pr-1">
                {municipalitySummaries.map((m) => {
                  const isActive =
                    selectedMunicipality.toLowerCase() === m.municipality.toLowerCase();
                  return (
                    <button
                      key={`${m.municipality}-${m.province}`}
                      type="button"
                      onClick={() => {
                        setSelectedMunicipality(m.municipality);
                        setSelectedProjectId('All');
                        if (m.province && selectedProvince === 'All') {
                          setSelectedProvince(m.province);
                        }
                      }}
                      className={`text-left rounded-xl border p-3 transition cursor-pointer ${
                        isActive
                          ? 'border-[#061534] bg-blue-50/60 ring-1 ring-[#061534]'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-900 truncate">
                          {m.municipality}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 shrink-0">
                          {m.totalProjects} proj
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {m.province}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold">
                        <span
                          className={
                            m.lackingProjects > 0 ? 'text-rose-700' : 'text-emerald-700'
                          }
                        >
                          {m.lackingProjects > 0
                            ? `${m.lackingProjects} w/ lacking docs`
                            : 'Complied'}
                        </span>
                        <span className="text-slate-600">
                          {formatCurrency(m.totalSubsidy)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-wider text-[#061534]">
                      Project List &mdash; {briefData.scopeLabel}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {filteredProjects.length === 0
                        ? 'Showing 0 projects'
                        : `Showing ${startIdx + 1}–${endIdx} of ${filteredProjects.length} projects`}
                    </p>
                  </div>
                </div>

                {loadingData && scopedProjects.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Loading PULSE and Lacking Docs data...
                  </div>
                ) : paginatedProjects.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No projects found for the selected filters.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {paginatedProjects.map((proj) => {
                      const isSelected = selectedProject?.code === proj.code;
                      const lackingCount = proj.lackingDocs.length;

                      return (
                        <button
                          key={proj.code}
                          type="button"
                          onClick={() => setSelectedProjectCode(proj.code)}
                          className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                            isSelected
                              ? 'border-[#061534] bg-slate-50 ring-1 ring-[#061534]'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-[#061534]">
                              {proj.code}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-950">
                                {proj.status}
                              </span>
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

                          <div className="mt-1 text-xs sm:text-sm font-bold text-slate-900 line-clamp-2">
                            {proj.title}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              {[proj.municipality, proj.province, proj.program, proj.year]
                                .filter(Boolean)
                                .join(' • ')}
                            </span>
                            <span className="font-semibold text-slate-700">
                              {formatCurrency(proj.subsidy)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {filteredProjects.length > pageSize && (
                  <div className="mt-4 flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setProjectPage((p) => Math.max(1, p - 1))}
                        disabled={safePage <= 1}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        &larr; Prev
                      </button>
                      <button
                        type="button"
                        onClick={() => setProjectPage((p) => Math.min(totalPages, p + 1))}
                        disabled={safePage >= totalPages}
                        className="rounded-lg bg-[#061534] px-3 py-1 font-bold text-white disabled:opacity-40 cursor-pointer"
                      >
                        Next &rarr;
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
                {selectedProject ? (
                  <>
                    <div className="border-b border-slate-100 pb-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#061534]">
                          {selectedProject.code}
                        </span>
                        <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-xs font-bold text-blue-950">
                          {selectedProject.status}
                        </span>
                      </div>

                      <h3 className="mt-2 text-base sm:text-lg font-black text-slate-900">
                        {selectedProject.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        {[
                          selectedProject.barangay,
                          selectedProject.municipality,
                          selectedProject.province,
                          selectedProject.program,
                          selectedProject.year,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>

                      {/* Direct Executive Summary & Print buttons inside Project Details */}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowExecutiveBrief(true)}
                          className="rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider transition cursor-pointer"
                        >
                          Executive Summary
                        </button>
                        <button
                          type="button"
                          onClick={handlePrintBrief}
                          className="rounded-lg bg-[#061534] hover:bg-[#0d2558] text-white px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition cursor-pointer"
                        >
                          Print Summary
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-xl bg-slate-50 p-2.5">
                          <div className="text-[10px] font-bold uppercase text-slate-400">
                            Subsidy
                          </div>
                          <div className="font-bold text-slate-900 mt-0.5 truncate">
                            {formatCurrency(selectedProject.subsidy)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5">
                          <div className="text-[10px] font-bold uppercase text-slate-400">
                            FA2
                          </div>
                          <div className="font-bold text-slate-900 mt-0.5 truncate">
                            {formatCurrency(selectedProject.fa2)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5">
                          <div className="text-[10px] font-bold uppercase text-slate-400">
                            Physical
                          </div>
                          <div className="font-bold text-blue-900 mt-0.5">
                            {selectedProject.physical.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <h4 className="text-xs font-black uppercase tracking-wider text-[#061534]">
                          Lacking Documents ({selectedProject.lackingDocs.length})
                        </h4>
                        <span className="text-[11px] text-slate-400">
                          Blank = Complied
                        </span>
                      </div>

                      {selectedProject.lackingDocs.length === 0 ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
                          Complied — no lacking document entries recorded in the separate Lacking Docs sheet.
                        </div>
                      ) : (
                        <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
                          {selectedProject.lackingDocs.map((doc, idx) => (
                            <div
                              key={`${doc.documentName}-${idx}`}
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
                    Select a project to view details and lacking documents.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating Quick Bar so Executive Summary & Print stay reachable without scrolling up */}
      {activeAccount && (
        <div className="no-print fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-2xl border border-slate-300 bg-white/95 backdrop-blur px-3 py-2 shadow-lg">
          <button
            type="button"
            onClick={() => setShowExecutiveBrief((prev) => !prev)}
            className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider transition cursor-pointer"
          >
            {showExecutiveBrief ? 'Hide Summary' : 'Executive Summary'}
          </button>
          <button
            type="button"
            onClick={handlePrintBrief}
            className="rounded-xl bg-[#061534] hover:bg-[#0d2558] text-white px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition cursor-pointer"
          >
            Print Summary
          </button>
        </div>
      )}
    </div>
  );
}
