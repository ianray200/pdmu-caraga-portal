'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

const AUDIT_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSzbruwwYkkUFJ8SYzgehDZ38wqQ9-x8oXFymrbBWQCMcAUuOznV6P8fuUOt5rFAQ/pub?gid=1303941226&single=true&output=csv';

type AuditStatus =
  | 'Completed'
  | 'Ongoing Inspection'
  | 'For Validation'
  | 'With Findings';

interface AuditRecord {
  id: string;
  projectTitle: string;
  program: string;
  province: string;
  lgu: string;
  auditDate: string;
  status: AuditStatus;
  complianceScore: number;
  findingsSummary: string;
  recommendedAction: string;
}

const CARAGA_LGUS_BY_PROVINCE: Record<string, string[]> = {
  'Agusan del Norte': [
    'Buenavista',
    'Carmen',
    'Jabonga',
    'Kitcharao',
    'Las Nieves',
    'Magallanes',
    'Nasipit',
    'Remedios T. Romualdez',
    'Santiago',
    'Tubay',
    'City of Cabadbaran',
  ],
  'Agusan del Sur': [
    'Bunawan',
    'Esperanza',
    'La Paz',
    'Loreto',
    'Prosperidad',
    'Rosario',
    'San Francisco',
    'San Luis',
    'Santa Josefa',
    'Sibagat',
    'Talacogon',
    'Trento',
    'Veruela',
    'City of Bayugan',
  ],
  'Dinagat Islands': [
    'Basilisa',
    'Cagdianao',
    'Dinagat',
    'Libjo',
    'Loreto',
    'San Jose',
    'Tubajon',
  ],
  'Surigao del Norte': [
    'Alegria',
    'Bacuag',
    'Burgos',
    'Claver',
    'Dapa',
    'Del Carmen',
    'General Luna',
    'Gigaquit',
    'Mainit',
    'Malimono',
    'Pilar',
    'Placer',
    'San Benito',
    'San Francisco',
    'San Isidro',
    'Santa Monica',
    'Sison',
    'Socorro',
    'Tagana-an',
    'Tubod',
  ],
  'Surigao del Sur': [
    'Barobo',
    'Bayabas',
    'Cagwait',
    'Cantilan',
    'Carmen',
    'Carrascal',
    'Cortes',
    'Hinatuan',
    'Lanuza',
    'Lianga',
    'Lingig',
    'Madrid',
    'Marihatag',
    'San Agustin',
    'San Miguel',
    'Tagbina',
    'Tago',
  ],
};

const FALLBACK_AUDIT_RECORDS: AuditRecord[] = [
  {
    id: 'AUD-2026-001',
    projectTitle: 'Concreting of Sitio Farm-to-Market Road',
    program: 'LGSF-FALGU',
    province: 'Agusan del Norte',
    lgu: 'Jabonga',
    auditDate: '2026-11-18',
    status: 'Completed',
    complianceScore: 96,
    findingsSummary:
      'Road thickness, drainage slope, and line canal dimensions meet technical plans.',
    recommendedAction: 'Archive final inspection report and geotagged photos.',
  },
  {
    id: 'AUD-2026-002',
    projectTitle: 'Construction of Level II Potable Water System',
    program: 'LGSF-SBDP',
    province: 'Agusan del Sur',
    lgu: 'San Luis',
    auditDate: '2026-11-24',
    status: 'Ongoing Inspection',
    complianceScore: 84,
    findingsSummary:
      'Reservoir curing and pipeline pressure test in progress; awaiting updated SOW attachment.',
    recommendedAction: 'Submit signed Statement of Work and complete pressure test log.',
  },
  {
    id: 'AUD-2026-003',
    projectTitle: 'Rehabilitation of Multi-Purpose Evacuation Facility',
    program: 'LGSF-DRRM',
    province: 'Surigao del Norte',
    lgu: 'Gigaquit',
    auditDate: '2026-12-02',
    status: 'With Findings',
    complianceScore: 72,
    findingsSummary:
      'Minor roof flashing and ramp handrail clearance discrepancies noted during site check.',
    recommendedAction: 'LGU engineering team to rectify items before final billing release.',
  },
  {
    id: 'AUD-2026-004',
    projectTitle: 'Construction of Local Bridge Approach & Slope Protection',
    program: 'LGSF-FALGU',
    province: 'Surigao del Sur',
    lgu: 'Marihatag',
    auditDate: '2026-12-05',
    status: 'For Validation',
    complianceScore: 88,
    findingsSummary:
      'Geotagged progress photos uploaded; pending regional validator sign-off.',
    recommendedAction: 'Conduct joint validation review with provincial focal engineer.',
  },
  {
    id: 'AUD-2026-005',
    projectTitle: 'Solar Streetlights & Coastal Access Pathway',
    program: 'LGSF-SBDP',
    province: 'Dinagat Islands',
    lgu: 'Tubajon',
    auditDate: '2026-12-07',
    status: 'Completed',
    complianceScore: 94,
    findingsSummary:
      'All luminaire units operational with complete turnover documentation.',
    recommendedAction: 'Ready for regional accomplishment compilation.',
  },
];

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (char === '\r' && nextChar === '\n') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (char === '\n' || char === '\r') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.length > 0));
}

