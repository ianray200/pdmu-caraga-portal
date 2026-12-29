import { NextResponse } from 'next/server';
import zlib from 'zlib';

const LRBI_TRACKER_FILE_ID = (
  process.env.PDMU_LRBI_SHEET_ID || '1MV4vbhVKaEytSTU06qPLPtVWuhLVXI6i'
).trim();

const FALLBACK_PUBLISHED_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSgi-qqDrdgHQWy7zhHMSaIupvX3M3JJW6f4lsy_c-Y73hQm8frROcBEtQyoJCDnw/pub?output=csv';

const PROVINCE_TAB_ORDER = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Dinagat Islands',
  'Surigao del Norte',
  'Surigao del Sur',
] as const;

export type RoadClassification =
  | 'Provincial Road'
  | 'City Road'
  | 'Municipal Road'
  | 'Barangay Road';

export interface LrbiApiRow {
  province: string;
  classification: RoadClassification;
  municipality: string;
  enrolledKm: number;
  enrolledDisplay: string;
  targetKm: number;
  targetDisplay: string;
  compliancePercent: number;
  complianceDisplay: string;
  rawCompliance: string;
  remarks: string;
  batchTrained: string;
  cells: string[];
}

export interface LrbiProvincePayload {
  province: string;
  exportTitle: string;
  latestDateLabel: string;
  headers: string[];
  keyColIndices: {
    classification: number;
    municipality: number;
    enrolled: number;
    target: number;
    compliance: number;
  };
  rows: LrbiApiRow[];
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCharCode(parseInt(dec, 10))
    );
}

function unzipEntries(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);

  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid XLSX archive (missing EOCD).');
  }

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  let cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < entryCount; i++) {
    if (cdOffset + 46 > buffer.length) break;
    if (buffer.readUInt32LE(cdOffset) !== 0x02014b50) break;

    const compressionMethod = buffer.readUInt16LE(cdOffset + 10);
    const compressedSize = buffer.readUInt32LE(cdOffset + 20);
    const fileNameLen = buffer.readUInt16LE(cdOffset + 28);
    const extraLen = buffer.readUInt16LE(cdOffset + 30);
    const commentLen = buffer.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buffer.readUInt32LE(cdOffset + 42);

    const fileName = buffer
      .subarray(cdOffset + 46, cdOffset + 46 + fileNameLen)
      .toString('utf8');

    cdOffset += 46 + fileNameLen + extraLen + commentLen;

    if (
      localHeaderOffset + 30 <= buffer.length &&
      buffer.readUInt32LE(localHeaderOffset) === 0x04034b50
    ) {
      const localFnLen = buffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localFnLen + localExtraLen;
      const compressedData = buffer.subarray(
        dataStart,
        dataStart + compressedSize
      );

      if (compressionMethod === 0) {
        entries.set(fileName, compressedData);
      } else if (compressionMethod === 8) {
        try {
          entries.set(fileName, zlib.inflateRawSync(compressedData));
        } catch {
          // Skip unreadable entry
        }
      }
    }
  }

  return entries;
}

function getAttr(tagAttrs: string, attrName: string): string {
  const regex = new RegExp(`\\b${attrName}="([^"]*)"`, 'i');
  const match = tagAttrs.match(regex);
  return match ? decodeXmlEntities(match[1]) : '';
}

function colLettersToIndex(letters: string): number {
  let result = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    result = result * 26 + (upper.charCodeAt(i) - 64);
  }
  return Math.max(0, result - 1);
}

function parsePercentStyleIndices(stylesXml: string): Set<number> {
  const percentNumFmtIds = new Set<number>([9, 10]);

  const numFmtRegex = /<numFmt\b([^>]*?)\/?>/g;
  let nfMatch: RegExpExecArray | null;
  while ((nfMatch = numFmtRegex.exec(stylesXml)) !== null) {
    const attrs = nfMatch[1];
    const id = parseInt(getAttr(attrs, 'numFmtId'), 10);
    const code = getAttr(attrs, 'formatCode');
    if (Number.isFinite(id) && /%/.test(code.replace(/\\./g, ''))) {
      percentNumFmtIds.add(id);
    }
  }

  const percentStyles = new Set<number>();
  const cellXfsMatch = stylesXml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
  if (!cellXfsMatch) return percentStyles;

  const xfRegex = /<xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/xf>)/g;
  let xfMatch: RegExpExecArray | null;
  let idx = 0;
  while ((xfMatch = xfRegex.exec(cellXfsMatch[1])) !== null) {
    const numFmtId = parseInt(getAttr(xfMatch[1], 'numFmtId'), 10);
    if (Number.isFinite(numFmtId) && percentNumFmtIds.has(numFmtId)) {
      percentStyles.add(idx);
    }
    idx++;
  }

  return percentStyles;
}

