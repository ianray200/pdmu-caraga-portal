'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

const IA_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSzbruwwYkkUFJ8SYzgehDZ38wqQ9-x8oXFymrbBWQCMcAUuOznV6P8fuUOt5rFAQ/pub?gid=1303941226&single=true&output=csv';

const PAGE_SIZE = 15;

const DILG_LOGO_PATHS = [
  '/logo/dilg-logo.png',
  '/logo/dilg-logo.webp',
  '/dilg-logo.png',
];

const PDMU_LOGO_PATHS = [
  '/logo/pdmu-logo.png',
  '/logo/pdmu-logo.webp',
  '/pdmu-logo.png',
];

interface IaRecord {
  id: string;
  province: string;
  lgu: string;
  checkedCount: number;
  totalChecks: number;
  lackingCount: number;
  ratingPercent: number;
  hasSubmission: boolean;
  docStatuses: Array<{
    label: string;
    checked: boolean;
    rawValue?: string;
  }>;
}

const KNOWN_PROVINCES = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Butuan City',
  'Surigao del Norte',
  'Surigao del Sur',
  'Dinagat Islands',
];

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function cleanCellText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function formatProvinceOptionLabel(prov: string): string {
  if (prov === 'Dinagat Islands') return 'Province of Dinagat Islands';
  return prov;
}

function isButuanCity(raw: string): boolean {
  const cleaned = cleanCellText(raw);
  if (!cleaned) return false;
  const k = normalizeKey(cleaned);
  return (
    k === 'butuan' ||
    k === 'butuan city' ||
    k === 'city of butuan' ||
    k === 'huc butuan' ||
    k.includes('butuan city') ||
    k.includes('city of butuan')
  );
}

function matchKnownProvince(raw: string): string | null {
  const cleaned = cleanCellText(raw);
  if (!cleaned) return null;
  const k = normalizeKey(cleaned);

  if (k === 'adn' || k.includes('agusan del norte')) return 'Agusan del Norte';
  if (k === 'ads' || k.includes('agusan del sur')) return 'Agusan del Sur';
  if (k === 'sdn' || k.includes('surigao del norte')) return 'Surigao del Norte';
  if (k === 'sds' || k.includes('surigao del sur')) return 'Surigao del Sur';
  if (k === 'pdi' || k.includes('dinagat')) return 'Dinagat Islands';

  return null;
}

function isProvinceSummaryRowName(raw: string): boolean {
  const k = normalizeKey(cleanCellText(raw));
  return (
    k === 'agusan del norte' ||
    k === 'agusan del sur' ||
    k === 'surigao del norte' ||
    k === 'surigao del sur' ||
    k === 'dinagat islands' ||
    k === 'province of dinagat islands' ||
    k === 'adn' ||
    k === 'ads' ||
    k === 'sdn' ||
    k === 'sds' ||
    k === 'pdi'
  );
}

function isSummaryOrRateRowName(raw: string): boolean {
  const lower = cleanCellText(raw).toLowerCase();
  return (
    lower === 'rate' ||
    lower === 'average' ||
    lower === 'avg' ||
    lower.startsWith('average') ||
    lower.startsWith('total') ||
    lower.startsWith('total submission') ||
    lower.startsWith('grand total') ||
    lower.startsWith('summary') ||
    lower.startsWith('legend')
  );
}

