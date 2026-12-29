'use client';

import React, { useState } from 'react';

const LPMC_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRD6woq0SMHGdgLGRbRbOdqf9xX1k4cfF8KVuMFIEwtPNK3PW01zY4hzmA2zt0s5rU_TS1UZgOzB9SW/pub?gid=813057868&single=true&output=csv';

const IA_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSzbruwwYkkUFJ8SYzgehDZ38wqQ9-x8oXFymrbBWQCMcAUuOznV6P8fuUOt5rFAQ/pub?gid=1303941226&single=true&output=csv';

const DILG_LOGO_PATHS = [
  '/logo/dilg-logo.png',
  '/logo/dilg-logo.webp',
  '/dilg-logo.png',
];

const BAGONG_PILIPINAS_LOGO_PATHS = [
  '/logo/bagong-pilipinas.png',
  '/logo/bagong-pilipinas-logo.png',
  '/logo/bagong-pilipinas.webp',
  '/bagong-pilipinas.png',
];

const PDMU_LOGO_PATHS = [
  '/logo/pdmu-logo.png',
  '/logo/pdmu-logo.webp',
  '/pdmu-logo.png',
];

// Matches official deck ordering (Butuan City, ADN, ADS, PDI, SDN, SDS)
const DECK_PROVINCE_ORDER = [
  'Butuan City',
  'Agusan del Norte',
  'Agusan del Sur',
  'Dinagat Islands',
  'Surigao del Norte',
  'Surigao del Sur',
];

const LPMC_INDICATOR_LABELS = [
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

const MAX_ROWS_SINGLE_SLIDE = 15;
const SPLIT_FIRST_SLIDE_ROWS = 12;

type RoadClassification =
  | 'Provincial Road'
  | 'City Road'
  | 'Municipal Road'
  | 'Barangay Road';

interface LrbiApiRow {
  province: string;
  classification: RoadClassification;
  municipality: string;
  enrolledKm: number;
  enrolledDisplay: string;
  targetKm: number;
  targetDisplay: string;
  compliancePercent: number;
  complianceDisplay: string;
}

interface LrbiProvincePayload {
  province: string;
  exportTitle: string;
  latestDateLabel: string;
  rows: LrbiApiRow[];
}

interface RbisSummaryRow {
  area: string;
  totalLgus: number;
  trainedLgus: number;
  actionPlanSubmitted: number;
  actionPlanRate: number;
}

interface RbisRegionalSummaryPayload {
  rows: RbisSummaryRow[];
  totals: RbisSummaryRow;
}

interface LrbiApiResponse {
  ok: boolean;
  provinces?: LrbiProvincePayload[];
  regionalSummary?: RbisRegionalSummaryPayload | null;
}

interface ChecklistRecord {
  province: string;
  lgu: string;
  checkedCount: number;
  totalChecks: number;
  lackingCount: number;
  ratingPercent: number;
  docStatuses: Array<{
    label: string;
    checked: boolean;
  }>;
}

interface ZipEntryInput {
  path: string;
  data: Uint8Array;
}

interface RichTextRun {
  text: string;
  bold?: boolean;
}

/* ===========================
   SHARED UTILITIES
=========================== */

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function cleanCellText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatAsOfDate(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatSummaryAreaLabel(area: string): string {
  return area.replace(/\s*\(HUC\)\s*/i, '').trim();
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

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png');
  });
  if (blob) {
    return new Uint8Array(await blob.arrayBuffer());
  }
  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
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

function drawRichParagraph(
  ctx: CanvasRenderingContext2D,
  runs: RichTextRun[],
  params: {
    x: number;
    y: number;
    maxWidth: number;
    fontSize: number;
    lineHeight: number;
    color: string;
    justify?: boolean;
  }
): number {
  const { x, y, maxWidth, fontSize, lineHeight, color, justify = true } = params;

  interface WordToken {
    word: string;
    bold: boolean;
    width: number;
    spaceWidth: number;
  }

  const tokens: WordToken[] = [];
  for (const run of runs) {
    const bold = Boolean(run.bold);
    ctx.font = `${bold ? '700' : '400'} ${fontSize}px sans-serif`;
    const spaceWidth = ctx.measureText(' ').width;
    const words = run.text.split(/\s+/).filter(Boolean);
    for (const word of words) {
      tokens.push({
        word,
        bold,
        width: ctx.measureText(word).width,
        spaceWidth,
      });
    }
  }

  const lines: WordToken[][] = [];
  let currentLine: WordToken[] = [];
  let currentW = 0;

  for (const tok of tokens) {
    const gap = currentLine.length > 0 ? currentLine[currentLine.length - 1].spaceWidth : 0;
    if (currentLine.length > 0 && currentW + gap + tok.width > maxWidth) {
      lines.push(currentLine);
      currentLine = [tok];
      currentW = tok.width;
    } else {
      currentLine.push(tok);
      currentW += gap + tok.width;
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  let cursorY = y;
  lines.forEach((line, lineIdx) => {
    const isLastLine = lineIdx === lines.length - 1;
    const wordsWidth = line.reduce((acc, w) => acc + w.width, 0);
    const defaultSpaces = line
      .slice(0, -1)
      .reduce((acc, w) => acc + w.spaceWidth, 0);
    const gapCount = line.length - 1;
    const extraPerGap =
      justify && !isLastLine && gapCount > 0
        ? Math.min(18, Math.max(0, (maxWidth - wordsWidth - defaultSpaces) / gapCount))
        : 0;

    let cursorX = x;
    line.forEach((tok, idx) => {
      ctx.font = `${tok.bold ? '700' : '400'} ${fontSize}px sans-serif`;
      ctx.fillText(tok.word, cursorX, cursorY);
      cursorX += tok.width;
      if (idx < gapCount) {
        cursorX += tok.spaceWidth + extraPerGap;
      }
    });
    cursorY += lineHeight;
  });

  return cursorY;
}

function drawThreeLogosRow(
  ctx: CanvasRenderingContext2D,
  startX: number,
  logoY: number,
  logoSize: number,
  logoGap: number,
  dilgImg: HTMLImageElement | null,
  bpImg: HTMLImageElement | null,
  pdmuImg: HTMLImageElement | null,
  borderColor = '#0b5d7f'
) {
  const activeLogos = [
    { img: dilgImg, fallback: 'DILG' },
    ...(bpImg ? [{ img: bpImg, fallback: 'BP' }] : []),
    { img: pdmuImg, fallback: 'PDMU' },
  ];

  activeLogos.forEach((logo, idx) => {
    const lx = startX + idx * (logoSize + logoGap);
    if (logo.img) {
      ctx.drawImage(logo.img, lx, logoY, logoSize, logoSize);
    } else {
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, lx, logoY, logoSize, logoSize, 8);
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = borderColor;
      ctx.font = '900 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(logo.fallback, lx + logoSize / 2, logoY + logoSize / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
  });
}

function getThreeLogosRowWidth(
  logoSize: number,
  logoGap: number,
  bpImg: HTMLImageElement | null
): number {
  const count = bpImg ? 3 : 2;
  return count * logoSize + (count - 1) * logoGap;
}

/* ===========================
   PURE-TS ZIP BUILDER (ZERO DEPENDENCIES)
=========================== */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBlob(files: ZipEntryInput[]): Blob {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const prepared = files.map((file) => {
    const nameBytes = encoder.encode(file.path);
    return {
      nameBytes,
      data: file.data,
      crc: computeCrc32(file.data),
      localOffset: 0,
    };
  });

  let localTotal = 0;
  let cdTotal = 0;
  for (const item of prepared) {
    item.localOffset = localTotal;
    localTotal += 30 + item.nameBytes.length + item.data.length;
    cdTotal += 46 + item.nameBytes.length;
  }

  const totalSize = localTotal + cdTotal + 22;
  const buffer = new ArrayBuffer(totalSize);
  const out = new Uint8Array(buffer);
  const view = new DataView(buffer);

  let offset = 0;
  for (const item of prepared) {
    view.setUint32(offset, 0x04034b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 0x0800, true);
    view.setUint16(offset + 8, 0, true);
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, item.crc, true);
    view.setUint32(offset + 18, item.data.length, true);
    view.setUint32(offset + 22, item.data.length, true);
    view.setUint16(offset + 26, item.nameBytes.length, true);
    view.setUint16(offset + 28, 0, true);
    offset += 30;
    out.set(item.nameBytes, offset);
    offset += item.nameBytes.length;
    out.set(item.data, offset);
    offset += item.data.length;
  }

  const cdStart = offset;
  for (const item of prepared) {
    view.setUint32(offset, 0x02014b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 20, true);
    view.setUint16(offset + 8, 0x0800, true);
    view.setUint16(offset + 10, 0, true);
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, item.crc, true);
    view.setUint32(offset + 20, item.data.length, true);
    view.setUint32(offset + 24, item.data.length, true);
    view.setUint16(offset + 28, item.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true);
    view.setUint16(offset + 32, 0, true);
    view.setUint16(offset + 34, 0, true);
    view.setUint16(offset + 36, 0, true);
    view.setUint32(offset + 38, 0, true);
    view.setUint32(offset + 42, item.localOffset, true);
    offset += 46;
    out.set(item.nameBytes, offset);
    offset += item.nameBytes.length;
  }

  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, prepared.length, true);
  view.setUint16(offset + 10, prepared.length, true);
  view.setUint32(offset + 12, cdTotal, true);
  view.setUint32(offset + 16, cdStart, true);
  view.setUint16(offset + 20, 0, true);

  return new Blob([buffer], { type: 'application/zip' });
}