function parseSharedStrings(sharedXml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(sharedXml)) !== null) {
    const inner = siMatch[1];
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tMatch: RegExpExecArray | null;
    let combined = '';
    while ((tMatch = tRegex.exec(inner)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function parseWorksheetXml(
  sheetXml: string,
  sharedStrings: string[],
  percentStyles: Set<number>
): string[][] {
  const rows: string[][] = [];
  const rowRegex = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowBody = rowMatch[2] || '';
    if (!rowBody) continue;

    const currentRow: string[] = [];
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;
    let fallbackCol = 0;

    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1];
      const cellBody = cellMatch[2] || '';
      const ref = getAttr(attrs, 'r');
      const colLettersMatch = ref.match(/^([A-Z]+)/i);
      const colIdx = colLettersMatch
        ? colLettersToIndex(colLettersMatch[1])
        : fallbackCol;
      fallbackCol = colIdx + 1;

      while (currentRow.length <= colIdx) {
        currentRow.push('');
      }

      if (!cellBody) continue;

      const cellType = getAttr(attrs, 't');
      const styleIdx = parseInt(getAttr(attrs, 's'), 10);

      if (cellType === 'inlineStr') {
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        let text = '';
        while ((tMatch = tRegex.exec(cellBody)) !== null) {
          text += decodeXmlEntities(tMatch[1]);
        }
        currentRow[colIdx] = text.trim();
        continue;
      }

      const vMatch = cellBody.match(/<v>([\s\S]*?)<\/v>/);
      if (!vMatch) continue;
      const rawVal = vMatch[1];

      if (cellType === 's') {
        const strIdx = parseInt(rawVal, 10);
        currentRow[colIdx] = (sharedStrings[strIdx] || '').trim();
      } else if (cellType === 'e' || cellType === 'str') {
        currentRow[colIdx] = decodeXmlEntities(rawVal).trim();
      } else if (cellType === 'b') {
        currentRow[colIdx] = rawVal === '1' ? 'TRUE' : 'FALSE';
      } else {
        const num = Number(rawVal);
        if (Number.isFinite(num)) {
          if (Number.isFinite(styleIdx) && percentStyles.has(styleIdx)) {
            currentRow[colIdx] = `${(num * 100).toFixed(2)}%`;
          } else {
            currentRow[colIdx] = String(Number(num.toFixed(6)));
          }
        } else {
          currentRow[colIdx] = decodeXmlEntities(rawVal).trim();
        }
      }
    }

    if (currentRow.some((c) => c.trim().length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function parseXlsxSheets(buffer: Buffer): Map<string, string[][]> {
  const entries = unzipEntries(buffer);
  const workbookXml = entries.get('xl/workbook.xml')?.toString('utf8') || '';
  const relsXml =
    entries.get('xl/_rels/workbook.xml.rels')?.toString('utf8') || '';
  const sharedXml =
    entries.get('xl/sharedStrings.xml')?.toString('utf8') || '';
  const stylesXml = entries.get('xl/styles.xml')?.toString('utf8') || '';

  const sharedStrings = sharedXml ? parseSharedStrings(sharedXml) : [];
  const percentStyles = stylesXml
    ? parsePercentStyleIndices(stylesXml)
    : new Set<number>([9, 10]);

  const relMap = new Map<string, string>();
  const relRegex = /<Relationship\b([^>]*?)\/?>/g;
  let relMatch: RegExpExecArray | null;
  while ((relMatch = relRegex.exec(relsXml)) !== null) {
    const id = getAttr(relMatch[1], 'Id');
    let target = getAttr(relMatch[1], 'Target');
    if (id && target) {
      target = target.replace(/^\/+/, '');
      if (!target.startsWith('xl/')) {
        target = `xl/${target}`;
      }
      relMap.set(id, target);
    }
  }

  const sheets = new Map<string, string[][]>();
  const sheetRegex = /<sheet\b([^>]*?)\/?>/g;
  let sheetMatch: RegExpExecArray | null;
  while ((sheetMatch = sheetRegex.exec(workbookXml)) !== null) {
    const attrs = sheetMatch[1];
    const name = getAttr(attrs, 'name').trim();
    const rId = getAttr(attrs, 'r:id') || getAttr(attrs, 'id');
    const targetPath = relMap.get(rId);
    if (!name || !targetPath) continue;

    const sheetBuf = entries.get(targetPath);
    if (!sheetBuf) continue;
    const rows = parseWorksheetXml(
      sheetBuf.toString('utf8'),
      sharedStrings,
      percentStyles
    );
    sheets.set(name, rows);
  }

  return sheets;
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

function canonicalProvinceName(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('agusan del norte')) return 'Agusan del Norte';
  if (lower.includes('agusan del sur')) return 'Agusan del Sur';
  if (lower.includes('dinagat')) return 'Dinagat Islands';
  if (lower.includes('surigao del norte')) return 'Surigao del Norte';
  if (lower.includes('surigao del sur')) return 'Surigao del Sur';
  return raw.trim();
}

function getExportTitleForProvince(province: string): string {
  if (province === 'Agusan del Norte') {
    return 'AGUSAN DEL NORTE & BUTUAN CITY';
  }
  return province.toUpperCase();
}

function normalizeClassification(raw: string): RoadClassification | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes('provincial')) return 'Provincial Road';
  if (lower.includes('city')) return 'City Road';
  if (lower.includes('municipal')) return 'Municipal Road';
  if (lower.includes('barangay') || lower.includes('brgy')) {
    return 'Barangay Road';
  }
  return null;
}

function parseNumeric(raw: string): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (trimmed.startsWith('#')) return 0;
  const cleaned = trimmed.replace(/,/g, '').replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatEnrolledKmDisplay(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return 'No Inventory Enrolled';
  return km.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  });
}

