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
  if (value.includes('complete') || value.includes('done') || value.includes('verified')) {
    return 'Completed';
  }
  if (value.includes('finding') || value.includes('deficien') || value.includes('rectif')) {
    return 'With Findings';
  }
  if (value.includes('validat') || value.includes('review') || value.includes('pending')) {
    return 'For Validation';
  }
  return 'Ongoing Inspection';
}

function mapCsvToAuditRecords(csvText: string): AuditRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((