/* ===========================
   SHARED DECK WATERMARKS & BADGES
=========================== */

function drawBridgeWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  towerRatioX = 0.635
) {
  ctx.save();
  ctx.globalAlpha = 0.085;
  ctx.fillStyle = '#0b5d7f';
  ctx.strokeStyle = '#0b5d7f';

  const towerX = width * towerRatioX;
  const towerW = 36;
  ctx.fillRect(towerX, 0, towerW, height * 0.94);
  ctx.fillRect(towerX + 74, 0, towerW, height * 0.94);
  ctx.fillRect(towerX - 6, height * 0.14, towerW * 2 + 86, 22);
  ctx.fillRect(towerX - 6, height * 0.62, towerW * 2 + 86, 20);

  ctx.lineWidth = 4;
  for (let i = 0; i < 10; i++) {
    const startY = 38 + i * 28;
    ctx.beginPath();
    ctx.moveTo(towerX + 110, startY);
    ctx.lineTo(width, startY + 120 + i * 24);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(towerX, startY + 20);
    ctx.lineTo(width * Math.max(0.15, towerRatioX - 0.38), height * 0.92);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(width * 0.22, height * 0.95);
  ctx.lineTo(width, height * 0.91);
  ctx.lineTo(width, height);
  ctx.lineTo(width * 0.22, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBuildingWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  ctx.save();
  ctx.strokeStyle = '#c5c3a8';
  ctx.fillStyle = '#d7d5bc';

  // Left angled architectural tower
  ctx.globalAlpha = 0.24;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(350, 0);
  ctx.lineTo(860, 560);
  ctx.lineTo(290, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    ctx.beginPath();
    ctx.moveTo(t * 350, 0);
    ctx.lineTo(290 + t * 570, height - t * 520);
    ctx.stroke();
  }
  for (let j = 0; j < 10; j++) {
    const yLeft = 90 + j * 95;
    ctx.beginPath();
    ctx.moveTo(0, yLeft);
    ctx.lineTo(840 - j * 30, yLeft - 140);
    ctx.stroke();
  }

  // Right angled architectural tower
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.moveTo(width, 0);
  ctx.lineTo(width - 140, 0);
  ctx.lineTo(1260, 360);
  ctx.lineTo(1490, 860);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    ctx.beginPath();
    ctx.moveTo(1260 + t * 660, 360 - t * 360);
    ctx.lineTo(1490 + t * 430, 860 + t * 220);
    ctx.stroke();
  }

  // Bottom center-right subtle tower corner
  ctx.globalAlpha = 0.16;
  ctx.beginPath();
  ctx.moveTo(790, height);
  ctx.lineTo(1115, 865);
  ctx.lineTo(1250, height);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawLpmcSoftDotGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  ctx.save();
  ctx.fillStyle = '#f3d5db';
  ctx.globalAlpha = 0.45;
  for (let gx = 40; gx < width; gx += 48) {
    for (let gy = 40; gy < height; gy += 48) {
      ctx.fillRect(gx, gy, 3, 3);
    }
  }
  ctx.restore();
}

function drawLpmcFyPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fyLabel: string,
  fontSize: number
) {
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#9d174d');
  grad.addColorStop(0.45, '#e11d48');
  grad.addColorStop(1, '#ff5c5c');
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, x, y, w, h, h / 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `500 ${fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fyLabel, x + w / 2, y + h / 2 + 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawLpmcStackedBrand(
  ctx: CanvasRenderingContext2D,
  x: number,
  startY: number,
  fontSize: number,
  lineHeight: number
) {
  const lines: Array<{ first: string; rest: string; allBold?: boolean }> = [
    { first: 'L', rest: 'ocal' },
    { first: 'P', rest: 'roject' },
    { first: 'M', rest: 'onitoring' },
    { first: 'C', rest: 'ommittee' },
    { first: 'Functionality', rest: '', allBold: true },
  ];

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  lines.forEach((item, idx) => {
    const ly = startY + idx * lineHeight;
    if (item.allBold) {
      ctx.font = `700 ${fontSize}px sans-serif`;
      ctx.fillText(item.first, x, ly);
    } else {
      ctx.font = `700 ${fontSize}px sans-serif`;
      ctx.fillText(item.first, x, ly);
      const fw = ctx.measureText(item.first).width;
      ctx.font = `400 ${fontSize}px sans-serif`;
      ctx.fillText(item.rest, x + fw, ly);
    }
  });
}

function drawStylizedLrbiEyebrow(
  ctx: CanvasRenderingContext2D,
  startX: number,
  y: number,
  fontSize = 30
) {
  const segments: Array<{ text: string; bold: boolean }> = [
    { text: 'L', bold: true },
    { text: 'OCAL ', bold: false },
    { text: 'R', bold: true },
    { text: 'OADS & ', bold: false },
    { text: 'B', bold: true },
    { text: 'RIDGES ', bold: false },
    { text: 'I', bold: true },
    { text: 'NVENTORY', bold: false },
  ];

  let x = startX;
  ctx.fillStyle = '#081b3b';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  for (const seg of segments) {
    ctx.font = seg.bold
      ? `800 ${fontSize + 2}px sans-serif`
      : `400 ${fontSize}px sans-serif`;
    ctx.fillText(seg.text, x, y);
    x += ctx.measureText(seg.text).width;
  }
}

function drawChamferedBannerPanel(
  ctx: CanvasRenderingContext2D,
  y: number,
  w: number,
  h: number,
  cut: number
) {
  const r = 34;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(w - cut - r, y);
  ctx.quadraticCurveTo(w - cut, y, w - cut + r * 0.7, y + r * 0.7);
  ctx.lineTo(w - r * 0.7, y + cut - r * 0.7);
  ctx.quadraticCurveTo(w, y + cut, w, y + cut + r);
  ctx.lineTo(w, y + h - cut - r);
  ctx.quadraticCurveTo(w, y + h - cut, w - r * 0.7, y + h - cut + r * 0.7);
  ctx.lineTo(w - cut + r * 0.7, y + h - r * 0.7);
  ctx.quadraticCurveTo(w - cut, y + h, w - cut - r, y + h);
  ctx.lineTo(0, y + h);
  ctx.closePath();
}

/* ===========================
   LRBI TITLE / INTRO / CLOSING SLIDES
=========================== */

async function renderLrbiTitleSlideBytes(
  asOfDate: string,
  fyLabel: string,
  dilgImg: HTMLImageElement | null,
  bpImg: HTMLImageElement | null,
  pdmuImg: HTMLImageElement | null
): Promise<Uint8Array> {
  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  ctx.fillStyle = '#fdfaf5';
  ctx.fillRect(0, 0, width, height);
  drawBridgeWatermark(ctx, width, height, 0.62);

  // Top-left 3 logos
  drawThreeLogosRow(ctx, 108, 108, 86, 12, dilgImg, bpImg, pdmuImg);

  // Top-right FY label
  ctx.fillStyle = '#081b3b';
  ctx.font = '800 72px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(fyLabel, width - 108, 174);

  // Big stacked title
  ctx.textAlign = 'left';
  ctx.fillStyle = '#081b3b';
  ctx.font = '800 132px sans-serif';
  ctx.fillText('LOCAL ROADS', 108, 448);
  ctx.fillText('& BRIDGES', 108, 590);
  ctx.fillText('INVENTORY', 108, 732);

  // Date subtitle
  const subY = 810;
  ctx.font = '400 32px sans-serif';
  const pre = 'LGU Compliance Update as of ';
  ctx.fillText(pre, 118, subY);
  const preW = ctx.measureText(pre).width;
  ctx.font = '800 32px sans-serif';
  ctx.fillText(asOfDate, 118 + preW, subY);

  return canvasToPngBytes(canvas);
}

async function renderLrbiNarrativeSlideBytes(params: {
  fyYear: string;
  paragraphs: RichTextRun[][];
  panelWidth: number;
  dilgImg: HTMLImageElement | null;
  bpImg: HTMLImageElement | null;
  pdmuImg: HTMLImageElement | null;
}): Promise<Uint8Array> {
  const { fyYear, paragraphs, panelWidth, dilgImg, bpImg, pdmuImg } = params;

  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  ctx.fillStyle = '#fdfaf5';
  ctx.fillRect(0, 0, width, height);
  drawBridgeWatermark(ctx, width, height, 0.81);

  // Top-left header
  drawStylizedLrbiEyebrow(ctx, 112, 174, 46);
  ctx.fillStyle = '#081b3b';
  ctx.font = '400 40px sans-serif';
  ctx.fillText('FY ', 112, 220);
  const fyW = ctx.measureText('FY ').width;
  ctx.font = '800 40px sans-serif';
  ctx.fillText(fyYear, 112 + fyW, 220);

  // Top-right 3 logos
  const logoSize = 90;
  const logoGap = 12;
  const logosW = getThreeLogosRowWidth(logoSize, logoGap, bpImg);
  drawThreeLogosRow(
    ctx,
    width - 108 - logosW,
    112,
    logoSize,
    logoGap,
    dilgImg,
    bpImg,
    pdmuImg
  );

  // Left-anchored pale-blue chamfered panel
  const panelY = 322;
  const panelH = 532;
  ctx.fillStyle = '#d6eaf2';
  drawChamferedBannerPanel(ctx, panelY, panelWidth, panelH, 92);
  ctx.fill();

  let cursorY = panelY + 80;
  const textX = 110;
  const textMaxW = panelWidth - 210;
  for (const para of paragraphs) {
    cursorY = drawRichParagraph(ctx, para, {
      x: textX,
      y: cursorY,
      maxWidth: textMaxW,
      fontSize: 36,
      lineHeight: 52,
      color: '#081b3b',
      justify: para.length > 1 || (para[0]?.text.length || 0) > 25,
    });
    cursorY += 38;
  }

  return canvasToPngBytes(canvas);
}

/* ===========================
   LPMC TITLE / INTRO / CLOSING SLIDES
=========================== */

async function renderLpmcTitleSlideBytes(
  asOfDate: string,
  fyLabel: string,
  dilgImg: HTMLImageElement | null,
  bpImg: HTMLImageElement | null,
  pdmuImg: HTMLImageElement | null
): Promise<Uint8Array> {
  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  ctx.fillStyle = '#fff6f6';
  ctx.fillRect(0, 0, width, height);
  drawLpmcSoftDotGrid(ctx, width, height);

  drawLpmcStackedBrand(ctx, 108, 240, 152, 152);
  drawLpmcFyPill(ctx, 1286, 108, 526, 152, fyLabel, 74);

  ctx.fillStyle = '#000000';
  ctx.font = '700 30px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LGU Compliance Status as of ${asOfDate}`, 120, 954);

  const logoSize = 86;
  const logoGap = 12;
  const logosW = getThreeLogosRowWidth(logoSize, logoGap, bpImg);
  drawThreeLogosRow(
    ctx,
    width - 114 - logosW,
    884,
    logoSize,
    logoGap,
    dilgImg,
    bpImg,
    pdmuImg,
    '#be123c'
  );

  return canvasToPngBytes(canvas);
}