function resolveCompliancePercent(
  rawCell: string,
  enrolledKm: number,
  targetKm: number
): number {
  const trimmed = (rawCell || '').trim();
  const upper = trimmed.toUpperCase();

  // Explicit rule: #DIV/0! or any formula error automatically becomes 0.00%
  if (
    upper.includes('#DIV') ||
    upper.includes('#VALUE') ||
    upper.includes('#REF') ||
    upper.includes('#N/A') ||
    upper.includes('#NAME') ||
    upper.includes('ERR')
  ) {
    return 0;
  }

  if (trimmed.includes('%')) {
    const parsed = parseFloat(trimmed.replace(/,/g, '').replace('%', '').trim());
    if (Number.isFinite(parsed)) {
      // Explicit rule: any rating exceeding 100% automatically caps at 100.00%
      return Math.min(100, Math.max(0, Number(parsed.toFixed(2))));
    }
  } else if (trimmed) {
    const parsed = parseFloat(trimmed.replace(/,/g, ''));
    if (Number.isFinite(parsed)) {
      const asPercent =
        targetKm > 0 && Math.abs(parsed - enrolledKm / targetKm) < 0.05
          ? parsed * 100
          : parsed <= 10
          ? parsed * 100
          : parsed;
      return Math.min(100, Math.max(0, Number(asPercent.toFixed(2))));
    }
  }

  if (targetKm > 0 && enrolledKm > 0) {
    const computed = (enrolledKm / targetKm) * 100;
    return Math.min(100, Math.max(0, Number(computed.toFixed(2))));
  }

  return 0;
}