function toProperProvinceName(raw: string): string {
  const cleaned = cleanCellText(raw);
  if (isButuanCity(cleaned)) return 'Butuan City';
  return matchKnownProvince(cleaned) || cleaned;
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

function isCheckedCell(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  if (!v) return false;
  if (
    v === 'false' ||
    v === 'no' ||
    v === 'n' ||
    v === '0' ||
    v === '☐' ||
    v === 'unchecked' ||
    v === 'none' ||
    v === 'n/a' ||
    v === 'na' ||
    v === '-'
  ) {
    return false;
  }
  return (
    v === '1' ||
    v === 'true' ||
    v === 'yes' ||
    v === 'y' ||
    v === '✓' ||
    v === '✔' ||
    v === '☑' ||
    v === 'checked' ||
    v === 'submitted' ||
    v === 'complied' ||
    v === 'completed' ||
    v === 'organized' ||
    v === 'convened' ||
    v === 'active'
  );
}

function isChecklistHeaderCell(normHeader: string): boolean {
  if (!normHeader) return false;
  if (
    normHeader.startsWith('link ') ||
    normHeader.includes(' link ') ||
    normHeader.endsWith(' link') ||
    normHeader === 'documents and other forms required' ||
    normHeader === 'infrastructure audit implementation' ||
    normHeader === 'province' ||
    normHeader === 'municipality' ||
    normHeader === 'city municipality' ||
    normHeader === 'lgu' ||
    normHeader === 'rating' ||
    normHeader === 'percent' ||
    normHeader === '%' ||
    normHeader === 'remarks' ||
    normHeader === 'notes' ||
    normHeader === 'date' ||
    normHeader === 'timestamp'
  ) {
    return false;
  }

  return (
    normHeader.includes('inventory of lgus') ||
    normHeader.includes('executive order') ||
    normHeader.includes('work plan') ||
    /^form\s*\d*[a-z0-9]*$/i.test(normHeader.trim()) ||
    normHeader.includes('infra audit') ||
    normHeader.includes('checklist') ||
    normHeader.includes('report') ||
    normHeader.includes('certification') ||
    normHeader.includes('resolution')
  );
}

function mapCsvToIaRecords(csvText: string): IaRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  let checklistHeaderRowIndex = -1;
  let lguColIndex = -1;
  let provinceColIndex = -1;
  let ratingColIndex = -1;

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const norm = rows[i].map((c) => normalizeKey(c));

    if (provinceColIndex === -1) {
      const foundProv = norm.findIndex(
        (c) => c === 'province' || c.includes('province name')
      );
      if (foundProv !== -1) provinceColIndex = foundProv;
    }

    if (lguColIndex === -1) {
      const foundLgu = norm.findIndex(
        (c) =>
          c.includes('province city') ||
          c.includes('city municipality') ||
          c.includes('municipality') ||
          c.includes('lgu') ||
          c === 'city' ||
          c === 'lgu name'
      );
      if (foundLgu !== -1) lguColIndex = foundLgu;
    }

    if (ratingColIndex === -1) {
      const foundRating = norm.findIndex(
        (c) => c.includes('rating') || c.includes('percent') || c === '%'
      );
      if (foundRating !== -1) ratingColIndex = foundRating;
    }

    const checklistMatches = norm.filter((c) => isChecklistHeaderCell(c)).length;
    if (checklistMatches >= 2 && checklistHeaderRowIndex === -1) {
      checklistHeaderRowIndex = i;
    }
  }

  if (lguColIndex === -1) {
    lguColIndex = provinceColIndex !== -1 ? provinceColIndex : 0;
  }

  if (checklistHeaderRowIndex === -1) {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const norm = rows[i].map((c) => normalizeKey(c));
      if (
        norm.some(
          (c) =>
            c.includes('province city') ||
            c.includes('city municipality') ||
            c.includes('municipality') ||
            c.includes('lgu') ||
            c === 'city' ||
            c === 'lgu name'
        )
      ) {
        checklistHeaderRowIndex = i;
        break;
      }
    }
  }

  if (checklistHeaderRowIndex === -1) {
    checklistHeaderRowIndex = 0;
  }

  const headerRow = rows[checklistHeaderRowIndex] || [];

  let form2bColIndex = -1;
  for (let col = 0; col < headerRow.length; col++) {
    const hKey = normalizeKey(cleanCellText(headerRow[col] || ''));
    if (hKey === 'form 2b' || hKey === 'form2b') {
      form2bColIndex = col;
      break;
    }
  }

  const candidateCols: number[] = [];
  for (let col = 0; col < headerRow.length; col++) {
    if (form2bColIndex !== -1 && col > form2bColIndex) {
      break;
    }
    if (col === lguColIndex || col === provinceColIndex || col === ratingColIndex) {
      continue;
    }
    const h = cleanCellText(headerRow[col] || '');
    const hKey = normalizeKey(h);
    if (
      !h ||
      hKey.startsWith('link ') ||
      hKey.includes(' link ') ||
      hKey.endsWith(' link') ||
      hKey === 'remarks' ||
      hKey === 'notes' ||
      hKey === 'date' ||
      hKey === 'timestamp' ||
      hKey === 'documents and other forms required' ||
      hKey === 'infrastructure audit implementation'
    ) {
      continue;
    }
    if (col > lguColIndex || isChecklistHeaderCell(hKey)) {
      candidateCols.push(col);
    }
  }

  const itemLabels = candidateCols.map((col, idx) => {
    const cleaned = cleanCellText(headerRow[col] || '');
    return cleaned || `Audit Requirement ${idx + 1}`;
  });

  let currentProvince = 'Agusan del Norte';
  const results: IaRecord[] = [];

  for (let r = checklistHeaderRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];

    if (provinceColIndex !== -1 && provinceColIndex !== lguColIndex) {
      const provVal = cleanCellText(row[provinceColIndex] || '');
      if (provVal && !isButuanCity(provVal)) {
        currentProvince = toProperProvinceName(provVal);
      }
    }

    const nameCell = cleanCellText(row[lguColIndex] || '');
    if (!nameCell) continue;

    if (isSummaryOrRateRowName(nameCell)) {
      continue;
    }

    if (isProvinceSummaryRowName(nameCell)) {
      const matchedProv = matchKnownProvince(nameCell);
      if (matchedProv) {
        currentProvince = matchedProv;
      }
      continue;
    }

    const otherCellsText = row
      .filter((_, idx) => idx !== lguColIndex)
      .join('')
      .trim();

    const isAllCapsSectionHeader =
      nameCell === nameCell.toUpperCase() &&
      !isButuanCity(nameCell) &&
      !nameCell.toLowerCase().includes('plgu') &&
      !nameCell.toLowerCase().includes('city') &&
      !nameCell.toLowerCase().includes('municipality') &&
      otherCellsText.length === 0;

    if (isAllCapsSectionHeader) {
      currentProvince = toProperProvinceName(nameCell);
      continue;
    }

    const isButuanRow =
      isButuanCity(nameCell) ||
      (provinceColIndex !== -1 && isButuanCity(row[provinceColIndex] || ''));
    const recordProvince = isButuanRow ? 'Butuan City' : currentProvince;

    const docStatuses: Array<{
      label: string;
      checked: boolean;
      rawValue?: string;
    }> = [];
    let checkedCount = 0;

    for (let i = 0; i < candidateCols.length; i++) {
      const col = candidateCols[i];
      const cellVal = cleanCellText(row[col] || '');
      const checked = isCheckedCell(cellVal);
      if (checked) checkedCount++;
      docStatuses.push({
        label: itemLabels[i] || `Audit Requirement ${i + 1}`,
        checked,
        rawValue: cellVal || undefined,
      });
    }

    const totalChecks = Math.max(docStatuses.length, 1);
    const lackingCount = Math.max(0, totalChecks - checkedCount);

    const computedPercent = Number(((checkedCount / totalChecks) * 100).toFixed(2));
    const hasSubmission = checkedCount > 0;

    results.push({
      id: `${normalizeKey(recordProvince)}-${normalizeKey(nameCell)}-${r}`,
      province: recordProvince,
      lgu: nameCell,
      checkedCount,
      totalChecks,
      lackingCount,
      ratingPercent: computedPercent,
      hasSubmission,
      docStatuses,
    });
  }

  return results;
}