async function renderLpmcNarrativeSlideBytes(params: {
  fyLabel: string;
  paragraphs: RichTextRun[][];
  dilgImg: HTMLImageElement | null;
  bpImg: HTMLImageElement | null;
  pdmuImg: HTMLImageElement | null;
}): Promise<Uint8Array> {
  const { fyLabel, paragraphs, dilgImg, bpImg, pdmuImg } = params;

  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  ctx.fillStyle = '#fff6f6';
  ctx.fillRect(0, 0, width, height);
  drawLpmcSoftDotGrid(ctx, width, height);

  // Large rounded warm-white card
  ctx.fillStyle = '#fffef9';
  drawRoundedRect(ctx, 370, 108, 1620, 864, 86);
  ctx.fill();

  // Left sidebar mini stacked LPMC title
  drawLpmcStackedBrand(ctx, 108, 148, 39, 41);

  // Bottom-left 3 logos
  drawThreeLogosRow(ctx, 108, 896, 74, 10, dilgImg, bpImg, pdmuImg, '#be123c');

  // Top-right FY pill
  drawLpmcFyPill(ctx, 1512, 108, 300, 88, fyLabel, 42);

  let cursorY = 304;
  for (const para of paragraphs) {
    const isShort = para.length === 1 && para[0].text.length < 25;
    cursorY = drawRichParagraph(ctx, para, {
      x: 452,
      y: cursorY,
      maxWidth: 1356,
      fontSize: 40,
      lineHeight: 58,
      color: '#000000',
      justify: !isShort,
    });
    cursorY += 56;
  }

  return canvasToPngBytes(canvas);
}

/* ===========================
   INFRASTRUCTURE AUDIT TITLE / INTRO / CLOSING SLIDES
=========================== */

async function renderIaTitleSlideBytes(
  asOfDate: string,
  dilgImg: HTMLImageElement | null,
  bpImg: HTMLImageElement | null,
  pdmuImg: HTMLImageElement | null
): Promise<Uint8Array> {
  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  ctx.fillStyle = '#f9f8e6';
  ctx.fillRect(0, 0, width, height);
  drawBuildingWatermark(ctx, width, height);

  // Top-left 3 logos
  drawThreeLogosRow(ctx, 108, 110, 74, 10, dilgImg, bpImg, pdmuImg, '#061534');

  // Stacked Infrastructure / Audit / Program title
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = '700 184px sans-serif';
  ctx.fillText('I', 104, 448);
  const iW = ctx.measureText('I').width;
  ctx.font = '400 184px sans-serif';
  ctx.fillText('nfrastructure', 104 + iW, 448);

  ctx.font = '700 184px sans-serif';
  ctx.fillText('A', 104, 608);
  const aW = ctx.measureText('A').width;
  ctx.font = '400 184px sans-serif';
  ctx.fillText('udit', 104 + aW, 608);

  ctx.font = '400 184px sans-serif';
  ctx.fillText('Program', 104, 766);

  // Bottom-left date line
  const dateY = 964;
  ctx.fillStyle = '#1f2937';
  ctx.font = '400 32px sans-serif';
  const pre = 'LGU Compliance Update as of ';
  ctx.fillText(pre, 108, dateY);
  const preW = ctx.measureText(pre).width;
  ctx.font = '700 32px sans-serif';
  ctx.fillText(asOfDate, 108 + preW, dateY);

  return canvasToPngBytes(canvas);
}

async function renderIaNarrativeSlideBytes(params: {
  paragraphs: RichTextRun[][];
  centerLastLine?: boolean;
  dilgImg: HTMLImageElement | null;
  bpImg: HTMLImageElement | null;
  pdmuImg: HTMLImageElement | null;
}): Promise<Uint8Array> {
  const { paragraphs, centerLastLine = false, dilgImg, bpImg, pdmuImg } = params;

  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  ctx.fillStyle = '#f9f8e6';
  ctx.fillRect(0, 0, width, height);
  drawBuildingWatermark(ctx, width, height);

  // Top-center 3 logos
  const logoSize = 74;
  const logoGap = 10;
  const logosW = getThreeLogosRowWidth(logoSize, logoGap, bpImg);
  drawThreeLogosRow(
    ctx,
    (width - logosW) / 2,
    110,
    logoSize,
    logoGap,
    dilgImg,
    bpImg,
    pdmuImg,
    '#061534'
  );

  let cursorY = 344;
  paragraphs.forEach((para, idx) => {
    const isLastCentered = centerLastLine && idx === paragraphs.length - 1;
    if (isLastCentered) {
      ctx.fillStyle = '#000000';
      ctx.font = '400 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(para.map((r) => r.text).join(''), width / 2, cursorY + 26);
      ctx.textAlign = 'left';
      cursorY += 72;
    } else {
      cursorY = drawRichParagraph(ctx, para, {
        x: 342,
        y: cursorY,
        maxWidth: 1236,
        fontSize: 42,
        lineHeight: 56,
        color: '#000000',
        justify: true,
      });
      cursorY += 68;
    }
  });

  return canvasToPngBytes(canvas);
}

/* ===========================
   1. LPMC PARSER & MATRIX RENDERER (LIGHT RED / SOFT ROSE)
=========================== */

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
  return /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(cleaned);
}

function looksLikeNonLguText(text: string): boolean {
  const cleaned = cleanCellText(text);
  const lower = cleaned.toLowerCase();
  if (!lower) return true;
  if (/^\d+(\.\d+)?%?$/.test(lower)) return true;
  if (looksLikeDateText(cleaned)) return true;
  return (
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
  );
}

function scoreLguCandidate(text: string): number {
  const cleaned = cleanCellText(text);
  if (!cleaned || looksLikeNonLguText(cleaned)) return -10;
  if (cleaned.length > 55) return -5;

  const lower = cleaned.toLowerCase();
  let score = 1;

  if (
    lower.startsWith('province of ') ||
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
    'butuan', 'cabadbaran', 'buenavista', 'carmen', 'jabonga', 'kitcharao',
    'las nieves', 'magallanes', 'nasipit', 'remedios t. romualdez', 'santiago', 'tubay',
    'bayugan', 'bunawan', 'esperanza', 'la paz', 'loreto', 'prosperidad',
    'rosario', 'san francisco', 'san luis', 'santa josefa', 'sibagat', 'talacogon',
    'trento', 'veruela', 'surigao', 'alegria', 'bacuag', 'burgos', 'claver',
    'dapa', 'del carmen', 'general luna', 'gigaquit', 'mainit', 'malimono',
    'pilar', 'placer', 'san benito', 'san isidro', 'santa monica', 'sison',
    'socorro', 'tagana-an', 'tubod', 'bislig', 'tandag', 'barobo', 'bayabas',
    'cagwait', 'cantilan', 'carrascal', 'cortes', 'hinatuan', 'lanuza', 'lianga',
    'lingig', 'madrid', 'marihatag', 'san agustin', 'san miguel', 'tagbina',
    'tago', 'basilisa', 'cagdianao', 'dinagat', 'libjo', 'san jose', 'tubajon',
  ];

  if (knownCaragaLgus.some((k) => lower.includes(k))) {
    score += 5;
  }

  return score;
}

