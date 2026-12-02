export interface PulseDataset {
  headers: string[];
  rows: string[][];
  programColIndex: number;
  yearColIndex: number;
  provinceColIndex: number;
}

export function parseCsvRows(csvText: string): string[][] {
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

export function buildPulseDataset(csvText: string): PulseDataset {
  const parsed = parseCsvRows(csvText);
  const headers = parsed[0] ?? [];
  const rows = parsed.slice(1);

  const normalize = (h: string) => h.trim().toLowerCase();
  const programColIndex = headers.findIndex((h) => normalize(h) === 'program');
  const yearColIndex = headers.findIndex((h) => normalize(h) === 'year');
  const provinceColIndex = headers.findIndex((h) => normalize(h) === 'province');

  return {
    headers,
    rows,
    programColIndex,
    yearColIndex,
    provinceColIndex,
  };
}

export function filterRowsByPrograms(
  dataset: PulseDataset,
  programMatches?: string[]
): string[][] {
  if (!programMatches || programMatches.length === 0 || dataset.programColIndex < 0) {
    return dataset.rows;
  }

  const targets = programMatches.map((p) => p.trim().toLowerCase());
  return dataset.rows.filter((row) => {
    const val = (row[dataset.programColIndex] ?? '').trim().toLowerCase();
    return targets.some((target) => val === target || val.includes(target));
  });
}