function normalizeStatus(rawStatus: string): AuditStatus {
  const value = rawStatus.toLowerCase();
  if (
    value.includes('complete') ||
    value.includes('done') ||
    value.includes('verified')
  ) {
    return 'Completed';
  }
  if (
    value.includes('finding') ||
    value.includes('deficien') ||
    value.includes('rectif')
  ) {
    return 'With Findings';
  }
  if (
    value.includes('validat') ||
    value.includes('review') ||
    value.includes('pending')
  ) {
    return 'For Validation';
  }
  return 'Ongoing Inspection';
}

function mapCsvToAuditRecords(csvText: string): AuditRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => normalizeKey(h));

  const findCol = (keywords: string[]): number => {
    for (const kw of keywords) {
      const idx = headers.findIndex((h) => h.includes(kw));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idIdx = findCol(['audit id', 'id', 'code', 'tracking']);
  const titleIdx = findCol([
    'project title',
    'project name',
    'project',
    'title',
    'infrastructure',
    'facility',
  ]);
  const programIdx = findCol(['program', 'funding', 'fund']);
  const provinceIdx = findCol(['province', 'prov']);
  const lguIdx = findCol([
    'municipality',
    'city',
    'lgu',
    'location',
  ]);
  const dateIdx = findCol(['audit date', 'date', 'inspection', 'timestamp']);
  const statusIdx = findCol(['status', 'audit status', 'state']);
  const scoreIdx = findCol(['score', 'compliance', 'rating', '%']);
  const findingsIdx = findCol([
    'findings',
    'observation',
    'remarks',
    'notes',
    'summary',
  ]);
  const actionIdx = findCol([
    'recommended action',
    'action',
    'recommendation',
    'next step',
  ]);

  const records: AuditRecord[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const title = titleIdx >= 0 ? row[titleIdx] || '' : '';
    const lgu = lguIdx >= 0 ? row[lguIdx] || '' : '';
    const province = provinceIdx >= 0 ? row[provinceIdx] || '' : '';

    if (!title && !lgu && !province) continue;

    const rawScore =
      scoreIdx >= 0 ? parseFloat((row[scoreIdx] || '').replace('%', '')) : NaN;
    const complianceScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, Math.round(rawScore)))
      : 85;

    records.push({
      id: (idIdx >= 0 && row[idIdx]) || `AUD-${String(r).padStart(3, '0')}`,
      projectTitle: title || `Audited Infrastructure Project #${r}`,
      program: (programIdx >= 0 && row[programIdx]) || 'LGSF',
      province: province || 'Caraga Region',
      lgu: lgu || 'LGU',
      auditDate: (dateIdx >= 0 && row[dateIdx]) || 'Recent',
      status: normalizeStatus(statusIdx >= 0 ? row[statusIdx] || '' : ''),
      complianceScore,
      findingsSummary:
        (findingsIdx >= 0 && row[findingsIdx]) ||
        'Audit entry synced from Infra Audit Forms Tracker.',
      recommendedAction:
        (actionIdx >= 0 && row[actionIdx]) ||
        'Review submitted audit form details and supporting attachments.',
    });
  }

  return records;
}

function statusBadgeStyle(status: AuditStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Ongoing Inspection':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'For Validation':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    case 'With Findings':
      return 'bg-rose-50 text-rose-800 border-rose-200';
  }
}