function parseLpmcCsv(csvText: string): ChecklistRecord[] {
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
      colScore += scoreLguCandidate(cleanCellText(rows[r][col] || ''));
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
    const foundEo = norm.findIndex((c) => c === 'eo' || c.includes('executive order'));
    const foundWfp = norm.findIndex(
      (c) => c === 'wfp' || c === 'awfp' || c.includes('work and financial')
    );
    const foundTraining = norm.findIndex((c) => c === 'training');
    const foundRpmes = norm.findIndex((c) => c.includes('rpmes'));
    const foundMinutes = norm.findIndex((c) => c.includes('minutes'));
    const firstIndicator = [foundEo, foundWfp, foundTraining, foundRpmes, foundMinutes].filter(
      (idx) => idx !== -1
    );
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
  if (headerRowIndex === -1) headerRowIndex = 0;

  const nextRowNorm = (rows[headerRowIndex + 1] || []).map((c) => normalizeKey(c));
  const hasQuarterSubheaderRow = nextRowNorm.some(
    (c) => c === 'q1' || c === 'q2' || c === 'q3' || c === 'q4'
  );
  const dataStartRowIndex = hasQuarterSubheaderRow ? headerRowIndex + 2 : headerRowIndex + 1;

  let indicatorCols: number[] = [];
  if (eoColIndex >= 0) {
    const endCol = Math.min(maxCols, eoColIndex + LPMC_INDICATOR_LABELS.length);
    for (let c = eoColIndex; c < endCol; c++) indicatorCols.push(c);
  }
  if (indicatorCols.length < LPMC_INDICATOR_LABELS.length) {
    const scanned: number[] = [];
    for (let c = bestLguCol + 1; c < maxCols && scanned.length < LPMC_INDICATOR_LABELS.length; c++) {
      let binaryCount = 0;
      for (let r = dataStartRowIndex; r < rows.length; r++) {
        const v = cleanCellText(rows[r][c] || '').toLowerCase();
        if (!v || v === '1' || v === '0' || v === 'yes' || v === 'no') binaryCount++;
      }
      if (binaryCount > 0) scanned.push(c);
    }
    if (scanned.length > indicatorCols.length) indicatorCols = scanned;
  }

  let provinceColIndex = -1;
  for (let col = 0; col < maxCols; col++) {
    if (col === bestLguCol || indicatorCols.includes(col)) continue;
    let provMatches = 0;
    for (let r = 0; r < rows.length; r++) {
      if (matchKnownProvince(rows[r][col] || '')) provMatches++;
    }
    if (provMatches > 0) {
      provinceColIndex = col;
      break;
    }
  }

  let ratingColIndex = -1;
  for (let col = 0; col < maxCols; col++) {
    if (col === bestLguCol || col === provinceColIndex || indicatorCols.includes(col)) continue;
    let pctMatches = 0;
    for (let r = dataStartRowIndex; r < rows.length; r++) {
      if (parsePercentValue(rows[r][col] || '') !== null) pctMatches++;
    }
    if (pctMatches >= 2) {
      ratingColIndex = col;
      break;
    }
  }

  let currentProvince = 'Agusan del Norte';
  const results: ChecklistRecord[] = [];
  const seenKeys = new Set<string>();

  for (let r = dataStartRowIndex; r < rows.length; r++) {
    const row = rows[r];
    const nameCell = cleanCellText(row[bestLguCol] || '');
    if (!nameCell) continue;
    const lowerName = nameCell.toLowerCase();
    if (
      lowerName === 'average' ||
      lowerName.startsWith('average') ||
      lowerName.startsWith('total') ||
      lowerName.startsWith('grand total')
    ) {
      continue;
    }

    if (provinceColIndex !== -1) {
      const pVal = matchKnownProvince(row[provinceColIndex] || '');
      if (pVal) currentProvince = pVal;
    }
    const inferredFromName = matchKnownProvince(nameCell);
    if (inferredFromName) currentProvince = inferredFromName;
    if (scoreLguCandidate(nameCell) <= 0) continue;

    const isButuanRow =
      isButuanCity(nameCell) ||
      (provinceColIndex !== -1 && isButuanCity(row[provinceColIndex] || ''));
    const recordProvince = isButuanRow ? 'Butuan City' : inferredFromName || currentProvince;
    const dedupeKey = `${normalizeKey(recordProvince)}::${normalizeKey(nameCell)}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const docStatuses: Array<{ label: string; checked: boolean }> = [];
    let checkedCount = 0;
    for (let i = 0; i < LPMC_INDICATOR_LABELS.length; i++) {
      const col = indicatorCols[i];
      const cellVal = col !== undefined ? cleanCellText(row[col] || '') : '';
      const checked = isCheckedCell(cellVal);
      if (checked) checkedCount++;
      docStatuses.push({ label: LPMC_INDICATOR_LABELS[i], checked });
    }

    const totalChecks = docStatuses.length;
    const lackingCount = Math.max(0, totalChecks - checkedCount);
    let parsedRating = ratingColIndex >= 0 ? parsePercentValue(row[ratingColIndex] || '') : null;
    if (parsedRating === null) {
      for (let col = 0; col < row.length; col++) {
        if (col === bestLguCol || col === provinceColIndex || indicatorCols.includes(col)) continue;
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

    results.push({
      province: recordProvince,
      lgu: nameCell,
      checkedCount,
      totalChecks,
      lackingCount,
      ratingPercent: computedPercent,
      docStatuses,
    });
  }

  return results;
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

async function renderLpmcProvincePngBytes(
  provinceName: string,
  provinceRecords: ChecklistRecord[],
  asOfDate: string,
  dilgImg: HTMLImageElement | null,
  pdmuImg: HTMLImageElement | null
): Promise<Uint8Array> {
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
  if (!ctx) return new Uint8Array(0);

  const avgRating =
    provinceRecords.reduce((acc, r) => acc + r.ratingPercent, 0) / rowCount;
  const totalLacking = provinceRecords.reduce((acc, r) => acc + r.lackingCount, 0);

  ctx.fillStyle = '#fff8f8';
  ctx.fillRect(0, 0, width, height);

  const bannerH = 196;
  ctx.fillStyle = '#ffe4e6';
  ctx.fillRect(0, 0, width, bannerH);
  ctx.fillStyle = '#be123c';
  ctx.fillRect(0, bannerH - 6, width, 6);

  const logoSize = 84;
  const logoY = 54;
  [
    { x: 48, img: dilgImg, label: 'DILG' },
    { x: 146, img: pdmuImg, label: 'PDMU' },
  ].forEach((logo) => {
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, logo.x, logoY, logoSize, logoSize, 16);
    ctx.fill();
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (logo.img) {
      ctx.drawImage(logo.img, logo.x + 6, logoY + 6, logoSize - 12, logoSize - 12);
    } else {
      ctx.fillStyle = '#881337';
      ctx.font = '900 18px sans-serif';
      ctx.fillText(logo.label, logo.x + 16, logoY + 48);
    }
  });

  const badgeText = 'DILG CARAGA • PROVINCE LPMC MATRIX';
  ctx.font = '800 13px sans-serif';
  const badgeW = Math.max(340, Math.ceil(ctx.measureText(badgeText).width) + 36);
  ctx.fillStyle = '#be123c';
  drawRoundedRect(ctx, 254, 42, badgeW, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(badgeText, 272, 62);

  ctx.fillStyle = '#881337';
  ctx.font = '900 40px sans-serif';
  ctx.fillText(provinceName, 254, 118);

  ctx.fillStyle = '#9f1239';
  ctx.font = '600 19px sans-serif';
  ctx.fillText(
    `Local Project Monitoring Committee Summary • As of ${asOfDate}`,
    254,
    152
  );

  const statW = 330;
  const statH = 116;
  const statX = width - statW - 48;
  const statY = 38;
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, statX, statY, statW, statH, 16);
  ctx.fill();
  ctx.strokeStyle = '#fda4af';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#be123c';
  ctx.font = '800 13px sans-serif';
  ctx.fillText('COMPLIANCE RATING', statX + 22, statY + 30);
  ctx.fillStyle = '#881337';
  ctx.font = '900 38px sans-serif';
  ctx.fillText(`${avgRating.toFixed(2)}%`, statX + 22, statY + 72);
  ctx.fillStyle = '#9f1239';
  ctx.font = '600 15px sans-serif';
  ctx.fillText(`${rowCount} LGUs • ${totalLacking} Total Lacking Items`, statX + 22, statY + 100);

  const tableX = 48;
  const tableW = width - 96;
  const lguColW = 310;
  const ratingColW = 150;
  const indAreaW = tableW - lguColW - ratingColW;
  const indColW = indAreaW / 11;
  const shortHeaders = [
    'EO', 'WFP', 'Training',
    'RPMES Q1', 'RPMES Q2', 'RPMES Q3', 'RPMES Q4',
    'Min Q1', 'Min Q2', 'Min Q3', 'Min Q4',
  ];

  ctx.fillStyle = '#be123c';
  drawRoundedRect(ctx, tableX, tableTop, tableW, headerRowH, 12);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px sans-serif';
  ctx.fillText('LGU / CITY / MUNICIPALITY', tableX + 18, tableTop + 40);
  for (let i = 0; i < 11; i++) {
    const cx = tableX + lguColW + i * indColW;
    ctx.textAlign = 'center';
    ctx.font = '800 14px sans-serif';
    ctx.fillText(shortHeaders[i], cx + indColW / 2, tableTop + 40);
  }
  ctx.textAlign = 'center';
  ctx.font = '800 15px sans-serif';
  ctx.fillText('RATING', tableX + lguColW + indAreaW + ratingColW / 2, tableTop + 40);
  ctx.textAlign = 'left';

  provinceRecords.forEach((rec, idx) => {
    const ry = tableTop + headerRowH + 8 + idx * rowH;
    const innerH = rowH - 6;

    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#fff5f5';
    drawRoundedRect(ctx, tableX, ry, tableW, innerH, 8);
    ctx.fill();
    ctx.strokeStyle = '#fecdd3';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 16px sans-serif';
    const lguText = rec.lgu.length > 28 ? `${rec.lgu.slice(0, 27)}…` : rec.lgu;
    ctx.fillText(lguText, tableX + 18, ry + innerH / 2 + 5);

    for (let i = 0; i < 11; i++) {
      const doc = rec.docStatuses[i];
      const cellX = tableX + lguColW + i * indColW + 6;
      const cellW = Math.max(24, indColW - 12);
      drawCheckBadge(ctx, Boolean(doc?.checked), cellX, ry + 6, cellW, Math.max(24, innerH - 12));
    }

    ctx.fillStyle = '#881337';
    ctx.font = '800 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${rec.ratingPercent.toFixed(1)}%`,
      tableX + lguColW + indAreaW + ratingColW / 2,
      ry + innerH / 2 + 5
    );
    ctx.textAlign = 'left';
  });

  return canvasToPngBytes(canvas);
}

