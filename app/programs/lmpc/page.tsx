'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

const LMPC_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRD6woq0SMHGdgLGRbRbOdqf9xX1k4cfF8KVuMFIEwtPNK3PW01zY4hzmA2zt0s5rU_TS1UZgOzB9SW/pub?gid=813057868&single=true&output=csv';

const PAGE_SIZE = 15;

interface LmpcRecord {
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
  'Surigao del Norte',
  'Surigao del Sur',
  'Dinagat Islands',
];

const LMPC_INDICATOR_LABELS = [
  'EO',
  'WFP',
  'Training',
  'RPMES Form 3 of Quarterly Monitoring - Q1',
  'RPMES Form 3 of Quarterly Monitoring - Q2',
  'RPMES Form 3 of Quarterly Monitoring - Q3',
  'RPMES Form 3 of Quarterly Monitoring - Q4',
  'Minutes of Quarterly Meeting - Q1',
  'Minutes of Quarterly Meeting - Q2',
  'Minutes of Quarterly Meeting - Q3',
  'Minutes of Quarterly Meeting - Q4',
];

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function cleanCellText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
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

function parsePercentValue(raw: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.includes('%')) return null;
  const num = parseFloat(trimmed.replace('%', '').trim());
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Number(num.toFixed(2))));
}

function looksLikeDateText(text: string): boolean {
  const cleaned = text.trim();
  if (
    /^(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s*\d{4}$/i.test(
      cleaned
    )
  ) {
    return true;
  }
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(cleaned)) {
    return true;
  }
  return false;
}

function looksLikeNonLguText(text: string): boolean {
  const cleaned = cleanCellText(text);
  const lower = cleaned.toLowerCase();
  if (!lower) return true;
  if (/^\d+(\.\d+)?%?$/.test(lower)) return true;
  if (looksLikeDateText(cleaned)) return true;
  if (
    lower === 'lgu' ||
    lower === 'lgus' ||
    lower === 'municipality' ||
    lower === 'city/municipality' ||
    lower === 'province' ||
    lower === 'average' ||
    lower === 'avg' ||
    lower === 'eo' ||
    lower === 'wfp' ||
    lower === 'training' ||
    lower === 'q1' ||
    lower === 'q2' ||
    lower === 'q3' ||
    lower === 'q4' ||
    lower.includes('rpmes') ||
    lower.includes('minutes of quarterly') ||
    lower.includes('submission') ||
    lower.includes('recorded') ||
    lower.includes('form ') ||
    lower.startsWith('total') ||
    lower.startsWith('grand total') ||
    lower.startsWith('summary') ||
    lower.startsWith('legend') ||
    lower.startsWith('note')
  ) {
    return true;
  }
  return false;
}

function scoreLguCandidate(text: string): number {
  const cleaned = cleanCellText(text);
  if (!cleaned || looksLikeNonLguText(cleaned)) return -10;
  if (matchKnownProvince(cleaned)) return -5;
  if (cleaned.length > 45) return -5;

  const lower = cleaned.toLowerCase();
  let score = 1;

  if (
    lower.includes('city') ||
    lower.includes('municipality') ||
    lower.includes('plgu') ||
    lower.includes(', adn') ||
    lower.includes(', ads') ||
    lower.includes(', sdn') ||
    lower.includes(', sds') ||
    lower.includes(', pdi')
  ) {
    score += 4;
  }

  const knownCaragaLgus = [
    'butuan',
    'cabadbaran',
    'buenavista',
    'carmen',
    'jabonga',
    'kitcharao',
    'las nieves',
    'magallanes',
    'nasipit',
    'remedios t. romualdez',
    'santiago',
    'tubay',
    'bayugan',
    'bunawan',
    'esperanza',
    'la paz',
    'loreto',
    'prosperidad',
    'rosario',
    'san francisco',
    'san luis',
    'santa josefa',
    'sibagat',
    'talacogon',
    'trento',
    'veruela',
    'surigao',
    'alegria',
    'bacuag',
    'burgos',
    'claver',
    'dapa',
    'del carmen',
    'general luna',
    'gigaquit',
    'mainit',
    'malimono',
    'pilar',
    'placer',
    'san benito',
    'san isidro',
    'santa monica',
    'sison',
    'socorro',
    'tagana-an',
    'tubod',
    'bislig',
    'tandag',
    'barobo',
    'bayabas',
    'cagwait',
    'cantilan',
    'carrascal',
    'cortes',
    'hinatuan',
    'lanuza',
    'lianga',
    'lingig',
    'madrid',
    'marihatag',
    'san agustin',
    'san miguel',
    'tagbina',
    'tago',
    'basilisa',
    'cagdianao',
    'dinagat',
    'libjo',
    'san jose',
    'tubajon',
  ];

  if (knownCaragaLgus.some((k) => lower.includes(k))) {
    score += 5;
  }

  return score;
}