function formatAsOfDate(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

async function loadFirstAvailableImage(
  paths: string[]
): Promise<HTMLImageElement | null> {
  for (const src of paths) {
    const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    if (loaded) return loaded;
  }
  return null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPortalBannerHeader(
  ctx: CanvasRenderingContext2D,
  params: {
    width: number;
    badgeText: string;
    mainTitle: string;
    subtitleText: string;
    ratingPercent: number;
    metricSummary: string;
    dilgImg: HTMLImageElement | null;
    pdmuImg: HTMLImageElement | null;
  }
) {
  const {
    width,
    badgeText,
    mainTitle,
    subtitleText,
    ratingPercent,
    metricSummary,
    dilgImg,
    pdmuImg,
  } = params;

  const bannerH = 196;

  ctx.fillStyle = '#061534';
  ctx.fillRect(0, 0, width, bannerH);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, bannerH - 6, width, 6);

  const logoSize = 84;
  const logoY = 54;

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, 48, logoY, logoSize, logoSize, 16);
  ctx.fill();
  if (dilgImg) {
    ctx.drawImage(dilgImg, 54, logoY + 6, logoSize - 12, logoSize - 12);
  } else {
    ctx.fillStyle = '#061534';
    ctx.font = '900 18px sans-serif';
    ctx.fillText('DILG', 66, logoY + 48);
  }

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, 146, logoY, logoSize, logoSize, 16);
  ctx.fill();
  if (pdmuImg) {
    ctx.drawImage(pdmuImg, 152, logoY + 6, logoSize - 12, logoSize - 12);
  } else {
    ctx.fillStyle = '#061534';
    ctx.font = '900 18px sans-serif';
    ctx.fillText('PDMU', 162, logoY + 48);
  }

  ctx.fillStyle = '#f59e0b';
  drawRoundedRect(ctx, 254, 42, 370, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#061534';
  ctx.font = '800 13px sans-serif';
  ctx.fillText(badgeText.toUpperCase(), 270, 62);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px sans-serif';
  ctx.fillText(mainTitle, 254, 118);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 19px sans-serif';
  ctx.fillText(subtitleText, 254, 152);

  const statW = 330;
  const statH = 116;
  const statX = width - statW - 48;
  const statY = 38;

  ctx.fillStyle = '#0f2554';
  drawRoundedRect(ctx, statX, statY, statW, statH, 16);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 13px sans-serif';
  ctx.fillText('COMPLIANCE RATING', statX + 22, statY + 30);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px sans-serif';
  ctx.fillText(`${ratingPercent.toFixed(2)}%`, statX + 22, statY + 72);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 15px sans-serif';
  ctx.fillText(metricSummary, statX + 22, statY + 100);
}

