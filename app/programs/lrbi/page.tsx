'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

const CARAGA_PROVINCES = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Dinagat Islands',
  'Surigao del Norte',
  'Surigao del Sur',
];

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

const PAGE_SIZE = 15;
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
  rawCompliance: string;
  remarks: string;
  batchTrained: string;
  cells: string[];
}

interface LrbiProvincePayload {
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

interface RbisSummaryRow {
  area: string;
  totalLgus: number;
  regSubmissions: number;
  regRate: number;
  trainedLgus: number;
  actionPlanSubmitted: number;
  actionPlanRate: number;
  updatingLgus: number;
  updatingRate: number;
  annexACompliant: number;
  annexARate: number;
  enrollmentCompliant: number;
  enrollmentRate: number;
}

interface RbisRegionalSummaryPayload {
  source: string;
  rows: RbisSummaryRow[];
  totals: RbisSummaryRow;
}

interface LrbiApiResponse {
  ok: boolean;
  source?: string;
  syncedAt?: string;
  error?: string;
  provinces?: LrbiProvincePayload[];
  regionalSummary?: RbisRegionalSummaryPayload | null;
}

const FALLBACK_REGIONAL_SUMMARY: RbisRegionalSummaryPayload = {
  source: 'fallback_snapshot',
  rows: [
    {
      area: 'Butuan City',
      totalLgus: 1,
      regSubmissions: 1,
      regRate: 100,
      trainedLgus: 1,
      actionPlanSubmitted: 1,
      actionPlanRate: 100,
      updatingLgus: 1,
      updatingRate: 100,
      annexACompliant: 0,
      annexARate: 0,
      enrollmentCompliant: 1,
      enrollmentRate: 100,
    },
    {
      area: 'Agusan del Norte',
      totalLgus: 12,
      regSubmissions: 12,
      regRate: 100,
      trainedLgus: 12,
      actionPlanSubmitted: 12,
      actionPlanRate: 100,
      updatingLgus: 3,
      updatingRate: 25,
      annexACompliant: 5,
      annexARate: 41.67,
      enrollmentCompliant: 12,
      enrollmentRate: 100,
    },
    {
      area: 'Agusan del Sur',
      totalLgus: 15,
      regSubmissions: 1,
      regRate: 6.67,
      trainedLgus: 15,
      actionPlanSubmitted: 15,
      actionPlanRate: 100,
      updatingLgus: 7,
      updatingRate: 46.67,
      annexACompliant: 2,
      annexARate: 13.33,
      enrollmentCompliant: 13,
      enrollmentRate: 86.67,
    },
    {
      area: 'Surigao del Norte',
      totalLgus: 22,
      regSubmissions: 19,
      regRate: 86.36,
      trainedLgus: 22,
      actionPlanSubmitted: 22,
      actionPlanRate: 100,
      updatingLgus: 5,
      updatingRate: 22.73,
      annexACompliant: 14,
      annexARate: 63.64,
      enrollmentCompliant: 22,
      enrollmentRate: 100,
    },
    {
      area: 'Surigao del Sur',
      totalLgus: 20,
      regSubmissions: 20,
      regRate: 100,
      trainedLgus: 20,
      actionPlanSubmitted: 20,
      actionPlanRate: 100,
      updatingLgus: 6,
      updatingRate: 30,
      annexACompliant: 19,
      annexARate: 95,
      enrollmentCompliant: 20,
      enrollmentRate: 100,
    },
    {
      area: 'Dinagat Islands',
      totalLgus: 8,
      regSubmissions: 4,
      regRate: 50,
      trainedLgus: 8,
      actionPlanSubmitted: 8,
      actionPlanRate: 100,
      updatingLgus: 1,
      updatingRate: 12.5,
      annexACompliant: 0,
      annexARate: 0,
      enrollmentCompliant: 7,
      enrollmentRate: 87.5,
    },
  ],
  totals: {
    area: 'Total',
    totalLgus: 78,
    regSubmissions: 57,
    regRate: 73.08,
    trainedLgus: 78,
    actionPlanSubmitted: 78,
    actionPlanRate: 100,
    updatingLgus: 23,
    updatingRate: 29.49,
    annexACompliant: 40,
    annexARate: 51.28,
    enrollmentCompliant: 75,
    enrollmentRate: 96.15,
  },
};

function formatKm(num: number): string {
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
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

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '');
  if (safe.includes('"') || safe.includes(',') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

function getSlideRowFill(classification: RoadClassification): string {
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

function getWebRowClass(classification: RoadClassification): string {
  switch (classification) {
    case 'Provincial Road':
      return 'bg-[#dff2ff]/65';
    case 'City Road':
      return 'bg-[#fef8db]/80';
    case 'Municipal Road':
      return 'bg-[#d9f7e6]/65';
    case 'Barangay Road':
      return 'bg-[#f6c4c8]/55';
  }
}

function drawBridgeWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  ctx.save();
  ctx.globalAlpha = 0.085;
  ctx.fillStyle = '#0b5d7f';
  ctx.strokeStyle = '#0b5d7f';

  const towerX = width * 0.635;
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
    ctx.lineTo(width * 0.25, height * 0.92);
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

function drawSlideLogos(
  ctx: CanvasRenderingContext2D,
  width: number,
  marginX: number,
  logoY: number,
  logoSize: number,
  dilgImg: HTMLImageElement | null,
  bpImg: HTMLImageElement | null,
  pdmuImg: HTMLImageElement | null
) {
  const logoGap = 10;
  const activeLogos = [
    { img: dilgImg, fallback: 'DILG' },
    ...(bpImg ? [{ img: bpImg, fallback: 'BP' }] : []),
    { img: pdmuImg, fallback: 'PDMU' },
  ];
  const totalLogosW =
    activeLogos.length * logoSize + (activeLogos.length - 1) * logoGap;
  const logosStartX = width - marginX - totalLogosW;

  activeLogos.forEach((logo, idx) => {
    const lx = logosStartX + idx * (logoSize + logoGap);
    if (logo.img) {
      ctx.drawImage(logo.img, lx, logoY, logoSize, logoSize);
    } else {
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, lx, logoY, logoSize, logoSize, 8);
      ctx.fill();
      ctx.strokeStyle = '#0b5d7f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#0b5d7f';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(logo.fallback, lx + logoSize / 2, logoY + logoSize / 2 + 5);
      ctx.textAlign = 'left';
    }
  });
}

function drawStylizedLrbiEyebrow(
  ctx: CanvasRenderingContext2D,
  startX: number,
  y: number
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
  ctx.fillStyle = '#0f2744';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  for (const seg of segments) {
    ctx.font = seg.bold ? '800 30px sans-serif' : '400 28px sans-serif';
    ctx.fillText(seg.text, x, y);
    x += ctx.measureText(seg.text).width;
  }
}

function renderActionPlanSummarySlideToDataUrl(params: {
  summary: RbisRegionalSummaryPayload;
  asOfDate: string;
  dilgImg: HTMLImageElement | null;
  bpImg: HTMLImageElement | null;
  pdmuImg: HTMLImageElement | null;
}): string {
  const { summary, asOfDate, dilgImg, bpImg, pdmuImg } = params;

  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Base warm off-white background
  ctx.fillStyle = '#fdfaf5';
  ctx.fillRect(0, 0, width, height);

  // Subtle top soft grey-beige gradient matching sample slide
  const topGrad = ctx.createLinearGradient(0, 0, 0, 215);
  topGrad.addColorStop(0, 'rgba(130, 126, 120, 0.36)');
  topGrad.addColorStop(0.55, 'rgba(190, 186, 180, 0.12)');
  topGrad.addColorStop(1, 'rgba(253, 250, 245, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, 215);

  // Subtle bridge watermark
  drawBridgeWatermark(ctx, width, height);

  // Top-left header text
  const headerLeftX = 112;
  drawStylizedLrbiEyebrow(ctx, headerLeftX, 130);

  ctx.fillStyle = '#0f2744';
  ctx.font = '400 23px sans-serif';
  const prefix = 'Update as of ';
  ctx.fillText(prefix, headerLeftX, 156);
  const prefixW = ctx.measureText(prefix).width;
  ctx.font = '700 23px sans-serif';
  ctx.fillText(asOfDate, headerLeftX + prefixW, 156);

  // Top-right 3 logos (DILG, Bagong Pilipinas, PDMU)
  drawSlideLogos(ctx, width, 96, 102, 60, dilgImg, bpImg, pdmuImg);

  // Centered Main Title
  ctx.fillStyle = '#0b5d7f';
  ctx.font = '800 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('SUMMARY OF RBIS ACTION PLAN SUBMISSION', width / 2, 290);

  // Table Geometry matching the sample image
  const tableX = 186;
  const tableW = width - tableX * 2;
  const tableTop = 336;
  const headerH = 92;
  const rowCount = Math.max(1, summary.rows.length);
  const rowH = Math.min(64, Math.max(52, Math.floor(384 / rowCount)));
  const totalRowH = 64;
  const totalTableH = headerH + rowCount * rowH + totalRowH;

  const colWidths = [
    Math.round(tableW * 0.246), // Area
    Math.round(tableW * 0.222), // Total No. of LGUs
    Math.round(tableW * 0.266), // Action Plan Submitted Count
    tableW -
      Math.round(tableW * 0.246) -
      Math.round(tableW * 0.222) -
      Math.round(tableW * 0.266), // Action Plan Submission %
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

  // Header Row Background
  ctx.fillStyle = leftColBg;
  ctx.fillRect(colX[0], tableTop, colWidths[0] + colWidths[1], headerH);
  ctx.fillStyle = rightColBg;
  ctx.fillRect(colX[2], tableTop, colWidths[2] + colWidths[3], headerH);

  // Header Row Dividers (Col 3 & Col 4 are merged in header)
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(colX[0], tableTop, colWidths[0], headerH);
  ctx.strokeRect(colX[1], tableTop, colWidths[1], headerH);
  ctx.strokeRect(colX[2], tableTop, colWidths[2] + colWidths[3], headerH);

  // Header Labels
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 28px sans-serif';
  ctx.fillText(
    'Total No. of LGUs',
    colX[1] + colWidths[1] / 2,
    tableTop + headerH / 2
  );

  const mergedRightCenterX = colX[2] + (colWidths[2] + colWidths[3]) / 2;
  ctx.font = '700 30px sans-serif';
  ctx.fillText(
    'Action Plan Submitted of',
    mergedRightCenterX,
    tableTop + headerH / 2 - 18
  );
  ctx.fillText(
    'Trained LGUs',
    mergedRightCenterX,
    tableTop + headerH / 2 + 20
  );

  // Data Rows
  summary.rows.forEach((row, idx) => {
    const ry = tableTop + headerH + idx * rowH;

    ctx.fillStyle = leftColBg;
    ctx.fillRect(colX[0], ry, colWidths[0] + colWidths[1], rowH);
    ctx.fillStyle = rightColBg;
    ctx.fillRect(colX[2], ry, colWidths[2] + colWidths[3], rowH);

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    for (let c = 0; c < 4; c++) {
      ctx.strokeRect(colX[c], ry, colWidths[c], rowH);
    }

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '700 30px sans-serif';
    ctx.fillText(
      formatSummaryAreaLabel(row.area),
      colX[0] + colWidths[0] / 2,
      ry + rowH / 2
    );

    ctx.font = '700 40px sans-serif';
    ctx.fillText(
      String(row.totalLgus),
      colX[1] + colWidths[1] / 2,
      ry + rowH / 2 + 2
    );
    ctx.fillText(
      String(row.actionPlanSubmitted),
      colX[2] + colWidths[2] / 2,
      ry + rowH / 2 + 2
    );
    ctx.fillText(
      `${row.actionPlanRate.toFixed(2)}%`,
      colX[3] + colWidths[3] / 2,
      ry + rowH / 2 + 2
    );
  });

  // Total Row
  const totalY = tableTop + headerH + rowCount * rowH;
  ctx.fillStyle = leftColBg;
  ctx.fillRect(colX[0], totalY, colWidths[0] + colWidths[1], totalRowH);
  ctx.fillStyle = rightColBg;
  ctx.fillRect(colX[2], totalY, colWidths[2] + colWidths[3], totalRowH);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  for (let c = 0; c < 4; c++) {
    ctx.strokeRect(colX[c], totalY, colWidths[c], totalRowH);
  }

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '400 32px sans-serif';
  ctx.fillText('Total', colX[0] + colWidths[0] / 2, totalY + totalRowH / 2);

  ctx.font = '700 42px sans-serif';
  ctx.fillText(
    String(summary.totals.totalLgus),
    colX[1] + colWidths[1] / 2,
    totalY + totalRowH / 2 + 2
  );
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

  // Outer Frame Border
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(tableX, tableTop, tableW, totalTableH);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  return canvas.toDataURL('image/png');
}

function renderLrbiSlideToDataUrl(params: {
  title: string;
  asOfDate: string;
  rows: LrbiApiRow[];
  dilgImg: HTMLImageElement | null;
  bpImg: HTMLImageElement | null;
  pdmuImg: HTMLImageElement | null;
}): string {
  const { title, asOfDate, rows, dilgImg, bpImg, pdmuImg } = params;

  const width = 1920;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#fdfaf5';
  ctx.fillRect(0, 0, width, height);

  drawBridgeWatermark(ctx, width, height);

  const marginX = 108;
  const tableW = width - marginX * 2;

  ctx.fillStyle = '#0b5d7f';
  ctx.font = '900 58px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title.toUpperCase(), marginX, 122);

  ctx.fillStyle = '#0b5d7f';
  ctx.font = '800 26px sans-serif';
  ctx.fillText(
    'CONSOLIDATED ACCOMPLISHMENT REPORT ON ROAD INVENTORY UPDATING',
    marginX,
    164
  );

  ctx.fillStyle = '#1e293b';
  ctx.font = '500 22px sans-serif';
  const prefix = 'Update as of ';
  ctx.fillText(prefix, marginX, 198);
  const prefixW = ctx.measureText(prefix).width;
  ctx.font = '800 22px sans-serif';
  ctx.fillText(asOfDate, marginX + prefixW, 198);

  drawSlideLogos(ctx, width, marginX, 74, 54, dilgImg, bpImg, pdmuImg);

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
  ctx.fillText(
    'Road Classification',
    colX[0] + colWidths[0] / 2,
    tableTop + headerH / 2
  );
  ctx.fillText(
    'City/Municipality',
    colX[1] + colWidths[1] / 2,
    tableTop + headerH / 2
  );

  ctx.font = '500 24px sans-serif';
  ctx.fillText(
    'Actual Accomplished',
    colX[2] + colWidths[2] / 2,
    tableTop + headerH / 2 - 16
  );
  ctx.fillText(
    'Overall Length (km) Enrolled',
    colX[2] + colWidths[2] / 2,
    tableTop + headerH / 2 + 18
  );

  ctx.font = '500 27px sans-serif';
  ctx.fillText(
    'Compliance Rating',
    colX[3] + colWidths[3] / 2,
    tableTop + headerH / 2
  );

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
      groups.push({
        classification: row.classification,
        startIdx: idx,
        count: 1,
      });
    }
  });

  const cellFontSize = rowH <= 46 ? 21 : rowH <= 54 ? 23 : 25;
  rows.forEach((row, idx) => {
    const ry = tableTop + headerH + idx * rowH;
    const fill = getSlideRowFill(row.classification);

    ctx.fillStyle = fill;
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
    ctx.fillText(
      row.enrolledDisplay,
      colX[2] + colWidths[2] / 2,
      ry + rowH / 2
    );
    ctx.fillText(
      row.complianceDisplay,
      colX[3] + colWidths[3] / 2,
      ry + rowH / 2
    );
  });

  groups.forEach((g) => {
    const gy = tableTop + headerH + g.startIdx * rowH;
    const gh = g.count * rowH;
    const fill = getSlideRowFill(g.classification);

    ctx.fillStyle = fill;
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

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  return canvas.toDataURL('image/png');
}

function triggerPngDownload(dataUrl: string, filename: string) {
  if (!dataUrl) return;
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function exportActionPlanSummaryPng(
  summary: RbisRegionalSummaryPayload,
  dateLabel?: string
) {
  if (!summary || summary.rows.length === 0) return;

  const [dilgImg, bpImg, pdmuImg] = await Promise.all([
    loadFirstAvailableImage(DILG_LOGO_PATHS),
    loadFirstAvailableImage(BAGONG_PILIPINAS_LOGO_PATHS),
    loadFirstAvailableImage(PDMU_LOGO_PATHS),
  ]);

  const asOfDate = dateLabel || formatAsOfDate();
  const dataUrl = renderActionPlanSummarySlideToDataUrl({
    summary,
    asOfDate,
    dilgImg,
    bpImg,
    pdmuImg,
  });

  triggerPngDownload(dataUrl, 'summary-of-rbis-action-plan-submission.png');
}

async function exportProvinceLrbiPngs(
  provinceData: LrbiProvincePayload,
  dateLabel?: string
) {
  if (!provinceData || provinceData.rows.length === 0) return;

  const [dilgImg, bpImg, pdmuImg] = await Promise.all([
    loadFirstAvailableImage(DILG_LOGO_PATHS),
    loadFirstAvailableImage(BAGONG_PILIPINAS_LOGO_PATHS),
    loadFirstAvailableImage(PDMU_LOGO_PATHS),
  ]);

  const asOfDate = dateLabel || formatAsOfDate();
  const baseSlug = slugify(provinceData.province);

  const chunks: LrbiApiRow[][] =
    provinceData.rows.length > MAX_ROWS_SINGLE_SLIDE
      ? [
          provinceData.rows.slice(0, SPLIT_FIRST_SLIDE_ROWS),
          provinceData.rows.slice(SPLIT_FIRST_SLIDE_ROWS),
        ]
      : [provinceData.rows];

  for (let i = 0; i < chunks.length; i++) {
    const dataUrl = renderLrbiSlideToDataUrl({
      title: provinceData.exportTitle,
      asOfDate,
      rows: chunks[i],
      dilgImg,
      bpImg,
      pdmuImg,
    });
    const suffix = chunks.length > 1 ? `-part-${i + 1}` : '';
    triggerPngDownload(dataUrl, `${baseSlug}-lrbi-summary${suffix}.png`);

    if (i < chunks.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
}

export default function Page() {
  const [provincesData, setProvincesData] = useState<LrbiProvincePayload[]>([]);
  const [regionalSummary, setRegionalSummary] =
    useState<RbisRegionalSummaryPayload | null>(null);

  const [dataSource, setDataSource] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingSummaryPng, setIsExportingSummaryPng] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [asOfDate, setAsOfDate] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('All');
  const [selectedMunicipality, setSelectedMunicipality] = useState('All');
  const [reportProvince, setReportProvince] = useState('Agusan del Norte');
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [showAllDetailFields, setShowAllDetailFields] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    setAsOfDate(formatAsOfDate());
  }, []);

  const loadLrbiData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/lrbi?_t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });
      const data = (await res.json()) as LrbiApiResponse;

      if (!res.ok || !data.ok) {
        throw new Error(
          data.error || `Unable to load LRBI tracker (${res.status})`
        );
      }

      setProvincesData(Array.isArray(data.provinces) ? data.provinces : []);
      setRegionalSummary(data.regionalSummary || null);
      setDataSource(data.source || 'google_drive_xlsx');
      setLastSyncedAt(new Date().toLocaleTimeString());
      setAsOfDate(formatAsOfDate());
    } catch (err) {
      setProvincesData([]);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load LRBI data from Google Sheet.'
      );
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLrbiData(false);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadLrbiData(true);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadLrbiData]);

  const activeRegionalSummary = regionalSummary || FALLBACK_REGIONAL_SUMMARY;
  const isLiveSummary = Boolean(regionalSummary);

  const pendingActionPlanProvinces = useMemo(
    () =>
      activeRegionalSummary.rows.filter(
        (row) => row.actionPlanSubmitted < row.trainedLgus
      ),
    [activeRegionalSummary]
  );

  const allRecords = useMemo(
    () => provincesData.flatMap((p) => p.rows),
    [provincesData]
  );

  const activeReportProvinceData = useMemo(() => {
    const targetName =
      selectedProvince !== 'All' ? selectedProvince : reportProvince;
    return (
      provincesData.find(
        (p) => p.province.toLowerCase() === targetName.toLowerCase()
      ) ||
      provincesData[0] ||
      null
    );
  }, [provincesData, selectedProvince, reportProvince]);

  const displayDateLabel =
    asOfDate || activeReportProvinceData?.latestDateLabel || 'Latest Update';

  const provinces = useMemo(() => {
    const fromData = provincesData.map((p) => p.province);
    return ['All', ...Array.from(new Set([...CARAGA_PROVINCES, ...fromData]))];
  }, [provincesData]);

  const municipalities = useMemo(() => {
    const scoped =
      selectedProvince === 'All'
        ? allRecords
        : allRecords.filter(
            (r) => r.province.toLowerCase() === selectedProvince.toLowerCase()
          );

    const unique = Array.from(
      new Set(scoped.map((r) => r.municipality).filter(Boolean))
    );
    return ['All', ...unique];
  }, [allRecords, selectedProvince]);

  const handleProvinceChange = (nextProvince: string) => {
    setSelectedProvince(nextProvince);
    if (nextProvince !== 'All') {
      setReportProvince(nextProvince);
    }
    setSelectedMunicipality('All');
    setCurrentPage(1);
    setSelectedRowIndex(0);
  };

  const handleMunicipalityChange = (nextMunicipality: string) => {
    setSelectedMunicipality(nextMunicipality);
    setCurrentPage(1);
    setSelectedRowIndex(0);
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRecords.filter((rec) => {
      const matchesProvince =
        selectedProvince === 'All' ||
        rec.province.toLowerCase() === selectedProvince.toLowerCase();

      const matchesMunicipality =
        selectedMunicipality === 'All' ||
        rec.municipality.toLowerCase() === selectedMunicipality.toLowerCase();

      const matchesSearch =
        !q ||
        rec.province.toLowerCase().includes(q) ||
        rec.municipality.toLowerCase().includes(q) ||
        rec.classification.toLowerCase().includes(q) ||
        rec.cells.some((cell) => cell.toLowerCase().includes(q));

      return matchesProvince && matchesMunicipality && matchesSearch;
    });
  }, [allRecords, searchQuery, selectedProvince, selectedMunicipality]);

  const totals = useMemo(() => {
    let enrolledSum = 0;
    let targetSum = 0;

    for (const rec of filteredRecords) {
      enrolledSum += rec.enrolledKm;
      targetSum += rec.targetKm;
    }

    return { enrolledSum, targetSum };
  }, [filteredRecords]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedRowIndex(0);
  }, [searchQuery, allRecords.length]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedRecords = useMemo(
    () => filteredRecords.slice(startIndex, startIndex + PAGE_SIZE),
    [filteredRecords, startIndex]
  );

  const activeRecord =
    filteredRecords[selectedRowIndex] || paginatedRecords[0] || null;

  const activeRecordHeaders = useMemo(() => {
    if (!activeRecord) return provincesData[0]?.headers || [];
    const ownerProv = provincesData.find(
      (p) => p.province.toLowerCase() === activeRecord.province.toLowerCase()
    );
    return ownerProv?.headers || provincesData[0]?.headers || [];
  }, [activeRecord, provincesData]);

  const detailItems = useMemo(() => {
    if (!activeRecord) return [];
    return activeRecordHeaders
      .map((header, idx) => ({
        header,
        value: (activeRecord.cells[idx] || '').trim(),
      }))
      .filter((item) => {
        if (showAllDetailFields) return true;
        return item.value.length > 0 && item.value !== '—';
      });
  }, [activeRecord, activeRecordHeaders, showAllDetailFields]);

  const reportClassificationSpans = useMemo(() => {
    const rows = activeReportProvinceData?.rows || [];
    const spans = new Map<number, number>();
    let i = 0;
    while (i < rows.length) {
      let count = 1;
      while (
        i + count < rows.length &&
        rows[i + count].classification === rows[i].classification
      ) {
        count++;
      }
      spans.set(i, count);
      i += count;
    }
    return spans;
  }, [activeReportProvinceData]);

  const executiveSummaryText = useMemo(() => {
    const scopeLabel =
      selectedMunicipality !== 'All'
        ? `${selectedMunicipality} (${
            selectedProvince !== 'All' ? selectedProvince : 'Caraga'
          })`
        : selectedProvince !== 'All'
        ? selectedProvince
        : 'Caraga Region (All LGUs)';

    const reg = activeRegionalSummary.totals;
    const reportRows = activeReportProvinceData?.rows || [];
    const noInventoryLgus = reportRows
      .filter((r) => r.enrolledKm <= 0)
      .map((r) => r.municipality);
    const activeProvName = activeReportProvinceData?.province || 'Caraga Region';

    return [
      `LRBI & RBIS Executive Summary (${scopeLabel}) — As of ${displayDateLabel}`,
      `• RBIS Action Plan Submission: ${reg.actionPlanSubmitted} out of ${reg.totalLgus} LGUs (${reg.actionPlanRate.toFixed(
        2
      )}%) across Caraga submitted Action Plans.`,
      `• Filtered Sheet Scope: ${filteredRecords.length} record(s) with ${formatKm(
        totals.enrolledSum
      )} Km total enrolled length vs. ${formatKm(totals.targetSum)} Km target road length.`,
      `• ${activeProvName} Highlights: ${
        reportRows.filter((r) => r.enrolledKm > 0).length
      } of ${reportRows.length} entries with enrolled road inventory (${
        reportRows.filter((r) => r.compliancePercent >= 100).length
      } at 100.00% compliance).`,
      noInventoryLgus.length > 0
        ? `• LGUs with No Inventory Enrolled (${activeProvName}): ${noInventoryLgus.join(
            ', '
          )}.`
        : `• All LGUs in ${activeProvName} have enrolled road inventory.`,
    ].join('\n');
  }, [
    selectedProvince,
    selectedMunicipality,
    filteredRecords.length,
    totals,
    activeReportProvinceData,
    displayDateLabel,
    activeRegionalSummary,
  ]);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(executiveSummaryText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setCopiedSummary(false);
    }
  };

  const handleExportSummaryPng = async () => {
    setIsExportingSummaryPng(true);
    try {
      await exportActionPlanSummaryPng(
        activeRegionalSummary,
        asOfDate || formatAsOfDate()
      );
    } finally {
      setIsExportingSummaryPng(false);
    }
  };

  const handleExportProvincePng = async () => {
    if (!activeReportProvinceData) return;
    setIsExportingPng(true);
    try {
      await exportProvinceLrbiPngs(
        activeReportProvinceData,
        asOfDate || formatAsOfDate()
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleExportCsv = () => {
    const exportDateStr = asOfDate || formatAsOfDate();
    const lines: string[] = [];

    lines.push(
      `SUMMARY OF RBIS ACTION PLAN SUBMISSION (AS OF ${exportDateStr.toUpperCase()})`
    );
    lines.push(
      'Province / City,Total No. of LGUs,Action Plan Submitted of Trained LGUs,Submission %'
    );
    for (const row of activeRegionalSummary.rows) {
      lines.push(
        [
          escapeCsvCell(formatSummaryAreaLabel(row.area)),
          escapeCsvCell(String(row.totalLgus)),
          escapeCsvCell(String(row.actionPlanSubmitted)),
          escapeCsvCell(`${row.actionPlanRate.toFixed(2)}%`),
        ].join(',')
      );
    }
    lines.push(
      [
        'Total',
        escapeCsvCell(String(activeRegionalSummary.totals.totalLgus)),
        escapeCsvCell(String(activeRegionalSummary.totals.actionPlanSubmitted)),
        escapeCsvCell(
          `${activeRegionalSummary.totals.actionPlanRate.toFixed(2)}%`
        ),
      ].join(',')
    );
    lines.push('');

    if (activeReportProvinceData) {
      lines.push(
        `${activeReportProvinceData.exportTitle} ROAD INVENTORY UPDATING`
      );
      lines.push(
        'Road Classification,City/Municipality,Actual Accomplished Overall Length (km) Enrolled,Compliance Rating'
      );
      for (const row of activeReportProvinceData.rows) {
        lines.push(
          [
            escapeCsvCell(row.classification),
            escapeCsvCell(row.municipality),
            escapeCsvCell(row.enrolledDisplay),
            escapeCsvCell(row.complianceDisplay),
          ].join(',')
        );
      }
      lines.push('');
    }

    if (filteredRecords.length > 0) {
      lines.push('FILTERED LRBI MONITORING SHEET RECORDS (ALL PROVINCES)');
      lines.push(
        'Province,Road Classification,City/Municipality,Actual Overall Length Enrolled (km),Target Road Length (km),Compliance Rating,Remarks,Batch Trained'
      );
      for (const rec of filteredRecords) {
        lines.push(
          [
            escapeCsvCell(rec.province),
            escapeCsvCell(rec.classification),
            escapeCsvCell(rec.municipality),
            escapeCsvCell(rec.enrolledDisplay),
            escapeCsvCell(rec.targetDisplay),
            escapeCsvCell(rec.complianceDisplay),
            escapeCsvCell(rec.remarks),
            escapeCsvCell(rec.batchTrained),
          ].join(',')
        );
      }
    }

    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lrbi-rbis-summary-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="LRBI"
      subtitle="Local Roads & Bridges Inventory (LRBI) — RBIS Action Plan submission, road inventory accomplishment, executive summary, and export."
    >
      <div className="mx-auto w-full max-w-[1600px] space-y-6">
        {/* Top Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${
                allRecords.length > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              Source:{' '}
              {allRecords.length > 0
                ? dataSource === 'fallback_csv'
                  ? 'Live Google Sheet (ADN)'
                  : 'Live LRBIS Tracker (5 Provinces)'
                : 'Connecting...'}
            </span>
            {isLiveSummary && (
              <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-bold text-sky-900">
                Live RBIS Summary
              </span>
            )}
            <span className="text-xs text-slate-500">
              Update as of {displayDateLabel}
              {selectedProvince !== 'All' ? ` • ${selectedProvince}` : ''}
              {selectedMunicipality !== 'All'
                ? ` • ${selectedMunicipality}`
                : ''}
            </span>
            {lastSyncedAt && (
              <span className="text-xs text-slate-500">
                &bull; Synced at {lastSyncedAt}
              </span>
            )}
            {error && (
              <span className="text-xs font-medium text-rose-700">
                &bull; {error}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExportingSummaryPng}
              onClick={handleExportSummaryPng}
              className="cursor-pointer rounded-xl border border-[#1e6091]/30 bg-[#dbf0fd] px-3.5 py-2 text-xs font-bold text-[#0b5d7f] transition hover:bg-[#c5e6fb] disabled:opacity-60"
            >
              {isExportingSummaryPng
                ? 'Exporting Summary...'
                : 'Export Summary PNG'}
            </button>
            {activeReportProvinceData && (
              <button
                type="button"
                disabled={isExportingPng}
                onClick={handleExportProvincePng}
                className="cursor-pointer rounded-xl border border-[#0b5d7f]/30 bg-[#dff2ff] px-3.5 py-2 text-xs font-bold text-[#0b5d7f] transition hover:bg-[#cbe8ff] disabled:opacity-60"
              >
                {isExportingPng
                  ? 'Exporting PNG...'
                  : `Export Province PNG (${activeReportProvinceData.province})`}
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
            >
              Export / Print PDF
            </button>
            <button
              type="button"
              onClick={() => loadLrbiData(false)}
              disabled={isLoading}
              className="cursor-pointer rounded-xl bg-[#061534] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0d2558] disabled:opacity-60"
            >
              {isLoading ? 'Syncing Sheet...' : 'Sync Sheet'}
            </button>
          </div>
        </div>

        {/* Summary of RBIS Action Plan Submission (Exact 4-Column Format) + Executive Summary */}
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#061534] px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Local Roads &amp; Bridges Inventory • Update as of{' '}
                  {displayDateLabel}
                </p>
                <h2 className="mt-0.5 text-lg font-black">
                  Summary of RBIS Action Plan Submission
                </h2>
              </div>

              <button
                type="button"
                disabled={isExportingSummaryPng}
                onClick={handleExportSummaryPng}
                className="cursor-pointer rounded-lg bg-amber-400 px-3.5 py-1.5 text-[11px] font-extrabold text-[#061534] transition hover:bg-amber-300 disabled:opacity-60"
              >
                {isExportingSummaryPng
                  ? 'Generating PNG...'
                  : 'Export Summary PNG'}
              </button>
            </div>

            <div className="overflow-x-auto p-4">
              <table className="w-full border-collapse border border-[#1e6091] text-center font-sans tabular-nums">
                <thead>
                  <tr className="text-xs font-bold text-slate-950">
                    <th className="border border-[#1e6091] bg-[#dbf0fd] px-4 py-3" />
                    <th className="border border-[#1e6091] bg-[#dbf0fd] px-4 py-3">
                      Total No. of LGUs
                    </th>
                    <th
                      colSpan={2}
                      className="border border-[#1e6091] bg-[#8ec5e8] px-4 py-3 leading-snug"
                    >
                      Action Plan Submitted of Trained LGUs
                    </th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {activeRegionalSummary.rows.map((item) => (
                    <tr key={item.area}>
                      <td className="border border-[#1e6091] bg-[#dbf0fd] px-4 py-2.5 font-bold text-slate-950">
                        {formatSummaryAreaLabel(item.area)}
                      </td>
                      <td className="border border-[#1e6091] bg-[#dbf0fd] px-4 py-2.5 font-extrabold text-slate-950">
                        {item.totalLgus}
                      </td>
                      <td className="border border-[#1e6091] bg-[#8ec5e8] px-4 py-2.5 font-extrabold text-slate-950">
                        {item.actionPlanSubmitted}
                      </td>
                      <td className="border border-[#1e6091] bg-[#8ec5e8] px-4 py-2.5 font-extrabold text-slate-950">
                        {item.actionPlanRate.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-[#1e6091]">
                    <td className="border border-[#1e6091] bg-[#dbf0fd] px-4 py-3 font-semibold text-slate-950">
                      Total
                    </td>
                    <td className="border border-[#1e6091] bg-[#dbf0fd] px-4 py-3 font-black text-slate-950">
                      {activeRegionalSummary.totals.totalLgus}
                    </td>
                    <td className="border border-[#1e6091] bg-[#8ec5e8] px-4 py-3 font-black text-slate-950">
                      {activeRegionalSummary.totals.actionPlanSubmitted}
                    </td>
                    <td className="border border-[#1e6091] bg-[#8ec5e8] px-4 py-3 font-black text-slate-950">
                      {activeRegionalSummary.totals.actionPlanRate.toFixed(2)}%
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-5">
            <div className="space-y-4">
              <div
                className={`rounded-xl border p-4 ${
                  pendingActionPlanProvinces.length === 0
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-amber-200 bg-amber-50/60'
                }`}
              >
                <p className="text-xs font-semibold leading-relaxed text-[#061534]">
                  All{' '}
                  <span className="font-black">
                    {activeRegionalSummary.totals.trainedLgus} LGUs
                  </span>{' '}
                  in the Caraga Region have undergone training on the use of the
                  Local Roads and Bridges Information System (LRBIS).
                </p>

                {pendingActionPlanProvinces.length === 0 ? (
                  <p className="mt-2.5 text-xs font-bold leading-relaxed text-emerald-900">
                    100.00% Action Plan Compliance: All{' '}
                    {activeRegionalSummary.totals.actionPlanSubmitted} out of{' '}
                    {activeRegionalSummary.totals.trainedLgus} trained LGUs have
                    submitted their respective RBIS Action Plans.
                  </p>
                ) : (
                  <div className="mt-2.5">
                    <p className="text-xs font-semibold leading-relaxed text-slate-800">
                      Provinces with pending RBIS Action Plan submissions:
                    </p>
                    <ul className="mt-1.5 list-disc pl-5 text-sm font-black text-[#061534]">
                      {pendingActionPlanProvinces.map((p) => (
                        <li key={p.area}>
                          {formatSummaryAreaLabel(p.area)} (
                          {p.trainedLgus - p.actionPlanSubmitted} pending)
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-[#061534] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Executive Summary
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100"
                  >
                    {copiedSummary ? 'Copied!' : 'Copy Summary'}
                  </button>
                </div>
                <pre className="mt-2.5 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                  {executiveSummaryText}
                </pre>
              </div>
            </div>
          </div>
        </section>

        {/* Live Consolidated Accomplishment Report on Road Inventory Updating (All 5 Provinces) */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b5d7f]">
                Consolidated Accomplishment Report on Road Inventory Updating
              </p>
              <h2 className="mt-0.5 text-lg font-black text-[#0b5d7f]">
                {activeReportProvinceData?.exportTitle ||
                  'AGUSAN DEL NORTE & BUTUAN CITY'}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  (Update as of {displayDateLabel})
                </span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeReportProvinceData && (
                <button
                  type="button"
                  disabled={isExportingPng}
                  onClick={handleExportProvincePng}
                  className="cursor-pointer rounded-xl bg-[#0b5d7f] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#094c68] disabled:opacity-60"
                >
                  {isExportingPng
                    ? 'Generating Slide...'
                    : activeReportProvinceData.rows.length >
                      MAX_ROWS_SINGLE_SLIDE
                    ? 'Export Slide PNGs (Part 1 & 2)'
                    : 'Export Slide PNG'}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {CARAGA_PROVINCES.map((prov) => {
                const isActive = activeReportProvinceData?.province === prov;
                return (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => {
                      setReportProvince(prov);
                      if (selectedProvince !== 'All') {
                        setSelectedProvince(prov);
                        setSelectedMunicipality('All');
                      }
                    }}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      isActive
                        ? 'bg-[#0b5d7f] text-white shadow-sm'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {prov}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="text-slate-500">Legend:</span>
              <span className="rounded-full border border-slate-800 bg-[#dff2ff] px-2.5 py-0.5 text-slate-900">
                Provincial Road
              </span>
              <span className="rounded-full border border-slate-800 bg-[#fef8db] px-2.5 py-0.5 text-slate-900">
                City Road
              </span>
              <span className="rounded-full border border-slate-800 bg-[#d9f7e6] px-2.5 py-0.5 text-slate-900">
                Municipal Road
              </span>
              <span className="rounded-full border border-slate-800 bg-[#f6c4c8] px-2.5 py-0.5 text-slate-900">
                Barangay Road
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left font-sans tabular-nums">
              <thead>
                <tr className="border-b border-[#0b5d7f] bg-[#0b5d7f] text-xs font-bold text-white">
                  <th className="border-r border-white/25 px-4 py-3.5 text-center">
                    Road Classification
                  </th>
                  <th className="border-r border-white/25 px-4 py-3.5 text-center">
                    City/Municipality
                  </th>
                  <th className="border-r border-white/25 px-4 py-3.5 text-center">
                    Actual Accomplished Overall Length (km) Enrolled
                  </th>
                  <th className="px-4 py-3.5 text-center">Compliance Rating</th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {!activeReportProvinceData ||
                activeReportProvinceData.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-sm text-slate-500"
                    >
                      {isLoading
                        ? 'Loading live provincial road inventory from tracker...'
                        : 'No records available for this province.'}
                    </td>
                  </tr>
                ) : (
                  activeReportProvinceData.rows.map((row, idx) => {
                    const rowSpan = reportClassificationSpans.get(idx);
                    const rowBg = getWebRowClass(row.classification);
                    const displayLgu =
                      row.municipality.toLowerCase() === 'remedios t. romualdez'
                        ? 'RTR'
                        : row.municipality;

                    return (
                      <tr
                        key={`${row.province}-${row.classification}-${row.municipality}-${idx}`}
                        className={`${rowBg} border-b border-[#0b5d7f]/35`}
                      >
                        {rowSpan !== undefined && (
                          <td
                            rowSpan={rowSpan}
                            className="border-r border-[#0b5d7f]/35 px-4 py-2.5 text-center align-middle font-bold text-slate-900"
                          >
                            {row.classification}
                          </td>
                        )}
                        <td className="border-r border-[#0b5d7f]/35 px-4 py-2.5 text-center font-semibold text-slate-900">
                          {displayLgu}
                        </td>
                        <td className="border-r border-[#0b5d7f]/35 px-4 py-2.5 text-center font-semibold text-slate-900">
                          {row.enrolledDisplay}
                        </td>
                        <td className="px-4 py-2.5 text-center font-bold text-slate-900">
                          {row.complianceDisplay}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid grid-cols-1 gap-4 font-sans tabular-nums sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Filtered LGUs / Records
            </p>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-3xl font-black text-[#061534]">
                {filteredRecords.length}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                of {allRecords.length} Total
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Total Overall Length Enrolled
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <span className="text-2xl font-black text-emerald-800">
                {formatKm(totals.enrolledSum)}
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                Km
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Target Road Length (Km)
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <span className="text-2xl font-black text-[#061534]">
                {formatKm(totals.targetSum)}
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                Km Target
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Area Scope
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <span className="truncate text-lg font-black text-[#061534]">
                {selectedMunicipality !== 'All'
                  ? selectedMunicipality
                  : selectedProvince !== 'All'
                  ? selectedProvince
                  : 'All 5 Provinces'}
              </span>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                {provincesData.length} Tabs
              </span>
            </div>
          </div>
        </section>

        {/* Search & Filters */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
            <div className="md:col-span-5">
              <label
                htmlFor="lrbi-search"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Search LRBI Records
              </label>
              <input
                id="lrbi-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search municipality, province, road length, or status..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="lrbi-province"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                Province
              </label>
              <select
                id="lrbi-province"
                value={selectedProvince}
                onChange={(e) => handleProvinceChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {provinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov === 'All' ? 'All Provinces' : prov}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="lrbi-municipality"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
              >
                City / Municipality
              </label>
              <select
                id="lrbi-municipality"
                value={selectedMunicipality}
                onChange={(e) => handleMunicipalityChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
              >
                {municipalities.map((muni) => (
                  <option key={muni} value={muni}>
                    {muni === 'All' ? 'All Cities / Mun.' : muni}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedProvince('All');
                  setSelectedMunicipality('All');
                  setCurrentPage(1);
                  setSelectedRowIndex(0);
                }}
                className="w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Reset Filters
              </button>
            </div>
          </div>
        </section>

        {/* Masterlist Table + Record Details */}
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-black text-[#061534]">
                  LRBI Masterlist &amp; Monitoring Table
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {paginatedRecords.length} of {filteredRecords.length}{' '}
                  records &bull; Page {safePage} of {totalPages}
                </p>
              </div>
              <span className="rounded-full bg-[#061534]/10 px-3 py-1 text-[11px] font-bold text-[#061534]">
                {PAGE_SIZE} per page
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-sans tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="whitespace-nowrap px-4 py-3.5">Province</th>
                    <th className="whitespace-nowrap px-4 py-3.5">
                      Road Classification
                    </th>
                    <th className="whitespace-nowrap bg-amber-50/90 px-4 py-3.5 text-[#061534] underline decoration-amber-400 decoration-2 underline-offset-4">
                      City / Municipality
                    </th>
                    <th className="whitespace-nowrap bg-amber-50/90 px-4 py-3.5 text-right text-[#061534] underline decoration-amber-400 decoration-2 underline-offset-4">
                      Enrolled Length (Km)
                    </th>
                    <th className="whitespace-nowrap bg-amber-50/90 px-4 py-3.5 text-right text-[#061534] underline decoration-amber-400 decoration-2 underline-offset-4">
                      Target Length (Km)
                    </th>
                    <th className="whitespace-nowrap bg-amber-50/90 px-4 py-3.5 text-right text-[#061534] underline decoration-amber-400 decoration-2 underline-offset-4">
                      Compliance Rating
                    </th>
                    <th className="whitespace-nowrap px-4 py-3.5">
                      Batch Trained
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {paginatedRecords.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-sm text-slate-500"
                      >
                        {isLoading
                          ? 'Loading LRBI records from tracker...'
                          : 'No LRBI records match the selected filters.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedRecords.map((rec, rowOffset) => {
                      const globalIdx = startIndex + rowOffset;
                      const isSelected = globalIdx === selectedRowIndex;
                      return (
                        <tr
                          key={`row-${rec.province}-${rec.municipality}-${globalIdx}`}
                          onClick={() => setSelectedRowIndex(globalIdx)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-amber-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-700">
                            {rec.province}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                            {rec.classification}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-900">
                            {rec.municipality}
                          </td>
                          <td className="whitespace-nowrap bg-emerald-50/40 px-4 py-3 text-right font-bold text-emerald-800">
                            {rec.enrolledDisplay}
                          </td>
                          <td className="whitespace-nowrap bg-amber-50/40 px-4 py-3 text-right font-bold text-[#061534]">
                            {rec.targetDisplay}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-black text-[#0b5d7f]">
                            {rec.complianceDisplay}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {rec.batchTrained || '—'}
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
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                    (pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`min-w-[34px] cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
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
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="self-start rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                Record Details
              </p>
              {activeRecord && (
                <button
                  type="button"
                  onClick={() => setShowAllDetailFields((prev) => !prev)}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  {showAllDetailFields
                    ? 'Filled Only'
                    : `All (${activeRecordHeaders.length})`}
                </button>
              )}
            </div>

            {activeRecord ? (
              <div className="mt-3 max-h-[680px] space-y-1.5 overflow-y-auto pr-1">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/50 px-3 py-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Province
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    {activeRecord.province || '—'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#0b5d7f]/25 bg-[#dff2ff]/40 px-3 py-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#0b5d7f]">
                    Normalized Compliance Rating
                  </span>
                  <span className="text-xs font-black text-[#0b5d7f]">
                    {activeRecord.complianceDisplay}
                  </span>
                </div>

                {detailItems.map((item, idx) => (
                  <div
                    key={`detail-${idx}`}
                    className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {item.header}
                    </p>
                    <p className="mt-0.5 break-words text-xs font-semibold text-slate-900">
                      {item.value || '—'}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Select a row from the table to inspect full details.
              </p>
            )}
          </div>
        </section>
      </div>
    </PortalPageShell>
  );
}