export default function Page() {
  const [records, setRecords] = useState<AuditRecord[]>(FALLBACK_AUDIT_RECORDS);
  const [isLoadingSheet, setIsLoadingSheet] = useState(true);
  const [dataSourceLabel, setDataSourceLabel] = useState<
    'Live Google Sheet' | 'Sample Fallback'
  >('Sample Fallback');
  const [sheetNotice, setSheetNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState('All');
  const [onlyMissingSubmission, setOnlyMissingSubmission] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<'All' | AuditStatus>(
    'All'
  );
  const [selectedRecord, setSelectedRecord] = useState<AuditRecord | null>(
    FALLBACK_AUDIT_RECORDS[0]
  );

  const loadAuditSheet = useCallback(async () => {
    setIsLoadingSheet(true);
    setSheetNotice(null);
    try {
      const response = await fetch(`${AUDIT_CSV_URL}&_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const csvText = await response.text();
      const mapped = mapCsvToAuditRecords(csvText);

      if (mapped.length > 0) {
        setRecords(mapped);
        setDataSourceLabel('Live Google Sheet');
        setSelectedRecord((prev) => {
          if (!prev) return mapped[0];
          const updatedMatch = mapped.find((m) => m.id === prev.id);
          return updatedMatch || mapped[0];
        });
      } else {
        setRecords(FALLBACK_AUDIT_RECORDS);
        setDataSourceLabel('Sample Fallback');
        setSelectedRecord(FALLBACK_AUDIT_RECORDS[0]);
        setSheetNotice(
          'Published sheet has no data rows yet; displaying sample records.'
        );
      }
    } catch {
      setRecords(FALLBACK_AUDIT_RECORDS);
      setDataSourceLabel('Sample Fallback');
      setSelectedRecord(FALLBACK_AUDIT_RECORDS[0]);
      setSheetNotice(
        'Could not fetch live CSV right now; displaying sample records.'
      );
    } finally {
      setIsLoadingSheet(false);
    }
  }, []);

  useEffect(() => {
    loadAuditSheet();
  }, [loadAuditSheet]);

  const provinces = useMemo(() => {
    const baseProvinces = Object.keys(CARAGA_LGUS_BY_PROVINCE);
    const extraProvinces = records
      .map((r) => r.province)
      .filter(
        (p) =>
          p &&
          p !== 'Caraga Region' &&
          !baseProvinces.some(
            (bp) => normalizeKey(bp) === normalizeKey(p)
          )
      );
    return ['All', ...baseProvinces, ...Array.from(new Set(extraProvinces))];
  }, [records]);

  const municipalities = useMemo(() => {
    const list = new Set<string>();
    if (selectedProvince === 'All') {
      Object.values(CARAGA_LGUS_BY_PROVINCE).forEach((lgus) =>
        lgus.forEach((lgu) => list.add(lgu))
      );
    } else {
      const matchedProvKey = Object.keys(CARAGA_LGUS_BY_PROVINCE).find(
        (k) => normalizeKey(k) === normalizeKey(selectedProvince)
      );
      if (matchedProvKey) {
        CARAGA_LGUS_BY_PROVINCE[matchedProvKey].forEach((lgu) => list.add(lgu));
      }
    }

    records.forEach((r) => {
      if (!r.lgu) return;
      if (
        selectedProvince === 'All' ||
        normalizeKey(r.province) === normalizeKey(selectedProvince)
      ) {
        list.add(r.lgu);
      }
    });

    return ['All', ...Array.from(list).sort((a, b) => a.localeCompare(b))];
  }, [records, selectedProvince]);

  const submittedLguCounts = useMemo(() => {
    const map = new Map<string, number>();
    records.forEach((r) => {
      const key = normalizeKey(r.lgu);
      if (!key) return;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [records]);

  const lguSubmissionChecklist = useMemo(() => {
    const targetProvinces =
      selectedProvince === 'All'
        ? Object.keys(CARAGA_LGUS_BY_PROVINCE)
        : Object.keys(CARAGA_LGUS_BY_PROVINCE).filter(
            (p) => normalizeKey(p) === normalizeKey(selectedProvince)
          );

    const rows: Array<{
      province: string;
      lgu: string;
      submissionsCount: number;
      hasSubmission: boolean;
    }> = [];

    targetProvinces.forEach((prov) => {
      const lgus = CARAGA_LGUS_BY_PROVINCE[prov] || [];
      lgus.forEach((lgu) => {
        if (
          selectedMunicipality !== 'All' &&
          normalizeKey(lgu) !== normalizeKey(selectedMunicipality)
        ) {
          return;
        }
        const count = submittedLguCounts.get(normalizeKey(lgu)) || 0;
        rows.push({
          province: prov,
          lgu,
          submissionsCount: count,
          hasSubmission: count > 0,
        });
      });
    });

    return rows;
  }, [selectedProvince, selectedMunicipality, submittedLguCounts]);

  const missingSubmissionCount = useMemo(
    () => lguSubmissionChecklist.filter((item) => !item.hasSubmission).length,
    [lguSubmissionChecklist]
  );

  const visibleLguChecklist = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lguSubmissionChecklist.filter((item) => {
      if (onlyMissingSubmission && item.hasSubmission) return false;
      if (!q) return true;
      return (
        item.lgu.toLowerCase().includes(q) ||
        item.province.toLowerCase().includes(q)
      );
    });
  }, [lguSubmissionChecklist, onlyMissingSubmission, searchQuery]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      const matchesProvince =
        selectedProvince === 'All' ||
        normalizeKey(item.province) === normalizeKey(selectedProvince);
      const matchesMunicipality =
        selectedMunicipality === 'All' ||
        normalizeKey(item.lgu) === normalizeKey(selectedMunicipality);
      const matchesStatus =
        selectedStatus === 'All' || item.status === selectedStatus;
      const matchesQuery =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.projectTitle.toLowerCase().includes(q) ||
        item.lgu.toLowerCase().includes(q) ||
        item.province.toLowerCase().includes(q) ||
        item.program.toLowerCase().includes(q);
      return (
        matchesProvince &&
        matchesMunicipality &&
        matchesStatus &&
        matchesQuery
      );
    });
  }, [
    records,
    searchQuery,
    selectedProvince,
    selectedMunicipality,
    selectedStatus,
  ]);

  const stats = useMemo(() => {
    const total = filteredRecords.length;
    const completed = filteredRecords.filter(
      (r) => r.status === 'Completed'
    ).length;
    const activeReview = filteredRecords.filter(
      (r) =>
        r.status === 'Ongoing Inspection' || r.status === 'For Validation'
    ).length;
    const withFindings = filteredRecords.filter(
      (r) => r.status === 'With Findings'
    ).length;
    const avgScore =
      total > 0
        ? Math.round(
            filteredRecords.reduce((acc, r) => acc + r.complianceScore, 0) /
              total
          )
        : 0;

    return { total, completed, activeReview, withFindings, avgScore };
  }, [filteredRecords]);

  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="Infrastructure Audit"
      subtitle="Quality assurance, inspection status, LGU submission tracking, and infrastructure audit findings across Caraga Region."
    >
      <div className="w-full max-w-[1600px] mx-auto space-y-6">
        {/* Live Sheet Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                dataSourceLabel === 'Live Google Sheet'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border border-amber-200'
              }`}
            >
              Source: {dataSourceLabel}
            </span>
            <span className="text-xs text-slate-500">
              Infra Audit Forms Tracker
            </span>
            {sheetNotice && (
              <span className="text-xs font-medium text-amber-800">
                &bull; {sheetNotice}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={loadAuditSheet}
            disabled={isLoadingSheet}
            className="rounded-xl bg-[#061534] hover:bg-[#0d2558] disabled:opacity-60 text-white px-4 py-2 text-xs font-bold transition cursor-pointer"
          >
            {isLoadingSheet ? 'Syncing Sheet...' : 'Sync Sheet'}
          </button>
        </div>

        {/* KPI Summary Strip */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Filtered Audited Records
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {stats.total}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                Avg {stats.avgScore}% Score
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Completed Audits
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-emerald-700">
                {stats.completed}
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                Verified
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Ongoing &amp; For Validation
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-amber-700">
                {stats.activeReview}
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                In Progress
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              LGUs Walay Submission
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-rose-700">
                {missingSubmissionCount}
              </span>
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                No Entry Yet
              </span>
            </div>
          </div>
        </section>

        {/* Filter & Search Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12 xl:items-end">
            <div className="xl:col-span-4">
              <label
                htmlFor="audit-search"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Search Project, ID, or LGU
              </label>
              <input
                id="audit-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search project, LGU, province, or code..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              />
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="audit-province"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Province
              </label>
              <select
                id="audit-province"
                value={selectedProvince}
                onChange={(e) => {
                  setSelectedProvince(e.target.value);
                  setSelectedMunicipality('All');
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {provinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov === 'All' ? 'All Caraga Provinces' : prov}
                  </option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="audit-municipality"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Municipality / City
              </label>
              <select
                id="audit-municipality"
                value={selectedMunicipality}
                onChange={(e) => setSelectedMunicipality(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {municipalities.map((muni) => (
                  <option key={muni} value={muni}>
                    {muni === 'All' ? 'All Municipalities / Cities' : muni}
                  </option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-2 flex items-center gap-2">
              <select
                aria-label="Audit Status"
                value={selectedStatus}
                onChange={(e) =>
                  setSelectedStatus(e.target.value as 'All' | AuditStatus)
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                <option value="All">All Statuses</option>
                <option value="Completed">Completed</option>
                <option value="Ongoing Inspection">Ongoing Inspection</option>
                <option value="For Validation">For Validation</option>
                <option value="With Findings">With Findings</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedProvince('All');
                  setSelectedMunicipality('All');
                  setSelectedStatus('All');
                  setOnlyMissingSubmission(false);
                }}
                className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </section>

        {/* LGU Submission Status Tracker (Submitted vs Walay Submission) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-black text-[#061534]">
                LGU Submission Monitor (Submitted vs. Walay Submission)
              </h2>
              <p className="text-xs text-slate-500">
                Base sa napili nga Province &amp; Municipality/City &bull;{' '}
                <span className="font-bold text-rose-700">
                  {missingSubmissionCount} walay submission
                </span>{' '}
                sa {lguSubmissionChecklist.length} ka LGU scope
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyMissingSubmission(false)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  !onlyMissingSubmission
                    ? 'bg-[#061534] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All LGUs ({lguSubmissionChecklist.length})
              </button>
              <button
                type="button"
                onClick={() => setOnlyMissingSubmission(true)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  onlyMissingSubmission
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                }`}
              >
                Walay Submission Ra ({missingSubmissionCount})
              </button>
            </div>
          </div>

          {visibleLguChecklist.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Walay LGU nga mo-match sa filter karon.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleLguChecklist.map((item) => (
                <div
                  key={`${item.province}-${item.lgu}`}
                  onClick={() => {
                    setSelectedProvince(item.province);
                    setSelectedMunicipality(item.lgu);
                  }}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    item.hasSubmission
                      ? 'border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50'
                      : 'border-rose-200 bg-rose-50/50 hover:bg-rose-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {item.lgu}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.province}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                        item.hasSubmission
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {item.hasSubmission
                        ? `${item.submissionsCount} Submitted`
                        : 'Walay Submission'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Main Content: Table + Selected Audit Detail Panel */}
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-black text-[#061534]">
                  Infrastructure Audit Registry
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {filteredRecords.length} of {records.length} records
                </p>
              </div>
              <span className="rounded-full bg-[#061534]/10 px-3 py-1 text-[11px] font-bold text-[#061534]">
                Click a row to inspect details
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-3.5 px-4">Project &amp; ID</th>
                    <th className="py-3.5 px-4">Province / LGU</th>
                    <th className="py-3.5 px-4">Compliance</th>
                    <th className="py-3.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-10 px-4 text-center text-sm text-slate-500"
                      >
                        Walay submitted audit records nga mo-match sa napili nga
                        Province / Municipality filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((record) => {
                      const isSelected = selectedRecord?.id === record.id;
                      return (
                        <tr
                          key={record.id}
                          onClick={() => setSelectedRecord(record)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-amber-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-4 px-4 align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#061534]">
                                {record.id}
                              </span>
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                {record.program}
                              </span>
                            </div>
                            <p className="mt-1 font-bold text-slate-900">
                              {record.projectTitle}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Inspected: {record.auditDate}
                            </p>
                          </td>

                          <td className="py-4 px-4 align-top text-xs sm:text-sm">
                            <p className="font-semibold text-slate-800">
                              {record.lgu}
                            </p>
                            <p className="text-slate-500">{record.province}</p>
                          </td>

                          <td className="py-4 px-4 align-top">
                            <div className="w-28">
                              <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-1">
                                <span>{record.complianceScore}%</span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className="h-full rounded-full bg-[#061534]"
                                  style={{ width: `${record.complianceScore}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top">
                            <span
                              className={`inline-block rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusBadgeStyle(
                                record.status
                              )}`}
                            >
                              {record.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="xl:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm self-start">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Audit Findings &amp; Action Brief
            </p>

            {selectedRecord ? (
              <div className="mt-2 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <span className="font-mono text-xs font-bold text-[#061534]">
                    {selectedRecord.id}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeStyle(
                      selectedRecord.status
                    )}`}
                  >
                    {selectedRecord.status}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-black text-[#061534]">
                    {selectedRecord.projectTitle}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {selectedRecord.lgu}, {selectedRecord.province} &bull;{' '}
                    {selectedRecord.program}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Inspection Findings
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {selectedRecord.findingsSummary}
                  </p>
                </div>

                <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
                    Recommended Next Step
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-amber-950">
                    {selectedRecord.recommendedAction}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>Audit Date: {selectedRecord.auditDate}</span>
                  <span className="font-bold text-[#061534]">
                    Score: {selectedRecord.complianceScore}%
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Select a record from the table to view audit findings.
              </p>
            )}
          </div>
        </section>
      </div>
    </PortalPageShell>
  );
}