/* ===========================
   2. INFRASTRUCTURE AUDIT PARSER & MATRIX RENDERER (DEEP NAVY)
=========================== */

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

function isIaChecklistHeaderCell(normHeader: string): boolean {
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

function parseIaCsv(csvText: string): ChecklistRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  let checklistHeaderRowIndex = -1;
  let lguColIndex = -1;
  let provinceColIndex = -1;
  let ratingColIndex = -1;

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const norm = rows[i].map((c) => normalizeKey(c));
    if (provinceColIndex === -1) {
      const foundProv = norm.findIndex((c) => c === 'province' || c.includes('province name'));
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
      const foundRating = norm.findIndex((c) => c.includes('rating') || c.includes('percent') || c === '%');
      if (foundRating !== -1) ratingColIndex = foundRating;
    }
    const checklistMatches = norm.filter((c) => isIaChecklistHeaderCell(c)).length;
    if (checklistMatches >= 2 && checklistHeaderRowIndex === -1) {
      checklistHeaderRowIndex = i;
    }
  }

  if (lguColIndex === -1) lguColIndex = provinceColIndex !== -1 ? provinceColIndex : 0;
  if (checklistHeaderRowIndex === -1) checklistHeaderRowIndex = 0;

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
    if (form2bColIndex !== -1 && col > form2bColIndex) break;
    if (col === lguColIndex || col === provinceColIndex || col === ratingColIndex) continue;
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
    if (col > lguColIndex || isIaChecklistHeaderCell(hKey)) {
      candidateCols.push(col);
    }
  }

  const itemLabels = candidateCols.map(
    (col, idx) => cleanCellText(headerRow[col] || '') || `Audit Requirement ${idx + 1}`
  );

  let currentProvince = 'Agusan del Norte';
  const results: ChecklistRecord[] = [];

  for (let r = checklistHeaderRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (provinceColIndex !== -1 && provinceColIndex !== lguColIndex) {
      const provVal = cleanCellText(row[provinceColIndex] || '');
      if (provVal && !isButuanCity(provVal)) {
        currentProvince = matchKnownProvince(provVal) || provVal;
      }
    }

    const nameCell = cleanCellText(row[lguColIndex] || '');
    if (!nameCell || isSummaryOrRateRowName(nameCell)) continue;

    if (isProvinceSummaryRowName(nameCell)) {
      const matched = matchKnownProvince(nameCell);
      if (matched) currentProvince = matched;
      continue;
    }

    const otherCellsText = row.filter((_, idx) => idx !== lguColIndex).join('').trim();
    const isAllCapsSectionHeader =
      nameCell === nameCell.toUpperCase() &&
      !isButuanCity(nameCell) &&
      !nameCell.toLowerCase().includes('plgu') &&
      !nameCell.toLowerCase().includes('city') &&
      !nameCell.toLowerCase().includes('municipality') &&
      otherCellsText.length === 0;
    if (isAllCapsSectionHeader) {
      currentProvince = matchKnownProvince(nameCell) || nameCell;
      continue;
    }

    const isButuanRow =
      isButuanCity(nameCell) ||
      (provinceColIndex !== -1 && isButuanCity(row[provinceColIndex] || ''));
    const recordProvince = isButuanRow ? 'Butuan City' : currentProvince;

    const docStatuses: Array<{ label: string; checked: boolean }> = [];
    let checkedCount = 0;
    for (let i = 0; i < candidateCols.length; i++) {
      const cellVal = cleanCellText(row[candidateCols[i]] || '');
      const checked = isCheckedCell(cellVal);
      if (checked) checkedCount++;
      docStatuses.push({ label: itemLabels[i] || `Item ${i + 1}`, checked });
    }

    const totalChecks = Math.max(docStatuses.length, 1);
    const lackingCount = Math.max(0, totalChecks - checkedCount);
    const ratingPercent = Number(((checkedCount / totalChecks) * 100).toFixed(2));

    results.push({
      province: recordProvince,
      lgu: nameCell,
      checkedCount,
      totalChecks,
      lackingCount,
      ratingPercent,
      docStatuses,
    });
  }

  return results;
}

async function renderIaProvincePngBytes(
  provinceName: string,
  provinceRecords: ChecklistRecord[],
  asOfDate: string,
  dilgImg: HTMLImageElement | null,
  pdmuImg: HTMLImageElement | null
): Promise<Uint8Array> {
  const indicatorCount = Math.max(1, provinceRecords[0]?.docStatuses.length || 1);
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
  if (!ctx) return new Uint8Array(0);

  const avgRating =
    provinceRecords.reduce((acc, r) => acc + r.ratingPercent, 0) / rowCount;
  const totalLacking = provinceRecords.reduce((acc, r) => acc + r.lackingCount, 0);

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, width, height);

  const bannerH = 196;
  ctx.fillStyle = '#061534';
  ctx.fillRect(0, 0, width, bannerH);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, bannerH - 6, width, 6);

  const logoSize = 84;
  const logoY = 54;
  [
    { x: 48, img: dilgImg, label: 'DILG' },
    { x: 146, img: pdmuImg, label: 'PDMU' },
  ].forEach((logo) => {
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, logo.x, logoY, logoSize, logoSize, 16);
    ctx.fill();
    if (logo.img) {
      ctx.drawImage(logo.img, logo.x + 6, logoY + 6, logoSize - 12, logoSize - 12);
    } else {
      ctx.fillStyle = '#061534';
      ctx.font = '900 18px sans-serif';
      ctx.fillText(logo.label, logo.x + 16, logoY + 48);
    }
  });

  const badgeText = 'DILG CARAGA • PROVINCE INFRASTRUCTURE AUDIT MATRIX';
  ctx.font = '800 13px sans-serif';
  const badgeW = Math.max(430, Math.ceil(ctx.measureText(badgeText).width) + 36);
  ctx.fillStyle = '#f59e0b';
  drawRoundedRect(ctx, 254, 42, badgeW, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#061534';
  ctx.fillText(badgeText, 272, 62);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px sans-serif';
  ctx.fillText(formatProvinceOptionLabel(provinceName), 254, 118);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 19px sans-serif';
  ctx.fillText(`Infrastructure Audit Summary • As of ${asOfDate}`, 254, 152);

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
  ctx.fillText(`${avgRating.toFixed(2)}%`, statX + 22, statY + 72);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 15px sans-serif';
  ctx.fillText(`${rowCount} LGUs • ${totalLacking} Total Lacking Items`, statX + 22, statY + 100);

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
    const rawLabel = provinceRecords[0]?.docStatuses[i]?.label || `Item ${i + 1}`;
    const shortLabel = rawLabel.length > 10 ? `Item ${i + 1}` : rawLabel;
    const cx = tableX + lguColW + i * indColW;
    ctx.textAlign = 'center';
    ctx.font = '800 13px sans-serif';
    ctx.fillText(shortLabel, cx + indColW / 2, tableTop + 40);
  }
  ctx.textAlign = 'center';
  ctx.font = '800 15px sans-serif';
  ctx.fillText('RATING', tableX + lguColW + indAreaW + ratingColW / 2, tableTop + 40);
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
      drawCheckBadge(ctx, Boolean(doc?.checked), cellX, ry + 6, cellW, Math.max(22, innerH - 12));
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

  return canvasToPngBytes(canvas);
}