function extractDateLabelFromHeader(header: string): string {
  const match = header.match(
    /(?:as\s+of|as)\s+([A-Za-z]+\s+\d{1,2},?\s*\d{4})/i
  );
  if (match && match[1]) {
    return match[1].replace(/\s+/g, ' ').trim();
  }
  return new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function buildProvincePayload(
  rawProvinceName: string,
  rawRows: string[][]
): LrbiProvincePayload {
  const province = canonicalProvinceName(rawProvinceName);
  const maxCols = rawRows.reduce((m, r) => Math.max(m, r.length), 0);

  let headerRowIdx = rawRows.findIndex((r) =>
    r.some((c) => {
      const lower = (c || '').toLowerCase();
      return (
        lower.includes('road classification') ||
        lower.includes('city/ municipality') ||
        lower.includes('city/municipality')
      );
    })
  );
  if (headerRowIdx === -1) {
    headerRowIdx = rawRows.length > 1 ? 1 : 0;
  }

  const topBannerRow = headerRowIdx > 0 ? rawRows[headerRowIdx - 1] || [] : [];
  const subHeaderRow = rawRows[headerRowIdx] || [];
  const dataRows = rawRows.slice(headerRowIdx + 1);

  const headers = Array.from({ length: maxCols }, (_, idx) => {
    const sub = (subHeaderRow[idx] || '').trim();
    const top = (topBannerRow[idx] || '').trim();
    if (sub) return sub;
    if (top && !top.toLowerCase().includes('region xiii')) return top;
    return `Column ${idx + 1}`;
  });

  const classificationColIdx = Math.max(
    0,
    headers.findIndex((h) => h.toLowerCase().includes('road classification'))
  );

  const municipalityColIdx = Math.max(
    1,
    headers.findIndex((h) => {
      const lower = h.toLowerCase();
      return (
        lower.includes('city/ municipality') ||
        lower.includes('city/municipality') ||
        lower.includes('municipality')
      );
    })
  );

  // Pick the LAST "Total Overall Length Enrolled" column whose values are NOT target percentages (fixes ADN Col 31 typo header)
  let enrolledColIdx = -1;
  for (let c = headers.length - 1; c >= 0; c--) {
    const lower = (headers[c] || '').toLowerCase();
    if (!lower.includes('total overall length enrolled')) continue;

    const sampleVals = dataRows
      .slice(0, 12)
      .map((r) => (r[c] || '').trim())
      .filter(Boolean);
    const looksLikePercentCol =
      sampleVals.length > 0 &&
      sampleVals.every((v) => v.includes('%'));

    if (!looksLikePercentCol) {
      enrolledColIdx = c;
      break;
    }
  }

  // Fallback if no header matched
  if (enrolledColIdx === -1) {
    for (let c = headers.length - 1; c >= 0; c--) {
      if ((headers[c] || '').toLowerCase().includes('overall length')) {
        enrolledColIdx = c;
        break;
      }
    }
  }

  // Target Road Length (Km)
  let targetColIdx = -1;
  for (let c = headers.length - 1; c >= 0; c--) {
    const lower = (headers[c] || '').toLowerCase();
    if (lower.includes('target road length (km)')) {
      targetColIdx = c;
      break;
    }
  }
  if (targetColIdx === -1) {
    for (let c = headers.length - 1; c >= 0; c--) {
      const lower = (headers[c] || '').toLowerCase();
      if (lower.includes('target road length') && !lower.includes('%')) {
        targetColIdx = c;
        break;
      }
    }
  }

  const remarksColIdx = headers.findIndex((h) =>
    h.toLowerCase().includes('remarks')
  );
  const batchColIdx = headers.findIndex((h) =>
    h.toLowerCase().includes('batch trained')
  );

  // Detect the Compliance Rating column (located after BATCH TRAINED / targetColIdx)
  let complianceColIdx = -1;
  const searchStart = Math.max(batchColIdx + 1, targetColIdx + 1, enrolledColIdx + 1);
  for (let c = searchStart; c < maxCols; c++) {
    let matches = 0;
    let totalChecked = 0;
    for (const r of dataRows) {
      const muni = (r[municipalityColIdx] || '').trim();
      if (!muni) continue;
      totalChecked++;
      const v = (r[c] || '').trim();
      if (v.includes('%') || v.toUpperCase().includes('#DIV')) {
        matches++;
      }
    }
    if (totalChecked > 0 && matches >= Math.max(1, Math.floor(totalChecked * 0.4))) {
      complianceColIdx = c;
      break;
    }
  }

  if (complianceColIdx !== -1 && headers[complianceColIdx].startsWith('Column ')) {
    headers[complianceColIdx] = 'Compliance Rating';
  }

  let currentClassification: RoadClassification = 'Provincial Road';
  const rows: LrbiApiRow[] = [];

  for (const rawRow of dataRows) {
    const cells = Array.from({ length: maxCols }, (_, idx) =>
      (rawRow[idx] || '').trim()
    );

    const firstCellLower = (cells[0] || '').toLowerCase();
    if (
      firstCellLower.startsWith('note:') ||
      firstCellLower.startsWith('total') ||
      firstCellLower.startsWith('grand total') ||
      firstCellLower.startsWith('source:')
    ) {
      continue;
    }

    const detectedClass = normalizeClassification(cells[classificationColIdx] || '');
    if (detectedClass) {
      currentClassification = detectedClass;
    }

    const municipality = (cells[municipalityColIdx] || '').trim();
    if (!municipality) continue;

    const enrolledRaw = enrolledColIdx >= 0 ? cells[enrolledColIdx] || '' : '';
    const targetRaw = targetColIdx >= 0 ? cells[targetColIdx] || '' : '';
    const rawCompliance =
      complianceColIdx >= 0 ? cells[complianceColIdx] || '' : '';

    const enrolledKm = parseNumeric(enrolledRaw);
    const targetKm = parseNumeric(targetRaw);
    const compliancePercent = resolveCompliancePercent(
      rawCompliance,
      enrolledKm,
      targetKm
    );
    const complianceDisplay = `${compliancePercent.toFixed(2)}%`;

    // Also normalize the compliance cell in `cells` so the raw table never shows #DIV/0! or >100%
    if (complianceColIdx >= 0) {
      cells[complianceColIdx] = complianceDisplay;
    }

    rows.push({
      province,
      classification: currentClassification,
      municipality,
      enrolledKm,
      enrolledDisplay: formatEnrolledKmDisplay(enrolledKm),
      targetKm,
      targetDisplay: targetKm.toLocaleString('en-US', {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
      }),
      compliancePercent,
      complianceDisplay,
      rawCompliance,
      remarks: remarksColIdx >= 0 ? cells[remarksColIdx] || '' : '',
      batchTrained: batchColIdx >= 0 ? cells[batchColIdx] || '' : '',
      cells,
    });
  }

  const latestDateLabel =
    enrolledColIdx >= 0
      ? extractDateLabelFromHeader(headers[enrolledColIdx] || '')
      : extractDateLabelFromHeader('');

  return {
    province,
    exportTitle: getExportTitleForProvince(province),
    latestDateLabel,
    headers,
    keyColIndices: {
      classification: classificationColIdx,
      municipality: municipalityColIdx,
      enrolled: enrolledColIdx,
      target: targetColIdx,
      compliance: complianceColIdx,
    },
    rows,
  };
}

export async function GET() {
  const syncedAt = new Date().toISOString();

  // Method 1: Fetch all 5 provincial tabs directly from the Drive/Sheets XLSX export (single fast request)
  try {
    const xlsxUrl = `https://docs.google.com/spreadsheets/d/${LRBI_TRACKER_FILE_ID}/export?format=xlsx&_t=${Date.now()}`;
    const res = await fetch(xlsxUrl, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });

    if (res.ok) {
      const arrayBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrayBuf);

      // Verify ZIP magic bytes ("PK")
      if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b) {
        const sheetsMap = parseXlsxSheets(buf);
        const provinces: LrbiProvincePayload[] = [];

        for (const tabName of PROVINCE_TAB_ORDER) {
          const matchingKey = Array.from(sheetsMap.keys()).find(
            (k) => canonicalProvinceName(k) === tabName
          );
          if (!matchingKey) continue;
          const sheetRows = sheetsMap.get(matchingKey);
          if (sheetRows && sheetRows.length > 0) {
            provinces.push(buildProvincePayload(tabName, sheetRows));
          }
        }

        if (provinces.length > 0) {
          return NextResponse.json(
            {
              ok: true,
              source: 'google_drive_xlsx',
              syncedAt,
              provinces,
            },
            { status: 200, headers: NO_STORE_HEADERS }
          );
        }
      }
    }
  } catch {
    // Fall through to Method 2
  }

  // Method 2: Fetch each tab via Google Sheets gviz CSV endpoint
  try {
    const gvizResults = await Promise.all(
      PROVINCE_TAB_ORDER.map(async (tabName) => {
        const gvizUrl = `https://docs.google.com/spreadsheets/d/${LRBI_TRACKER_FILE_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
          tabName
        )}&_t=${Date.now()}`;
        const res = await fetch(gvizUrl, {
          method: 'GET',
          cache: 'no-store',
          redirect: 'follow',
        });
        if (!res.ok) return null;
        const text = await res.text();
        if (!text || text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
          return null;
        }
        const parsedRows = parseCsvRows(text);
        if (parsedRows.length < 2) return null;
        return buildProvincePayload(tabName, parsedRows);
      })
    );

    const validProvinces = gvizResults.filter(
      (p): p is LrbiProvincePayload => p !== null && p.rows.length > 0
    );

    if (validProvinces.length > 0) {
      return NextResponse.json(
        {
          ok: true,
          source: 'google_sheets_gviz',
          syncedAt,
          provinces: validProvinces,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }
  } catch {
    // Fall through to Method 3
  }

  // Method 3: Legacy published CSV fallback
  try {
    const fallbackRes = await fetch(
      `${FALLBACK_PUBLISHED_CSV_URL}&_t=${Date.now()}`,
      { cache: 'no-store' }
    );
    if (fallbackRes.ok) {
      const csvText = await fallbackRes.text();
      const parsedRows = parseCsvRows(csvText);
      const adn = buildProvincePayload('Agusan del Norte', parsedRows);
      return NextResponse.json(
        {
          ok: true,
          source: 'fallback_csv',
          syncedAt,
          provinces: [adn],
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }
  } catch {
    // Handled below
  }

  return NextResponse.json(
    {
      ok: false,
      error:
        'Unable to read the LRBI Compliance Tracker. Verify the Google Drive file is shared as "Anyone with the link (Viewer)".',
      syncedAt,
      provinces: [],
    },
    { status: 502, headers: NO_STORE_HEADERS }
  );
}
