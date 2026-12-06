export interface FocalUser {
  id: string;
  name: string;
  email: string;
  role: 'Regional Lead' | 'Provincial Focal';
  assignedProvinces: string[]; // Empty array [] means All Provinces (Region XIII)
}

export const PDMU_FOCAL_USERS: FocalUser[] = [
  {
    id: 'reg-admin',
    name: 'PDMU Regional Focal',
    email: 'regional.pdmu@dilgcaraga.gov.ph',
    role: 'Regional Lead',
    assignedProvinces: [],
  },
  {
    id: 'adn-focal',
    name: 'Agusan del Norte Focal',
    email: 'adn.pdmu@dilgcaraga.gov.ph',
    role: 'Provincial Focal',
    assignedProvinces: ['Agusan del Norte'],
  },
  {
    id: 'ads-focal',
    name: 'Agusan del Sur Focal',
    email: 'ads.pdmu@dilgcaraga.gov.ph',
    role: 'Provincial Focal',
    assignedProvinces: ['Agusan del Sur'],
  },
  {
    id: 'sdn-focal',
    name: 'Surigao del Norte Focal',
    email: 'sdn.pdmu@dilgcaraga.gov.ph',
    role: 'Provincial Focal',
    assignedProvinces: ['Surigao del Norte'],
  },
  {
    id: 'sds-focal',
    name: 'Surigao del Sur Focal',
    email: 'sds.pdmu@dilgcaraga.gov.ph',
    role: 'Provincial Focal',
    assignedProvinces: ['Surigao del Sur'],
  },
  {
    id: 'pdi-focal',
    name: 'Dinagat Islands Focal',
    email: 'pdi.pdmu@dilgcaraga.gov.ph',
    role: 'Provincial Focal',
    assignedProvinces: ['Province of Dinagat Islands', 'Dinagat Islands'],
  },
];

export interface ProjectGapItem {
  code: string;
  title: string;
  municipality: string;
  province: string;
  status: string;
  issues: string[];
}

export function detectProjectGaps(
  headers: string[],
  rows: string[][],
  normalizeHeader: (h: string) => string
): ProjectGapItem[] {
  const idx: Record<string, number> = {};
  headers.forEach((h, i) => {
    const k = normalizeHeader(h);
    if (idx[k] === undefined) idx[k] = i;
  });

  const codeI = idx['project code/id'] ?? idx['project code'] ?? -1;
  const titleI = idx['project title'] ?? -1;
  const muniI = idx['city/municipality'] ?? idx['municipality'] ?? -1;
  const provI = idx['province'] ?? -1;
  const statusI = idx['status'] ?? -1;
  const physI = idx['actual physical accomplishment'] ?? -1;
  const faI =
    idx['financial accomplishment 2'] !== undefined
      ? idx['financial accomplishment 2']
      : idx['financial accomplishment'] ?? -1;
  const subI = idx['national subsidy'] ?? -1;

  const gaps: ProjectGapItem[] = [];

  for (const row of rows) {
    const issues: string[] = [];
    const statusVal = statusI >= 0 ? (row[statusI] ?? '').trim() : '';
    const physVal = physI >= 0 ? (row[physI] ?? '').trim() : '';
    const faVal = faI >= 0 ? (row[faI] ?? '').trim() : '';
    const subVal = subI >= 0 ? (row[subI] ?? '').trim() : '';

    if (!statusVal) issues.push('Walay Status');
    if (!subVal || subVal === '0' || subVal === '0.00') issues.push('Walay / 0 National Subsidy');
    if (!physVal) issues.push('Walay Actual Physical Accomplishment');
    if (!faVal || faVal === '0' || faVal === '0.00') issues.push('Walay / 0 Financial Accomplishment 2');

    const stLower = statusVal.toLowerCase();
    if (
      stLower.includes('preparation') ||
      stLower.includes('ntp') ||
      stLower.includes('noa') ||
      stLower.includes('posting') ||
      stLower.includes('qualification') ||
      stLower.includes('not-yet-started') ||
      stLower.includes('not yet started')
    ) {
      issues.push(`Pre-implementation / Pending stage (${statusVal})`);
    } else if (stLower.includes('terminated') || stLower.includes('cancelled')) {
      issues.push(`Needs attention: ${statusVal}`);
    }

    if (issues.length > 0) {
      gaps.push({
        code: codeI >= 0 ? (row[codeI] ?? 'N/A') : 'N/A',
        title: titleI >= 0 ? (row[titleI] ?? 'Untitled Project') : 'Untitled Project',
        municipality: muniI >= 0 ? (row[muniI] ?? 'Unspecified LGU') : 'Unspecified LGU',
        province: provI >= 0 ? (row[provI] ?? 'Unspecified Province') : 'Unspecified Province',
        status: statusVal || 'Unspecified',
        issues,
      });
    }
  }

  return gaps;
}