/* ===========================
   3. LRBI DATA SLIDES (SUMMARY + 5 PROVINCES)
=========================== */

function getLrbiSlideRowFill(classification: RoadClassification): string {
  switch (classification) {
    case 'Provincial Road':
      return '#dff2ff';
    case 'City Road':
      return '#fef8db';
    case 'Municipal Road':
      return '#d9f7e6';
    case 'Barangay Road':
      return '#f6c4c8';
  }
}

async function renderLrbiActionPlanSummaryBytes(
  summary: RbisRegionalSummaryPayload,
  asOfDate: string,
  dilgImg: HTMLImageElement | null,
  bpImg: HTMLImageElement | null,
  pdmuImg: HTMLImageElement | null
): Promise<Uint8Array> {
  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  ctx.fillStyle = '#fdfaf5';
  ctx.fillRect(0, 0, width, height);

  const topGrad = ctx.createLinearGradient(0, 0, 0, 215);
  topGrad.addColorStop(0, 'rgba(130, 126, 120, 0.36)');
  topGrad.addColorStop(0.55, 'rgba(190, 186, 180, 0.12)');
  topGrad.addColorStop(1, 'rgba(253, 250, 245, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, 215);

  drawBridgeWatermark(ctx, width, height);

  drawStylizedLrbiEyebrow(ctx, 112, 130, 28);
  ctx.fillStyle = '#0f2744';
  ctx.font = '400 23px sans-serif';
  const prefix = 'Update as of ';
  ctx.fillText(prefix, 112, 156);
  const prefixW = ctx.measureText(prefix).width;
  ctx.font = '700 23px sans-serif';
  ctx.fillText(asOfDate, 112 + prefixW, 156);

  const logoSize = 60;
  const logoGap = 10;
  const logosW = getThreeLogosRowWidth(logoSize, logoGap, bpImg);
  drawThreeLogosRow(ctx, width - 96 - logosW, 102, logoSize, logoGap, dilgImg, bpImg, pdmuImg);

  ctx.fillStyle = '#0b5d7f';
  ctx.font = '800 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUMMARY OF RBIS ACTION PLAN SUBMISSION', width / 2, 290);

  const tableX = 186;
  const tableW = width - tableX * 2;
  const tableTop = 336;
  const headerH = 92;
  const rowCount = Math.max(1, summary.rows.length);
  const rowH = Math.min(64, Math.max(52, Math.floor(384 / rowCount)));
  const totalRowH = 64;
  const totalTableH = headerH + rowCount * rowH + totalRowH;

  const colWidths = [
    Math.round(tableW * 0.246),
    Math.round(tableW * 0.222),
    Math.round(tableW * 0.266),
    tableW -
      Math.round(tableW * 0.246) -
      Math.round(tableW * 0.222) -
      Math.round(tableW * 0.266),
  ];
  const colX = [
    tableX,
    tableX + colWidths[0],
    tableX + colWidths[0] + colWidths[1],
    tableX + colWidths[0] + colWidths[1] + colWidths[2],
  ];

  const leftColBg = '#dbf0fd';
  const rightColBg = '#8ec5e8';
  const borderColor = '#1e6091';

  ctx.fillStyle = leftColBg;
  ctx.fillRect(colX[0], tableTop, colWidths[0] + colWidths[1], headerH);
  ctx.fillStyle = rightColBg;
  ctx.fillRect(colX[2], tableTop, colWidths[2] + colWidths[3], headerH);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(colX[0], tableTop, colWidths[0], headerH);
  ctx.strokeRect(colX[1], tableTop, colWidths[1], headerH);
  ctx.strokeRect(colX[2], tableTop, colWidths[2] + colWidths[3], headerH);

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 28px sans-serif';
  ctx.fillText('Total No. of LGUs', colX[1] + colWidths[1] / 2, tableTop + headerH / 2);

  const mergedCenterX = colX[2] + (colWidths[2] + colWidths[3]) / 2;
  ctx.font = '700 30px sans-serif';
  ctx.fillText('Action Plan Submitted of', mergedCenterX, tableTop + headerH / 2 - 18);
  ctx.fillText('Trained LGUs', mergedCenterX, tableTop + headerH / 2 + 20);

  summary.rows.forEach((row, idx) => {
    const ry = tableTop + headerH + idx * rowH;
    ctx.fillStyle = leftColBg;
    ctx.fillRect(colX[0], ry, colWidths[0] + colWidths[1], rowH);
    ctx.fillStyle = rightColBg;
    ctx.fillRect(colX[2], ry, colWidths[2] + colWidths[3], rowH);

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    for (let c = 0; c < 4; c++) ctx.strokeRect(colX[c], ry, colWidths[c], rowH);

    ctx.fillStyle = '#000000';
    ctx.font = '700 30px sans-serif';
    ctx.fillText(formatSummaryAreaLabel(row.area), colX[0] + colWidths[0] / 2, ry + rowH / 2);

    ctx.font = '700 40px sans-serif';
    ctx.fillText(String(row.totalLgus), colX[1] + colWidths[1] / 2, ry + rowH / 2 + 2);
    ctx.fillText(String(row.actionPlanSubmitted), colX[2] + colWidths[2] / 2, ry + rowH / 2 + 2);
    ctx.fillText(`${row.actionPlanRate.toFixed(2)}%`, colX[3] + colWidths[3] / 2, ry + rowH / 2 + 2);
  });

  const totalY = tableTop + headerH + rowCount * rowH;
  ctx.fillStyle = leftColBg;
  ctx.fillRect(colX[0], totalY, colWidths[0] + colWidths[1], totalRowH);
  ctx.fillStyle = rightColBg;
  ctx.fillRect(colX[2], totalY, colWidths[2] + colWidths[3], totalRowH);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  for (let c = 0; c < 4; c++) ctx.strokeRect(colX[c], totalY, colWidths[c], totalRowH);

  ctx.fillStyle = '#000000';
  ctx.font = '400 32px sans-serif';
  ctx.fillText('Total', colX[0] + colWidths[0] / 2, totalY + totalRowH / 2);

  ctx.font = '700 42px sans-serif';
  ctx.fillText(String(summary.totals.totalLgus), colX[1] + colWidths[1] / 2, totalY + totalRowH / 2 + 2);
  ctx.fillText(
    String(summary.totals.actionPlanSubmitted),
    colX[2] + colWidths[2] / 2,
    totalY + totalRowH / 2 + 2
  );
  ctx.fillText(
    `${summary.totals.actionPlanRate.toFixed(2)}%`,
    colX[3] + colWidths[3] / 2,
    totalY + totalRowH / 2 + 2
  );

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(tableX, tableTop, tableW, totalTableH);

  return canvasToPngBytes(canvas);
}