function drawCheckBadge(
  ctx: CanvasRenderingContext2D,
  checked: boolean,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.fillStyle = checked ? '#ecfdf5' : '#fff1f2';
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.fill();

  ctx.strokeStyle = checked ? '#10b981' : '#f43f5e';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = checked ? '#047857' : '#be123c';
  ctx.font = '800 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(checked ? '✓' : '✕', x + w / 2, y + h / 2 + 6);
  ctx.textAlign = 'left';
}

async function exportSingleIaLguPng(record: IaRecord) {
  const [dilgImg, pdmuImg] = await Promise.all([
    loadFirstAvailableImage(DILG_LOGO_PATHS),
    loadFirstAvailableImage(PDMU_LOGO_PATHS),
  ]);

  const itemCount = record.docStatuses.length;
  const cols = 2;
  const rows = Math.max(1, Math.ceil(itemCount / cols));
  const itemH = 74;
  const gapY = 14;
  const gridTop = 316;
  const height = Math.max(960, gridTop + rows * (itemH + gapY) + 72);
  const width = 1600;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, width, height);

  drawPortalBannerHeader(ctx, {
    width,
    badgeText: 'DILG Caraga • Infrastructure Audit Scorecard',
    mainTitle: record.lgu,
    subtitleText: `${formatProvinceOptionLabel(record.province)} • As of ${formatAsOfDate()}`,
    ratingPercent: record.ratingPercent,
    metricSummary: `${record.checkedCount} / ${record.totalChecks} Checked • ${record.lackingCount} Lacking`,
    dilgImg,
    pdmuImg,
  });

  const cardX = 48;
  const cardY = 224;
  const cardW = width - 96;
  const cardH = height - cardY - 44;

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#061534';
  ctx.font = '800 22px sans-serif';
  ctx.fillText('Infrastructure Audit Checklist Breakdown', cardX + 28, cardY + 42);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px sans-serif';
  ctx.fillText(
    'Green (✓) = Complied / Checked   •   Red (✕) = Lacking / For Submission',
    cardX + 28,
    cardY + 68
  );

  const gapX = 20;
  const gridX = cardX + 28;
  const itemW = (cardW - 56 - gapX) / cols;

  record.docStatuses.forEach((doc, idx) => {
    const colIdx = idx % cols;
    const rowIdx = Math.floor(idx / cols);
    const ix = gridX + colIdx * (itemW + gapX);
    const iy = gridTop + rowIdx * (itemH + gapY);

    ctx.fillStyle = doc.checked ? '#f0fdf4' : '#fff5f5';
    drawRoundedRect(ctx, ix, iy, itemW, itemH, 12);
    ctx.fill();

    ctx.strokeStyle = doc.checked ? '#bbf7d0' : '#fecdd3';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 16px sans-serif';
    const labelText =
      doc.label.length > 52 ? `${doc.label.slice(0, 51)}…` : doc.label;
    ctx.fillText(labelText, ix + 18, iy + 32);

    ctx.fillStyle = doc.checked ? '#15803d' : '#b91c1c';
    ctx.font = '800 12px sans-serif';
    ctx.fillText(
      doc.checked ? 'STATUS: CHECKED' : 'STATUS: LACKING',
      ix + 18,
      iy + 55
    );

    drawCheckBadge(ctx, doc.checked, ix + itemW - 62, iy + 18, 42, 38);
  });

  const link = document.createElement('a');
  link.download = `${normalizeKey(record.lgu).replace(/\s+/g, '-')}-ia-card.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

async function exportProvinceIaSummaryPng(
  provinceName: string,
  provinceRecords: IaRecord[]
) {
  if (provinceRecords.length === 0) return;

  const [dilgImg, pdmuImg] = await Promise.all([
    loadFirstAvailableImage(DILG_LOGO_PATHS),
    loadFirstAvailableImage(PDMU_LOGO_PATHS),
  ]);

  const indicatorCount = Math.max(
    1,
    provinceRecords[0]?.docStatuses.length || 1
  );
  const rowCount = provinceRecords.length;
  const rowH = rowCount > 14 ? 46 : 54;
  const headerRowH = 68;
  const tableTop = 224;
  const height = Math.max(960, tableTop + headerRowH + rowCount * rowH + 64);
  const width = 1840;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const avgRating =
    provinceRecords.reduce((acc, r) => acc + r.ratingPercent, 0) / rowCount;
  const totalLacking = provinceRecords.reduce(
    (acc, r) => acc + r.lackingCount,
    0
  );

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, width, height);

  drawPortalBannerHeader(ctx, {
    width,
    badgeText: 'DILG Caraga • Province Infrastructure Audit Matrix',
    mainTitle: formatProvinceOptionLabel(provinceName),
    subtitleText: `Infrastructure Audit Summary • As of ${formatAsOfDate()}`,
    ratingPercent: avgRating,
    metricSummary: `${rowCount} LGUs • ${totalLacking} Total Lacking Items`,
    dilgImg,
    pdmuImg,
  });

  const tableX = 48;
  const tableW = width - 96;
  const lguColW = 310;
  const ratingColW = 150;
  const indAreaW = tableW - lguColW - ratingColW;
  const indColW = indAreaW / indicatorCount;

  ctx.fillStyle = '#061534';
  drawRoundedRect(ctx, tableX, tableTop, tableW, headerRowH, 12);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px sans-serif';
  ctx.fillText('LGU / CITY / MUNICIPALITY', tableX + 18, tableTop + 40);

  for (let i = 0; i < indicatorCount; i++) {
    const rawLabel =
      provinceRecords[0]?.docStatuses[i]?.label || `Item ${i + 1}`;
    const shortLabel = rawLabel.length > 10 ? `Item ${i + 1}` : rawLabel;
    const cx = tableX + lguColW + i * indColW;
    ctx.textAlign = 'center';
    ctx.font = '800 13px sans-serif';
    ctx.fillText(shortLabel, cx + indColW / 2, tableTop + 40);
  }

  ctx.textAlign = 'center';
  ctx.font = '800 15px sans-serif';
  ctx.fillText(
    'RATING',
    tableX + lguColW + indAreaW + ratingColW / 2,
    tableTop + 40
  );
  ctx.textAlign = 'left';

  provinceRecords.forEach((rec, idx) => {
    const ry = tableTop + headerRowH + 8 + idx * rowH;
    const innerH = rowH - 6;

    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    drawRoundedRect(ctx, tableX, ry, tableW, innerH, 8);
    ctx.fill();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 16px sans-serif';
    const lguText = rec.lgu.length > 28 ? `${rec.lgu.slice(0, 27)}…` : rec.lgu;
    ctx.fillText(lguText, tableX + 18, ry + innerH / 2 + 5);

    for (let i = 0; i < indicatorCount; i++) {
      const doc = rec.docStatuses[i];
      const cellX = tableX + lguColW + i * indColW + 6;
      const cellW = Math.max(22, indColW - 12);
      const cellY = ry + 6;
      const cellH = Math.max(22, innerH - 12);
      drawCheckBadge(ctx, Boolean(doc?.checked), cellX, cellY, cellW, cellH);
    }

    ctx.fillStyle = '#061534';
    ctx.font = '800 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${rec.ratingPercent.toFixed(1)}%`,
      tableX + lguColW + indAreaW + ratingColW / 2,
      ry + innerH / 2 + 5
    );
    ctx.textAlign = 'left';
  });

  const link = document.createElement('a');
  link.download = `${normalizeKey(provinceName).replace(/\s+/g, '-')}-ia-summary.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export default function Page() {
  const [records, setRecords] = useState<IaRecord[]>([]);
  const [isLoadingSheet, setIsLoadingSheet] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [dataSourceLabel, setDataSourceLabel] = useState<
    'Live Google Sheet' | 'No Data'
  >('No Data');
  const [sheetNotice, setSheetNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState('All');
  const [submissionFilter, setSubmissionFilter] = useState<
    'All' | 'Submitted' | 'With Lacking' | 'No Submission'
  >('All');
  const [selectedRecord, setSelectedRecord] = useState<IaRecord | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const loadIaSheet = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingSheet(true);
    }
    setSheetNotice(null);
    try {
      const cacheBust = `&_t=${Date.now()}&r=${Math.random().toString(36).slice(2, 8)}`;
      const response = await fetch(`${IA_CSV_URL}${cacheBust}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const csvText = await response.text();
      const mapped = mapCsvToIaRecords(csvText);
      setLastSyncedAt(new Date().toLocaleTimeString());

      if (mapped.length > 0) {
        setRecords(mapped);
        setDataSourceLabel('Live Google Sheet');
        setSelectedRecord((prev) => {
          if (!prev) return mapped[0];
          const match = mapped.find(
            (m) =>
              normalizeKey(m.province) === normalizeKey(prev.province) &&
              normalizeKey(m.lgu) === normalizeKey(prev.lgu)
          );
          return match || mapped[0];
        });
      } else {
        setRecords([]);
        setDataSourceLabel('No Data');
        setSelectedRecord(null);
        setSheetNotice('No LGU rows found in the published Infrastructure Audit CSV.');
      }
    } catch {
      setRecords([]);
      setDataSourceLabel('No Data');
      setSelectedRecord(null);
      setSheetNotice('Unable to load CSV data from Google Sheet.');
    } finally {
      if (!silent) {
        setIsLoadingSheet(false);
      }
    }
  }, []);

  useEffect(() => {
    loadIaSheet(false);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadIaSheet(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadIaSheet]);

  const provinces = useMemo(() => {
    const fromRecords = Array.from(
      new Set(records.map((r) => r.province))
    ).filter(Boolean);
    const merged = Array.from(new Set([...KNOWN_PROVINCES, ...fromRecords]));
    return ['All', ...merged];
  }, [records]);

  const municipalities = useMemo(() => {
    const filteredByProv =
      selectedProvince === 'All'
        ? records
        : records.filter(
            (r) =>
              normalizeKey(r.province) === normalizeKey(selectedProvince)
          );
    const unique = Array.from(new Set(filteredByProv.map((r) => r.lgu))).filter(
      Boolean
    );
    return ['All', ...unique];
  }, [records, selectedProvince]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      const matchesProvince =
        selectedProvince === 'All' ||
        normalizeKey(item.province) === normalizeKey(selectedProvince);
      const matchesMunicipality =
        selectedMunicipality === 'All' ||
        normalizeKey(item.lgu) === normalizeKey(selectedMunicipality);
      const matchesSubmission =
        submissionFilter === 'All' ||
        (submissionFilter === 'Submitted' && item.hasSubmission) ||
        (submissionFilter === 'With Lacking' && item.lackingCount > 0) ||
        (submissionFilter === 'No Submission' && !item.hasSubmission);
      const matchesQuery =
        !q ||
        item.lgu.toLowerCase().includes(q) ||
        item.province.toLowerCase().includes(q) ||
        formatProvinceOptionLabel(item.province).toLowerCase().includes(q);

      return (
        matchesProvince &&
        matchesMunicipality &&
        matchesSubmission &&
        matchesQuery
      );
    });
  }, [
    records,
    searchQuery,
    selectedProvince,
    selectedMunicipality,
    submissionFilter,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    selectedProvince,
    selectedMunicipality,
    submissionFilter,
    records.length,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedRecords = useMemo(
    () => filteredRecords.slice(startIndex, startIndex + PAGE_SIZE),
    [filteredRecords, startIndex]
  );

  useEffect(() => {
    if (filteredRecords.length === 0) {
      setSelectedRecord(null);
      return;
    }

    setSelectedRecord((prev) => {
      if (
        prev &&
        filteredRecords.some((item) => item.id === prev.id) &&
        selectedMunicipality === 'All' &&
        selectedProvince === 'All' &&
        !searchQuery.trim()
      ) {
        return prev;
      }
      return paginatedRecords[0] || filteredRecords[0];
    });
  }, [
    filteredRecords,
    paginatedRecords,
    selectedMunicipality,
    selectedProvince,
    searchQuery,
    submissionFilter,
  ]);

  const targetExportProvince = useMemo(() => {
    if (selectedProvince !== 'All') return selectedProvince;
    if (selectedRecord?.province) return selectedRecord.province;
    return 'Agusan del Norte';
  }, [selectedProvince, selectedRecord]);

  const targetProvinceRecords = useMemo(
    () =>
      records.filter(
        (r) =>
          normalizeKey(r.province) === normalizeKey(targetExportProvince)
      ),
    [records, targetExportProvince]
  );

  const stats = useMemo(() => {
    const totalLgus = filteredRecords.length;
    const submittedCount = filteredRecords.filter((r) => r.hasSubmission).length;
    const totalLackingItems = filteredRecords.reduce(
      (acc, r) => acc + r.lackingCount,
      0
    );
    const zeroSubmissionLgus = filteredRecords.filter(
      (r) => !r.hasSubmission
    ).length;
    const avgRating =
      totalLgus > 0
        ? (
            filteredRecords.reduce((acc, r) => acc + r.ratingPercent, 0) /
            totalLgus
          ).toFixed(2)
        : '0.00';

    return {
      totalLgus,
      submittedCount,
      totalLackingItems,
      zeroSubmissionLgus,
      avgRating,
    };
  }, [filteredRecords]);

  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="INFRASTRUCTURE AUDIT"
      subtitle="Infrastructure Audit compliance, lacking submissions, and LGU ratings across Caraga Region."
    >
      <div className="w-full max-w-[1600px] mx-auto space-y-6">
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
            {lastSyncedAt && (
              <span className="text-xs text-slate-500">
                &bull; Auto-loaded on refresh at {lastSyncedAt}
              </span>
            )}
            {sheetNotice && (
              <span className="text-xs font-medium text-amber-800">
                &bull; {sheetNotice}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedRecord && (
              <button
                type="button"
                onClick={() => exportSingleIaLguPng(selectedRecord)}
                className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-900 px-3.5 py-2 text-xs font-bold transition cursor-pointer"
              >
                Export LGU PNG ({selectedRecord.lgu})
              </button>
            )}

            {targetProvinceRecords.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  exportProvinceIaSummaryPng(
                    targetExportProvince,
                    targetProvinceRecords
                  )
                }
                className="rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 px-3.5 py-2 text-xs font-bold transition cursor-pointer"
              >
                Export Province PNG ({formatProvinceOptionLabel(targetExportProvince)})
              </button>
            )}

            <button
              type="button"
              onClick={() => loadIaSheet(false)}
              disabled={isLoadingSheet}
              className="rounded-xl bg-[#061534] hover:bg-[#0d2558] disabled:opacity-60 text-white px-4 py-2 text-xs font-bold transition cursor-pointer"
            >
              {isLoadingSheet ? 'Syncing Sheet...' : 'Sync Sheet'}
            </button>
          </div>
        </div>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              LGUs in Scope
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {stats.totalLgus}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                Avg {stats.avgRating}% Rating
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              With Submission
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-emerald-700">
                {stats.submittedCount}
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                Active Entries
              </span>
            </div>
          </div>

          <div
            onClick={() =>
              setSubmissionFilter((prev) =>
                prev === 'With Lacking' ? 'All' : 'With Lacking'
              )
            }
            className={`cursor-pointer rounded-2xl border p-5 shadow-sm transition ${
              submissionFilter === 'With Lacking'
                ? 'border-rose-400 bg-rose-50/40'
                : 'border-slate-200 bg-white hover:border-rose-200'
            }`}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Lacking Submissions
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-rose-700">
                {stats.totalLackingItems}
              </span>
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                {stats.zeroSubmissionLgus} Zero-Sub LGUs
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#061534]">
              Average LGU Rating
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {stats.avgRating}%
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                Checklist Score
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12 xl:items-end">
            <div className="xl:col-span-4">
              <label
                htmlFor="ia-search"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Search LGU or Province
              </label>
              <input
                id="ia-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Butuan City, Cabadbaran City, Agusan del Norte..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              />
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="ia-province"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Province / HUC
              </label>
              <select
                id="ia-province"
                value={selectedProvince}
                onChange={(e) => {
                  setSelectedProvince(e.target.value);
                  setSelectedMunicipality('All');
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {provinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov === 'All'
                      ? 'All Provinces / HUC'
                      : formatProvinceOptionLabel(prov)}
                  </option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="ia-municipality"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Municipality / City
              </label>
              <select
                id="ia-municipality"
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
                aria-label="Submission Status"
                value={submissionFilter}
                onChange={(e) =>
                  setSubmissionFilter(
                    e.target.value as
                      | 'All'
                      | 'Submitted'
                      | 'With Lacking'
                      | 'No Submission'
                  )
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                <option value="All">All LGUs</option>
                <option value="Submitted">Submitted Only</option>
                <option value="With Lacking">With Lacking Docs</option>
                <option value="No Submission">No Submission (0%)</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedProvince('All');
                  setSelectedMunicipality('All');
                  setSubmissionFilter('All');
                  setCurrentPage(1);
                }}
                className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-black text-[#061534]">
                  Infrastructure Audit Submission &amp; Rating Tracker
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {paginatedRecords.length} of {filteredRecords.length}{' '}
                  filtered LGUs ({records.length} total) &bull; Page {safePage}{' '}
                  of {totalPages}
                </p>
              </div>
              <span className="rounded-full bg-[#061534]/10 px-3 py-1 text-[11px] font-bold text-[#061534]">
                {PAGE_SIZE} per page
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-3.5 px-4">LGU / Province</th>
                    <th className="py-3.5 px-4">Checklist Progress</th>
                    <th className="py-3.5 px-4">Rating</th>
                    <th className="py-3.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedRecords.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-10 px-4 text-center text-sm text-slate-500"
                      >
                        {isLoadingSheet
                          ? 'Loading Infrastructure Audit records from Google Sheet...'
                          : 'No Infrastructure Audit records match the selected filters.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedRecords.map((item) => {
                      const isSelected = selectedRecord?.id === item.id;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedRecord(item)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-amber-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3.5 px-4 align-top">
                            <p className="font-bold text-slate-900">{item.lgu}</p>
                            <p className="text-xs text-slate-500">
                              {formatProvinceOptionLabel(item.province)}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <p className="text-xs font-bold text-slate-800 mb-1">
                              {item.checkedCount} / {item.totalChecks} completed
                              {item.lackingCount > 0 && (
                                <span className="ml-1.5 text-rose-700">
                                  ({item.lackingCount} lacking)
                                </span>
                              )}
                            </p>
                            <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-[#061534]"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    item.ratingPercent
                                  )}%`,
                                }}
                              />
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top font-bold text-[#061534]">
                            {item.ratingPercent.toFixed(2)}%
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <span
                              className={`inline-block rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                                !item.hasSubmission
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : item.lackingCount > 0
                                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {!item.hasSubmission
                                ? 'No Submission'
                                : item.lackingCount > 0
                                  ? `${item.lackingCount} Lacking`
                                  : 'Complete'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredRecords.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
                <p className="text-xs font-medium text-slate-600">
                  Showing{' '}
                  <span className="font-bold text-slate-900">
                    {startIndex + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-bold text-slate-900">
                    {Math.min(startIndex + PAGE_SIZE, filteredRecords.length)}
                  </span>{' '}
                  of{' '}
                  <span className="font-bold text-slate-900">
                    {filteredRecords.length}
                  </span>{' '}
                  entries
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                    (pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`min-w-[34px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                          pageNum === safePage
                            ? 'bg-[#061534] text-white'
                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {pageNum}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    disabled={safePage >= totalPages}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="xl:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm self-start">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Audit Checklist Breakdown
            </p>

            {selectedRecord ? (
              <div className="mt-2 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-lg font-black text-[#061534]">
                      {selectedRecord.lgu}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {formatProvinceOptionLabel(selectedRecord.province)} &bull;{' '}
                      <span className="font-semibold text-rose-700">
                        {selectedRecord.lackingCount} lacking
                      </span>
                    </p>
                  </div>
                  <span className="rounded-full bg-[#061534] text-white px-3 py-1 text-xs font-black">
                    {selectedRecord.ratingPercent.toFixed(2)}%
                  </span>
                </div>

                <div className="space-y-2">
                  {selectedRecord.docStatuses.map((doc, idx) => (
                    <div
                      key={`${selectedRecord.id}-doc-${idx}`}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                        doc.checked
                          ? 'border-emerald-200 bg-emerald-50/50 text-emerald-950'
                          : 'border-rose-200 bg-rose-50/40 text-rose-950'
                      }`}
                    >
                      <span className="font-semibold leading-snug">
                        {doc.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          doc.checked
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {doc.checked ? 'Checked' : 'Lacking'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Select an LGU from the table to view checklist items.
              </p>
            )}
          </div>
        </section>
      </div>
    </PortalPageShell>
  );
}