function mapCsvToLmpcRecords(csvText: string): LmpcRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  let maxCols = 0;
  for (const r of rows) {
    if (r.length > maxCols) maxCols = r.length;
  }

  let bestLguCol = 0;
  let bestColScore = -Infinity;

  for (let col = 0; col < maxCols; col++) {
    let colScore = 0;
    for (let r = 0; r < rows.length; r++) {
      const val = cleanCellText(rows[r][col] || '');
      colScore += scoreLguCandidate(val);
    }
    if (colScore > bestColScore) {
      bestColScore = colScore;
      bestLguCol = col;
    }
  }

  let headerRowIndex = -1;
  let eoColIndex = -1;

  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const norm = rows[i].map((c) => normalizeKey(c));
    const foundEo = norm.findIndex(
      (c) => c === 'eo' || c.includes('executive order')
    );
    const foundWfp = norm.findIndex(
      (c) => c === 'wfp' || c.includes('work and financial')
    );
    const foundTraining = norm.findIndex((c) => c === 'training');
    const foundRpmes = norm.findIndex((c) => c.includes('rpmes'));
    const foundMinutes = norm.findIndex((c) => c.includes('minutes'));

    const firstIndicator = [
      foundEo,
      foundWfp,
      foundTraining,
      foundRpmes,
      foundMinutes,
    ].filter((idx) => idx !== -1);

    if (firstIndicator.length > 0) {
      headerRowIndex = i;
      eoColIndex =
        foundEo !== -1
          ? foundEo
          : foundWfp !== -1
            ? Math.max(0, foundWfp - 1)
            : Math.min(...firstIndicator);
      break;
    }
  }

  if (headerRowIndex === -1) {
    headerRowIndex = 0;
  }

  const nextRowNorm = (rows[headerRowIndex + 1] || []).map((c) =>
    normalizeKey(c)
  );
  const hasQuarterSubheaderRow = nextRowNorm.some(
    (c) => c === 'q1' || c === 'q2' || c === 'q3' || c === 'q4'
  );
  const dataStartRowIndex = hasQuarterSubheaderRow
    ? headerRowIndex + 2
    : headerRowIndex + 1;

  const topHeaderRow = rows[headerRowIndex] || [];
  const subHeaderRow = hasQuarterSubheaderRow
    ? rows[headerRowIndex + 1] || []
    : [];

  let indicatorCols: number[] = [];
  if (eoColIndex >= 0) {
    const endCol = Math.min(maxCols, eoColIndex + LMPC_INDICATOR_LABELS.length);
    for (let c = eoColIndex; c < endCol; c++) {
      indicatorCols.push(c);
    }
  }

  if (indicatorCols.length < LMPC_INDICATOR_LABELS.length) {
    const scanned: number[] = [];
    for (
      let c = bestLguCol + 1;
      c < maxCols && scanned.length < LMPC_INDICATOR_LABELS.length;
      c++
    ) {
      let binaryLikeCount = 0;
      for (let r = dataStartRowIndex; r < rows.length; r++) {
        const v = cleanCellText(rows[r][c] || '').toLowerCase();
        if (!v || v === '1' || v === '0' || v === 'yes' || v === 'no') {
          binaryLikeCount++;
        }
      }
      if (binaryLikeCount > 0) {
        scanned.push(c);
      }
    }
    if (scanned.length > indicatorCols.length) {
      indicatorCols = scanned;
    }
  }

  let activeParentGroup = '';
  const resolvedLabels = LMPC_INDICATOR_LABELS.map((defaultLabel, idx) => {
    const col = indicatorCols[idx];
    const rawTop = col !== undefined ? cleanCellText(topHeaderRow[col] || '') : '';
    const rawSub = col !== undefined ? cleanCellText(subHeaderRow[col] || '') : '';

    const topLower = rawTop.toLowerCase();
    if (
      rawTop &&
      !['eo', 'wfp', 'training', 'q1', 'q2', 'q3', 'q4'].includes(topLower) &&
      !/^\d+$/.test(rawTop)
    ) {
      activeParentGroup = rawTop;
    } else if (defaultLabel.startsWith('RPMES Form 3')) {
      activeParentGroup = 'RPMES Form 3 of Quarterly Monitoring';
    } else if (defaultLabel.startsWith('Minutes of Quarterly Meeting')) {
      activeParentGroup = 'Minutes of Quarterly Meeting';
    } else if (['eo', 'wfp', 'training'].includes(topLower)) {
      activeParentGroup = '';
    }

    const quarterMatch =
      rawSub && /^q[1-4]$/i.test(rawSub)
        ? rawSub.toUpperCase()
        : rawTop && /^q[1-4]$/i.test(rawTop)
          ? rawTop.toUpperCase()
          : defaultLabel.match(/-\s*(Q[1-4])$/i)?.[1]?.toUpperCase() || '';

    if (activeParentGroup && quarterMatch) {
      return `${activeParentGroup} - ${quarterMatch}`;
    }

    if (rawTop && !/^\d+$/.test(rawTop)) {
      return rawTop;
    }

    return defaultLabel;
  });

  let provinceColIndex = -1;
  for (let col = 0; col < maxCols; col++) {
    if (col === bestLguCol || indicatorCols.includes(col)) continue;
    let provMatches = 0;
    for (let r = 0; r < rows.length; r++) {
      if (matchKnownProvince(rows[r][col] || '')) {
        provMatches++;
      }
    }
    if (provMatches > 0) {
      provinceColIndex = col;
      break;
    }
  }

  let ratingColIndex = -1;
  for (let col = 0; col < maxCols; col++) {
    if (
      col === bestLguCol ||
      col === provinceColIndex ||
      indicatorCols.includes(col)
    ) {
      continue;
    }
    let pctMatches = 0;
    for (let r = dataStartRowIndex; r < rows.length; r++) {
      if (parsePercentValue(rows[r][col] || '') !== null) {
        pctMatches++;
      }
    }
    if (pctMatches >= 2) {
      ratingColIndex = col;
      break;
    }
  }

  let currentProvince = 'Agusan del Norte';
  const results: LmpcRecord[] = [];

  for (let r = dataStartRowIndex; r < rows.length; r++) {
    const row = rows[r];

    const rowProvBanner = row
      .map((c) => matchKnownProvince(c))
      .find((m): m is string => Boolean(m));

    const nameCell = cleanCellText(row[bestLguCol] || '');
    if (!nameCell) continue;

    if (provinceColIndex !== -1) {
      const pVal = matchKnownProvince(row[provinceColIndex] || '');
      if (pVal) currentProvince = pVal;
    }

    if (rowProvBanner && scoreLguCandidate(nameCell) < 2) {
      currentProvince = rowProvBanner;
      continue;
    }

    const inferredFromName = matchKnownProvince(nameCell);
    if (inferredFromName) {
      currentProvince = inferredFromName;
    }

    if (scoreLguCandidate(nameCell) <= 0) continue;

    const docStatuses: Array<{
      label: string;
      checked: boolean;
      rawValue?: string;
    }> = [];
    let checkedCount = 0;

    for (let i = 0; i < LMPC_INDICATOR_LABELS.length; i++) {
      const col = indicatorCols[i];
      const cellVal = col !== undefined ? cleanCellText(row[col] || '') : '';
      const checked = isCheckedCell(cellVal);
      if (checked) checkedCount++;

      docStatuses.push({
        label: resolvedLabels[i] || LMPC_INDICATOR_LABELS[i],
        checked,
        rawValue: cellVal || undefined,
      });
    }

    const totalChecks = docStatuses.length;
    const lackingCount = Math.max(0, totalChecks - checkedCount);

    let parsedRating: number | null =
      ratingColIndex >= 0 ? parsePercentValue(row[ratingColIndex] || '') : null;

    if (parsedRating === null) {
      for (let col = 0; col < row.length; col++) {
        if (
          col === bestLguCol ||
          col === provinceColIndex ||
          indicatorCols.includes(col)
        ) {
          continue;
        }
        const pct = parsePercentValue(row[col] || '');
        if (pct !== null) {
          parsedRating = pct;
          break;
        }
      }
    }

    const computedPercent =
      parsedRating !== null
        ? parsedRating
        : Number(((checkedCount / totalChecks) * 100).toFixed(2));

    const hasSubmission = checkedCount > 0 || computedPercent > 0;

    results.push({
      id: `${normalizeKey(currentProvince)}-${normalizeKey(nameCell)}-${r}`,
      province: currentProvince,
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

function drawCheckOrCross(
  ctx: CanvasRenderingContext2D,
  checked: boolean,
  cx: number,
  cy: number,
  size = 13
) {
  ctx.save();
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (checked) {
    ctx.strokeStyle = '#334e68';
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.85, cy + size * 0.05);
    ctx.lineTo(cx - size * 0.2, cy + size * 0.72);
    ctx.lineTo(cx + size * 0.95, cy - size * 0.65);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.65, cy - size * 0.65);
    ctx.lineTo(cx + size * 0.65, cy + size * 0.65);
    ctx.moveTo(cx + size * 0.65, cy - size * 0.65);
    ctx.lineTo(cx - size * 0.65, cy + size * 0.65);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLeftCardSidebar(
  ctx: CanvasRenderingContext2D,
  params: {
    titleHighlight: string;
    ratingPercent: number;
    asOfText: string;
    height: number;
  }
) {
  const { titleHighlight, ratingPercent, asOfText, height } = params;

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 44px sans-serif';
  const titleLines = [
    'Local',
    'Project',
    'Monitoring',
    'Committee',
    'Functionality',
  ];
  let ty = 135;
  for (const line of titleLines) {
    ctx.fillText(line, 68, ty);
    ty += 52;
  }

  // Highlighted badge for LGU or Province
  ctx.save();
  const grad = ctx.createLinearGradient(62, 415, 375, 415);
  grad.addColorStop(0, '#ff4d6d');
  grad.addColorStop(1, '#ffd6dc');
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, 62, 410, 315, 76, 12);
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.font = '800 34px sans-serif';
  const displayName =
    titleHighlight.length > 18
      ? `${titleHighlight.slice(0, 17)}…`
      : titleHighlight;
  ctx.fillText(displayName, 78, 459);
  ctx.restore();

  // Progress bar + rating percentage
  const barX = 64;
  const barY = 528;
  const barW = 195;
  const barH = 38;
  ctx.fillStyle = '#e5e7ef';
  drawRoundedRect(ctx, barX, barY, barW, barH, 19);
  ctx.fill();

  const fillW = Math.max(
    18,
    Math.min(barW, (Math.max(0, Math.min(100, ratingPercent)) / 100) * barW)
  );
  ctx.fillStyle = '#ff4d5a';
  drawRoundedRect(ctx, barX, barY, fillW, barH, 19);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 34px sans-serif';
  ctx.fillText(`${ratingPercent.toFixed(1)}%`, barX + barW + 18, barY + 29);

  // Update date
  ctx.fillStyle = '#111827';
  ctx.font = '700 21px sans-serif';
  ctx.fillText(`Update as of ${asOfText}`, 64, 616);

  // Bottom badges (DILG / Bagong Pilipinas / PDMU style emblems)
  const bottomY = Math.max(760, height - 165);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(105, bottomY + 34, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#f59e0b';
  ctx.stroke();
  ctx.fillStyle = '#061534';
  ctx.font = '900 13px sans-serif';
  ctx.fillText('DILG', 88, bottomY + 39);

  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.arc(185, bottomY + 34, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.font = '900 11px sans-serif';
  ctx.fillText('PILIPINAS', 158, bottomY + 38);

  ctx.fillStyle = '#061534';
  drawRoundedRect(ctx, 234, bottomY, 68, 68, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px sans-serif';
  ctx.fillText('pd', 244, bottomY + 28);
  ctx.fillText('mu', 244, bottomY + 54);
}

function exportSingleLguPng(record: LmpcRecord) {
  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#dbd8d5');
  bg.addColorStop(0.22, '#faf6f0');
  bg.addColorStop(1, '#fffaf4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  drawLeftCardSidebar(ctx, {
    titleHighlight: record.lgu,
    ratingPercent: record.ratingPercent,
    asOfText: formatAsOfDate(),
    height,
  });

  const tableX = 435;
  const tableY = 148;
  const tableW = 1425;
  const headerH = 190;
  const bodyH = 420;

  const colWidths = [
    125, // EO
    145, // WFP
    130, // Training
    127.5, // RPMES Q1
    127.5, // RPMES Q2
    127.5, // RPMES Q3
    127.5, // RPMES Q4
    127.5, // Minutes Q1
    127.5, // Minutes Q2
    127.5, // Minutes Q3
    127.5, // Minutes Q4
  ];

  // Header background
  ctx.fillStyle = '#ff3b4e';
  ctx.fillRect(tableX, tableY, tableW, headerH);

  // Body background
  ctx.fillStyle = '#fcfaf2';
  ctx.fillRect(tableX, tableY + headerH, tableW, bodyH);

  // Grid lines
  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tableX, tableY, tableW, headerH + bodyH);

  // Quarter row horizontal line
  const quarterRowY = tableY + 115;
  ctx.beginPath();
  ctx.moveTo(tableX + colWidths[0] + colWidths[1] + colWidths[2], quarterRowY);
  ctx.lineTo(tableX + tableW, quarterRowY);
  ctx.stroke();

  // Vertical lines
  let curX = tableX;
  for (let i = 0; i < colWidths.length; i++) {
    const w = colWidths[i];
    if (i > 0) {
      ctx.beginPath();
      if (i === 3 || i === 7) {
        ctx.moveTo(curX, tableY);
      } else if (i > 3 && i < 11) {
        ctx.moveTo(curX, quarterRowY);
      } else {
        ctx.moveTo(curX, tableY);
      }
      ctx.lineTo(curX, tableY + headerH + bodyH);
      ctx.stroke();
    }

    // Header labels
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    if (i === 0) {
      ctx.font = '700 22px sans-serif';
      ctx.fillText('Executive', curX + w / 2, tableY + 86);
      ctx.fillText('Order', curX + w / 2, tableY + 114);
    } else if (i === 1) {
      ctx.font = '700 21px sans-serif';
      ctx.fillText('Annual', curX + w / 2, tableY + 68);
      ctx.fillText('Work', curX + w / 2, tableY + 95);
      ctx.fillText('Financial', curX + w / 2, tableY + 122);
      ctx.fillText('Plan', curX + w / 2, tableY + 149);
    } else if (i === 2) {
      ctx.font = '700 22px sans-serif';
      ctx.fillText('Training', curX + w / 2, tableY + 102);
    } else if (i === 3) {
      const groupW = colWidths[3] + colWidths[4] + colWidths[5] + colWidths[6];
      ctx.font = '700 22px sans-serif';
      ctx.fillText('RPMES Form 3 of', curX + groupW / 2, tableY + 46);
      ctx.fillText('Quarterly Meeting', curX + groupW / 2, tableY + 76);
    } else if (i === 7) {
      const groupW = colWidths[7] + colWidths[8] + colWidths[9] + colWidths[10];
      ctx.font = '700 22px sans-serif';
      ctx.fillText('Minutes of Quarterly', curX + groupW / 2, tableY + 46);
      ctx.fillText('Meeting', curX + groupW / 2, tableY + 76);
    }

    if (i >= 3) {
      const qLabel = `Q${((i - 3) % 4) + 1}`;
      ctx.font = '800 25px sans-serif';
      ctx.fillText(qLabel, curX + w / 2, quarterRowY + 46);
    }

    // Check / Cross icon in single LGU row
    const doc = record.docStatuses[i];
    const checked = Boolean(doc?.checked);
    drawCheckOrCross(
      ctx,
      checked,
      curX + w / 2,
      tableY + headerH + bodyH / 2,
      15
    );

    ctx.textAlign = 'left';
    curX += w;
  }

  const link = document.createElement('a');
  link.download = `${normalizeKey(record.lgu).replace(/\s+/g, '-')}-lmpc-card.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function exportProvinceSummaryPng(provinceName: string, provinceRecords: LmpcRecord[]) {
  if (provinceRecords.length === 0) return;

  const rowCount = provinceRecords.length;
  const rowH = rowCount > 14 ? 44 : 56;
  const headerH = 122;
  const tableTop = 76;
  const height = Math.max(1080, tableTop + headerH + rowCount * rowH + 90);
  const width = 1920;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const avgRating =
    provinceRecords.reduce((acc, r) => acc + r.ratingPercent, 0) / rowCount;

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#dbd8d5');
  bg.addColorStop(0.2, '#faf6f0');
  bg.addColorStop(1, '#fffaf4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  drawLeftCardSidebar(ctx, {
    titleHighlight: provinceName,
    ratingPercent: avgRating,
    asOfText: formatAsOfDate(),
    height,
  });

  const tableX = 392;
  const tableW = 1485;

  const lguColW = 335;
  const ratingColW = 160;
  const remainingW = tableW - lguColW - ratingColW;
  const indW = remainingW / 11;

  // Header
  ctx.fillStyle = '#ff3b4e';
  ctx.fillRect(tableX, tableTop, tableW, headerH);

  // Body rows
  for (let rIdx = 0; rIdx < rowCount; rIdx++) {
    const ry = tableTop + headerH + rIdx * rowH;
    ctx.fillStyle = rIdx % 2 === 0 ? '#fcfaf2' : '#f5f1e6';
    ctx.fillRect(tableX, ry, tableW, rowH);
  }

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tableX, tableTop, tableW, headerH + rowCount * rowH);

  const subRowY = tableTop + 76;
  const indStartX = tableX + lguColW;
  const rpmesStartX = indStartX + indW * 3;
  const minutesStartX = indStartX + indW * 7;
  const ratingStartX = indStartX + indW * 11;

  // Horizontal dividers
  ctx.beginPath();
  ctx.moveTo(rpmesStartX, subRowY);
  ctx.lineTo(ratingStartX, subRowY);
  ctx.moveTo(tableX, tableTop + headerH);
  ctx.lineTo(tableX + tableW, tableTop + headerH);
  for (let rIdx = 1; rIdx < rowCount; rIdx++) {
    const ry = tableTop + headerH + rIdx * rowH;
    ctx.moveTo(tableX, ry);
    ctx.lineTo(tableX + tableW, ry);
  }
  ctx.stroke();

  // Header text
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';

  ctx.font = '800 20px sans-serif';
  ctx.fillText('LGU', tableX + lguColW / 2, tableTop + 68);

  ctx.font = '700 17px sans-serif';
  ctx.fillText('Executive', indStartX + indW * 0.5, tableTop + 56);
  ctx.fillText('Order', indStartX + indW * 0.5, tableTop + 78);

  ctx.font = '700 15px sans-serif';
  ctx.fillText('Annual Work', indStartX + indW * 1.5, tableTop + 44);
  ctx.fillText('Financial', indStartX + indW * 1.5, tableTop + 66);
  ctx.fillText('Plan', indStartX + indW * 1.5, tableTop + 88);

  ctx.font = '700 17px sans-serif';
  ctx.fillText('Training', indStartX + indW * 2.5, tableTop + 68);

  ctx.font = '700 16px sans-serif';
  ctx.fillText('RPMES Form 3 of', rpmesStartX + indW * 2, tableTop + 34);
  ctx.fillText('Quarterly Meeting', rpmesStartX + indW * 2, tableTop + 58);

  ctx.fillText('Minutes of Quarterly', minutesStartX + indW * 2, tableTop + 34);
  ctx.fillText('Meeting', minutesStartX + indW * 2, tableTop + 58);

  for (let q = 0; q < 8; q++) {
    const qLabel = `Q${(q % 4) + 1}`;
    const qx = rpmesStartX + indW * (q + 0.5);
    ctx.font = '800 17px sans-serif';
    ctx.fillText(qLabel, qx, subRowY + 30);
  }

  ctx.font = '700 17px sans-serif';
  ctx.fillText('Compliance', ratingStartX + ratingColW / 2, tableTop + 56);
  ctx.fillText('Rating', ratingStartX + ratingColW / 2, tableTop + 80);

  // Vertical column lines
  const vLines = [
    indStartX,
    indStartX + indW,
    indStartX + indW * 2,
    rpmesStartX,
    minutesStartX,
    ratingStartX,
  ];
  for (const vx of vLines) {
    ctx.beginPath();
    ctx.moveTo(vx, tableTop);
    ctx.lineTo(vx, tableTop + headerH + rowCount * rowH);
    ctx.stroke();
  }

  for (let qIdx = 1; qIdx < 4; qIdx++) {
    ctx.beginPath();
    ctx.moveTo(rpmesStartX + indW * qIdx, subRowY);
    ctx.lineTo(rpmesStartX + indW * qIdx, tableTop + headerH + rowCount * rowH);
    ctx.moveTo(minutesStartX + indW * qIdx, subRowY);
    ctx.lineTo(minutesStartX + indW * qIdx, tableTop + headerH + rowCount * rowH);
    ctx.stroke();
  }

  // Rows data
  provinceRecords.forEach((rec, idx) => {
    const ry = tableTop + headerH + idx * rowH;
    const cy = ry + rowH / 2;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 18px sans-serif';
    const lguLabel =
      rec.lgu.length > 28 ? `${rec.lgu.slice(0, 27)}…` : rec.lgu;
    ctx.fillText(lguLabel, tableX + lguColW / 2, cy + 6);

    for (let i = 0; i < 11; i++) {
      const doc = rec.docStatuses[i];
      const cx = indStartX + indW * (i + 0.5);
      drawCheckOrCross(
        ctx,
        Boolean(doc?.checked),
        cx,
        cy,
        Math.min(12, rowH * 0.22)
      );
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 18px sans-serif';
    ctx.fillText(
      `${rec.ratingPercent.toFixed(2)}%`,
      ratingStartX + ratingColW / 2,
      cy + 6
    );
  });

  ctx.textAlign = 'left';

  const link = document.createElement('a');
  link.download = `${normalizeKey(provinceName).replace(/\s+/g, '-')}-lmpc-summary.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export default function Page() {
  const [records, setRecords] = useState<LmpcRecord[]>([]);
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
  const [selectedRecord, setSelectedRecord] = useState<LmpcRecord | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const loadLmpcSheet = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingSheet(true);
    }
    setSheetNotice(null);
    try {
      const cacheBust = `&_t=${Date.now()}&r=${Math.random().toString(36).slice(2, 8)}`;
      const response = await fetch(`${LMPC_CSV_URL}${cacheBust}`, {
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
      const mapped = mapCsvToLmpcRecords(csvText);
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
        setSheetNotice('No LGU rows found in the published LMPC CSV.');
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
    loadLmpcSheet(false);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadLmpcSheet(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadLmpcSheet]);

  const provinces = useMemo(() => {
    const fromRecords = Array.from(
      new Set(records.map((r) => r.province))
    ).filter(Boolean);
    const merged = Array.from(new Set([...fromRecords, ...KNOWN_PROVINCES]));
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
        item.province.toLowerCase().includes(q);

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
      title="LMPC"
      subtitle="Local Project Monitoring Committee compliance, lacking submissions, and LGU ratings across Caraga Region."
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
              LMPC Tracker (Detail 2026)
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
                onClick={() => exportSingleLguPng(selectedRecord)}
                className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-900 px-3.5 py-2 text-xs font-bold transition cursor-pointer"
              >
                Export LGU PNG ({selectedRecord.lgu})
              </button>
            )}

            {targetProvinceRecords.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  exportProvinceSummaryPng(
                    targetExportProvince,
                    targetProvinceRecords
                  )
                }
                className="rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 px-3.5 py-2 text-xs font-bold transition cursor-pointer"
              >
                Export Province PNG ({targetExportProvince})
              </button>
            )}

            <button
              type="button"
              onClick={() => loadLmpcSheet(false)}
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
                htmlFor="lmpc-search"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Search LGU or Province
              </label>
              <input
                id="lmpc-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Cabadbaran City, Agusan del Norte..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              />
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="lmpc-province"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Province
              </label>
              <select
                id="lmpc-province"
                value={selectedProvince}
                onChange={(e) => {
                  setSelectedProvince(e.target.value);
                  setSelectedMunicipality('All');
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {provinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov === 'All' ? 'All Provinces' : prov}
                  </option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-3">
              <label
                htmlFor="lmpc-municipality"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Municipality / City
              </label>
              <select
                id="lmpc-municipality"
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
                  LMPC Submission &amp; Rating Tracker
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
                          ? 'Loading LMPC records from Google Sheet...'
                          : 'No LMPC records match the selected filters.'}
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
                              {item.province}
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
              LMPC Checklist Breakdown
            </p>

            {selectedRecord ? (
              <div className="mt-2 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-lg font-black text-[#061534]">
                      {selectedRecord.lgu}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {selectedRecord.province} &bull;{' '}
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