async function renderLrbiProvinceSlideBytes(params: {
  title: string;
  asOfDate: string;
  rows: LrbiApiRow[];
  dilgImg: HTMLImageElement | null;
  bpImg: HTMLImageElement | null;
  pdmuImg: HTMLImageElement | null;
}): Promise<Uint8Array> {
  const { title, asOfDate, rows, dilgImg, bpImg, pdmuImg } = params;

  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  ctx.fillStyle = '#fdfaf5';
  ctx.fillRect(0, 0, width, height);
  drawBridgeWatermark(ctx, width, height);

  const marginX = 108;
  const tableW = width - marginX * 2;

  ctx.fillStyle = '#0b5d7f';
  ctx.font = '900 58px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title.toUpperCase(), marginX, 122);

  ctx.font = '800 26px sans-serif';
  ctx.fillText('CONSOLIDATED ACCOMPLISHMENT REPORT ON ROAD INVENTORY UPDATING', marginX, 164);

  ctx.fillStyle = '#1e293b';
  ctx.font = '500 22px sans-serif';
  const prefix = 'Update as of ';
  ctx.fillText(prefix, marginX, 198);
  const prefixW = ctx.measureText(prefix).width;
  ctx.font = '800 22px sans-serif';
  ctx.fillText(asOfDate, marginX + prefixW, 198);

  const logoSize = 54;
  const logoGap = 10;
  const logosW = getThreeLogosRowWidth(logoSize, logoGap, bpImg);
  drawThreeLogosRow(ctx, width - marginX - logosW, 74, logoSize, logoGap, dilgImg, bpImg, pdmuImg);

  const tableTop = 230;
  const legendY = 1036;
  const maxTableBottom = 972;
  const headerH = 140;
  const availRowsH = maxTableBottom - (tableTop + headerH);
  const rowCount = Math.max(1, rows.length);
  const rowH = Math.min(72, Math.max(40, Math.floor(availRowsH / rowCount)));
  const totalTableH = headerH + rowCount * rowH;

  const colWidths = [
    Math.round(tableW * 0.238),
    Math.round(tableW * 0.274),
    Math.round(tableW * 0.286),
    tableW -
      Math.round(tableW * 0.238) -
      Math.round(tableW * 0.274) -
      Math.round(tableW * 0.286),
  ];
  const colX = [
    marginX,
    marginX + colWidths[0],
    marginX + colWidths[0] + colWidths[1],
    marginX + colWidths[0] + colWidths[1] + colWidths[2],
  ];

  ctx.fillStyle = '#0b5d7f';
  ctx.fillRect(marginX, tableTop, tableW, headerH);

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.5;
  for (let c = 1; c < 4; c++) {
    ctx.beginPath();
    ctx.moveTo(colX[c], tableTop);
    ctx.lineTo(colX[c], tableTop + headerH);
    ctx.stroke();
  }

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 27px sans-serif';
  ctx.fillText('Road Classification', colX[0] + colWidths[0] / 2, tableTop + headerH / 2);
  ctx.fillText('City/Municipality', colX[1] + colWidths[1] / 2, tableTop + headerH / 2);
  ctx.font = '500 24px sans-serif';
  ctx.fillText('Actual Accomplished', colX[2] + colWidths[2] / 2, tableTop + headerH / 2 - 16);
  ctx.fillText('Overall Length (km) Enrolled', colX[2] + colWidths[2] / 2, tableTop + headerH / 2 + 18);
  ctx.font = '500 27px sans-serif';
  ctx.fillText('Compliance Rating', colX[3] + colWidths[3] / 2, tableTop + headerH / 2);

  const groups: Array<{
    classification: RoadClassification;
    startIdx: number;
    count: number;
  }> = [];
  rows.forEach((row, idx) => {
    const prev = groups[groups.length - 1];
    if (prev && prev.classification === row.classification) {
      prev.count++;
    } else {
      groups.push({ classification: row.classification, startIdx: idx, count: 1 });
    }
  });

  const cellFontSize = rowH <= 46 ? 21 : rowH <= 54 ? 23 : 25;
  rows.forEach((row, idx) => {
    const ry = tableTop + headerH + idx * rowH;
    ctx.fillStyle = getLrbiSlideRowFill(row.classification);
    ctx.fillRect(colX[1], ry, tableW - colWidths[0], rowH);

    ctx.strokeStyle = '#0b5d7f';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(colX[1], ry + rowH);
    ctx.lineTo(marginX + tableW, ry + rowH);
    ctx.stroke();

    for (let c = 2; c < 4; c++) {
      ctx.beginPath();
      ctx.moveTo(colX[c], ry);
      ctx.lineTo(colX[c], ry + rowH);
      ctx.stroke();
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = `500 ${cellFontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const displayLgu =
      row.municipality.toLowerCase() === 'remedios t. romualdez'
        ? 'RTR'
        : row.municipality;
    ctx.fillText(displayLgu, colX[1] + colWidths[1] / 2, ry + rowH / 2);
    ctx.fillText(row.enrolledDisplay, colX[2] + colWidths[2] / 2, ry + rowH / 2);
    ctx.fillText(row.complianceDisplay, colX[3] + colWidths[3] / 2, ry + rowH / 2);
  });

  groups.forEach((g) => {
    const gy = tableTop + headerH + g.startIdx * rowH;
    const gh = g.count * rowH;
    ctx.fillStyle = getLrbiSlideRowFill(g.classification);
    ctx.fillRect(colX[0], gy, colWidths[0], gh);
    ctx.strokeStyle = '#0b5d7f';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(colX[0], gy, colWidths[0], gh);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 ${Math.min(24, cellFontSize)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.classification, colX[0] + colWidths[0] / 2, gy + gh / 2);
  });

  ctx.strokeStyle = '#0b5d7f';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(marginX, tableTop, tableW, totalTableH);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = '500 22px sans-serif';
  ctx.fillText('Legend:', marginX, legendY);

  const legendItems: Array<{ label: RoadClassification; fill: string }> = [
    { label: 'Provincial Road', fill: '#dff2ff' },
    { label: 'City Road', fill: '#fef8db' },
    { label: 'Municipal Road', fill: '#d9f7e6' },
    { label: 'Barangay Road', fill: '#f6c4c8' },
  ];
  let pillX = marginX + 112;
  const pillH = 38;
  const pillW = 166;
  const pillGap = 24;
  legendItems.forEach((item) => {
    ctx.fillStyle = item.fill;
    drawRoundedRect(ctx, pillX, legendY - pillH / 2, pillW, pillH, 19);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.label, pillX + pillW / 2, legendY + 1);
    pillX += pillW + pillGap;
  });

  return canvasToPngBytes(canvas);
}

/* ===========================
   MAIN 1-CLICK COMPONENT
=========================== */

interface ExportAllReportsButtonProps {
  className?: string;
  label?: string;
}

export default function ExportAllReportsButton({
  className = '',
  label = 'Download All Reports (ZIP)',
}: ExportAllReportsButtonProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [statusText, setStatusText] = useState<string>('');
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleExportAll = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setErrorText(null);
    setStatusText('Loading live sheets...');

    try {
      const now = new Date();
      const fyYear = String(now.getFullYear());
      const fyLabel = `FY ${fyYear}`;
      const asOfDate = formatAsOfDate();
      const cacheTag = `${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`;

      const [dilgImg, bpImg, pdmuImg, lrbiRes, lpmcRes, iaRes] =
        await Promise.all([
          loadFirstAvailableImage(DILG_LOGO_PATHS),
          loadFirstAvailableImage(BAGONG_PILIPINAS_LOGO_PATHS),
          loadFirstAvailableImage(PDMU_LOGO_PATHS),
          fetch(`/api/lrbi?_t=${cacheTag}`, { cache: 'no-store' })
            .then((r) => (r.ok ? (r.json() as Promise<LrbiApiResponse>) : null))
            .catch(() => null),
          fetch(`${LPMC_CSV_URL}&_t=${cacheTag}`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.text() : ''))
            .catch(() => ''),
          fetch(`${IA_CSV_URL}&_t=${cacheTag}`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.text() : ''))
            .catch(() => ''),
        ]);

      const zipEntries: ZipEntryInput[] = [];

      // =====================================================
      // 1. LRBI DECK (Title + Intro + Summary + Provinces + Closing)
      // =====================================================
      if (lrbiRes && lrbiRes.ok) {
        setStatusText('Rendering LRBI deck...');
        let lrbiSeq = 1;
        const nextLrbiPrefix = () => String(lrbiSeq++).padStart(2, '0');

        const lrbiTitleBytes = await renderLrbiTitleSlideBytes(
          asOfDate,
          fyLabel,
          dilgImg,
          bpImg,
          pdmuImg
        );
        if (lrbiTitleBytes.length > 0) {
          zipEntries.push({
            path: `01-LRBI/${nextLrbiPrefix()}-lrbi-title.png`,
            data: lrbiTitleBytes,
          });
        }

        const lrbiIntroBytes = await renderLrbiNarrativeSlideBytes({
          fyYear,
          panelWidth: 1476,
          paragraphs: [
            [
              {
                text: `In support of the Department's efforts to consolidate and monitor the progressive submission and updating of Local Government Units' (LGUs) Local Roads and Bridges Inventory (LRBI) data in the Roads and Bridges Information System (RBIS), which will be reflected in the ${fyLabel} Local Roads and Bridges Inventory, a newly designated System of Designated Statistics (SDS) of the Philippine Statistics Authority (PSA), we respectfully seek the continued support and assistance of our Field Officers in carrying out their respective roles and responsibilities, consistent with DILG Memorandum Circular No. 2024-162.`,
              },
            ],
          ],
          dilgImg,
          bpImg,
          pdmuImg,
        });
        if (lrbiIntroBytes.length > 0) {
          zipEntries.push({
            path: `01-LRBI/${nextLrbiPrefix()}-lrbi-introduction.png`,
            data: lrbiIntroBytes,
          });
        }

        if (lrbiRes.regionalSummary && lrbiRes.regionalSummary.rows.length > 0) {
          const summaryBytes = await renderLrbiActionPlanSummaryBytes(
            lrbiRes.regionalSummary,
            asOfDate,
            dilgImg,
            bpImg,
            pdmuImg
          );
          if (summaryBytes.length > 0) {
            zipEntries.push({
              path: `01-LRBI/${nextLrbiPrefix()}-summary-of-rbis-action-plan-submission.png`,
              data: summaryBytes,
            });
          }
        }

        const lrbiProvinces = Array.isArray(lrbiRes.provinces)
          ? lrbiRes.provinces
          : [];
        for (const prov of lrbiProvinces) {
          if (!prov.rows || prov.rows.length === 0) continue;

          const chunks: LrbiApiRow[][] =
            prov.rows.length > MAX_ROWS_SINGLE_SLIDE
              ? [
                  prov.rows.slice(0, SPLIT_FIRST_SLIDE_ROWS),
                  prov.rows.slice(SPLIT_FIRST_SLIDE_ROWS),
                ]
              : [prov.rows];

          const provSlug = slugify(prov.province);
          for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
            const bytes = await renderLrbiProvinceSlideBytes({
              title: prov.exportTitle,
              asOfDate,
              rows: chunks[cIdx],
              dilgImg,
              bpImg,
              pdmuImg,
            });
            if (bytes.length > 0) {
              const partSuffix = chunks.length > 1 ? `-part-${cIdx + 1}` : '';
              zipEntries.push({
                path: `01-LRBI/${nextLrbiPrefix()}-${provSlug}-lrbi-summary${partSuffix}.png`,
                data: bytes,
              });
            }
          }
        }

        const lrbiClosingBytes = await renderLrbiNarrativeSlideBytes({
          fyYear,
          panelWidth: 1400,
          paragraphs: [
            [
              { text: 'In this regard, please take note that the ' },
              {
                text: 'submission of Annex A - Certification is due on the last working day of the year, December 29, 2026.',
                bold: true,
              },
            ],
            [
              {
                text: "Your continued commitment and active support are vital in ensuring the completeness, accuracy, and timely updating of LGUs' LRBI data in the RBIS.",
              },
            ],
            [{ text: 'Thank you.' }],
          ],
          dilgImg,
          bpImg,
          pdmuImg,
        });
        if (lrbiClosingBytes.length > 0) {
          zipEntries.push({
            path: `01-LRBI/${nextLrbiPrefix()}-lrbi-closing.png`,
            data: lrbiClosingBytes,
          });
        }
      }

      // =====================================================
      // 2. LPMC DECK (Title + Intro + 6 Provinces + Closing)
      // =====================================================
      const lpmcRecords = lpmcRes ? parseLpmcCsv(lpmcRes) : [];
      if (lpmcRecords.length > 0) {
        setStatusText('Rendering LPMC deck...');
        let lpmcSeq = 1;
        const nextLpmcPrefix = () => String(lpmcSeq++).padStart(2, '0');

        const lpmcTitleBytes = await renderLpmcTitleSlideBytes(
          asOfDate,
          fyLabel,
          dilgImg,
          bpImg,
          pdmuImg
        );
        if (lpmcTitleBytes.length > 0) {
          zipEntries.push({
            path: `02-LPMC/${nextLpmcPrefix()}-lpmc-title.png`,
            data: lpmcTitleBytes,
          });
        }

        const lpmcIntroBytes = await renderLpmcNarrativeSlideBytes({
          fyLabel,
          paragraphs: [
            [
              {
                text: 'In support of strengthening the functionality of Local Project Monitoring Committees (LPMCs) and in preparation for the FY 2027 SubayBAYANI Awards, we earnestly seek our Field Officers’ active assistance in ',
              },
              {
                text: 'ensuring that all LGUs fulfill the prescribed LPMC requirements, particularly the timely submission of required documents, monitoring reports, and other supporting means of verification within the established deadlines.',
                bold: true,
              },
            ],
            [
              { text: `As of ${asOfDate},`, bold: true },
              { text: ' the following presents the ' },
              { text: 'current LPMC compliance status', bold: true },
              { text: ' of the LGUs for your reference.' },
            ],
          ],
          dilgImg,
          bpImg,
          pdmuImg,
        });
        if (lpmcIntroBytes.length > 0) {
          zipEntries.push({
            path: `02-LPMC/${nextLpmcPrefix()}-lpmc-introduction.png`,
            data: lpmcIntroBytes,
          });
        }

        const lpmcProvinces = Array.from(
          new Set([...DECK_PROVINCE_ORDER, ...lpmcRecords.map((r) => r.province)])
        );
        for (const prov of lpmcProvinces) {
          const provRows = lpmcRecords.filter(
            (r) => normalizeKey(r.province) === normalizeKey(prov)
          );
          if (provRows.length === 0) continue;
          const bytes = await renderLpmcProvincePngBytes(
            prov,
            provRows,
            asOfDate,
            dilgImg,
            pdmuImg
          );
          if (bytes.length > 0) {
            zipEntries.push({
              path: `02-LPMC/${nextLpmcPrefix()}-${slugify(prov)}-lpmc-summary.png`,
              data: bytes,
            });
          }
        }

        const lpmcClosingBytes = await renderLpmcNarrativeSlideBytes({
          fyLabel,
          paragraphs: [
            [
              {
                text: 'All applicable submissions shall be transmitted through the Document Management System (DMS) to ensure proper documentation, tracking, and consolidation.',
                bold: true,
              },
            ],
            [
              {
                text: 'Your dedicated support is vital in promoting functional and responsive LPMCs, strengthening participatory project monitoring, and ensuring that project implementation concerns are properly documented, monitored, and acted upon.',
              },
            ],
            [{ text: 'Thank you.' }],
          ],
          dilgImg,
          bpImg,
          pdmuImg,
        });
        if (lpmcClosingBytes.length > 0) {
          zipEntries.push({
            path: `02-LPMC/${nextLpmcPrefix()}-lpmc-closing.png`,
            data: lpmcClosingBytes,
          });
        }
      }

      // =====================================================
      // 3. INFRASTRUCTURE AUDIT DECK (Title + Intro + 6 Provinces + Closing)
      // =====================================================
      const iaRecords = iaRes ? parseIaCsv(iaRes) : [];
      if (iaRecords.length > 0) {
        setStatusText('Rendering Infra Audit deck...');
        let iaSeq = 1;
        const nextIaPrefix = () => String(iaSeq++).padStart(2, '0');

        const iaTitleBytes = await renderIaTitleSlideBytes(
          asOfDate,
          dilgImg,
          bpImg,
          pdmuImg
        );
        if (iaTitleBytes.length > 0) {
          zipEntries.push({
            path: `03-Infrastructure-Audit/${nextIaPrefix()}-ia-title.png`,
            data: iaTitleBytes,
          });
        }

        const iaIntroBytes = await renderIaNarrativeSlideBytes({
          paragraphs: [
            [
              { text: 'In preparation for the completion of the ' },
              {
                text: 'Infrastructure Audit (IA) Program by CY 2027',
                bold: true,
              },
              {
                text: ', we seek our Field Officers’ active assistance in ensuring that all concerned LGUs comply with the prescribed program requirements and complete the necessary activities and submissions within the established timelines.',
              },
            ],
            [
              { text: 'As of ' },
              { text: `${asOfDate},`, bold: true },
              {
                text: ' the following presents the current status of LGU compliance under the Infrastructure Audit Program for your reference.',
              },
            ],
          ],
          dilgImg,
          bpImg,
          pdmuImg,
        });
        if (iaIntroBytes.length > 0) {
          zipEntries.push({
            path: `03-Infrastructure-Audit/${nextIaPrefix()}-ia-introduction.png`,
            data: iaIntroBytes,
          });
        }

        const iaProvinces = Array.from(
          new Set([...DECK_PROVINCE_ORDER, ...iaRecords.map((r) => r.province)])
        );
        for (const prov of iaProvinces) {
          const provRows = iaRecords.filter(
            (r) => normalizeKey(r.province) === normalizeKey(prov)
          );
          if (provRows.length === 0) continue;
          const bytes = await renderIaProvincePngBytes(
            prov,
            provRows,
            asOfDate,
            dilgImg,
            pdmuImg
          );
          if (bytes.length > 0) {
            zipEntries.push({
              path: `03-Infrastructure-Audit/${nextIaPrefix()}-${slugify(prov)}-ia-summary.png`,
              data: bytes,
            });
          }
        }

        const iaClosingBytes = await renderIaNarrativeSlideBytes({
          paragraphs: [
            [
              { text: 'All applicable ' },
              {
                text: 'submissions shall be transmitted through the Document Management System (DMS)',
                bold: true,
              },
              {
                text: ' to ensure proper documentation, tracking, and consolidation.',
              },
            ],
            [
              {
                text: 'Your continued support is vital in ensuring the effective implementation of the Infrastructure Audit Program, strengthening LGU compliance, and facilitating the timely completion of audit requirements, validation activities, and necessary documentation by CY 2027.',
              },
            ],
            [{ text: 'Thank you.' }],
          ],
          centerLastLine: true,
          dilgImg,
          bpImg,
          pdmuImg,
        });
        if (iaClosingBytes.length > 0) {
          zipEntries.push({
            path: `03-Infrastructure-Audit/${nextIaPrefix()}-ia-closing.png`,
            data: iaClosingBytes,
          });
        }
      }

      if (zipEntries.length === 0) {
        throw new Error('No report images could be generated from live sheets.');
      }

      setStatusText(`Packaging ${zipEntries.length} slides...`);
      const zipBlob = buildZipBlob(zipEntries);
      const dateStamp = now.toISOString().slice(0, 10);
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `PDMU-Caraga-Reports-${dateStamp}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatusText(`Downloaded (${zipEntries.length} slides)`);
      setTimeout(() => setStatusText(''), 3500);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Failed to build reports ZIP.'
      );
      setStatusText('');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={isExporting}
        onClick={handleExportAll}
        title="Downloads complete LRBI, LPMC, and Infrastructure Audit slide decks (Title, Intro, Data, and Closing) in one organized ZIP file"
        className={
          className ||
          'cursor-pointer rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70'
        }
      >
        {isExporting ? statusText || 'Preparing ZIP...' : statusText || label}
      </button>
      {errorText && (
        <span className="mt-1 text-[11px] font-semibold text-rose-700">
          {errorText}
        </span>
      )}
    </div>
  );
}
