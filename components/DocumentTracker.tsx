'use client';

import React, { useEffect, useMemo, useState } from 'react';

type TabType = 'DMS' | 'Non-DMS' | 'Files';
type RecordSource = 'DMS' | 'Non-DMS';
type DocRow = Record<string, string>;

type BusyTone = 'blue' | 'emerald' | 'amber' | 'rose';
interface BusyState {
  title: string;
  subtitle: string;
  tone?: BusyTone;
}

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DEFAULT_CLASSIFICATIONS = [
  'Memorandum',
  'Letter',
  'Request',
  'Report',
  'Endorsement',
  'Liquidation / MOV',
  'Resolution',
  'Issuance / Advisory',
  'Travel Order',
  'Voucher / Financial',
  'Invitation',
  'Others',
];

const DEFAULT_FORWARDED_TO = [
  'PDMU Chief',
  'Regional Focal',
  'Admin / Records',
  'Jojo A. Serenado',
];

const DEFAULT_STATUSES = [
  'Received',
  'For Review',
  'For Action',
  'Ongoing',
  'For Signature',
  'Complied / Acted Upon',
  'Released',
  'Filed / Archived',
];

const DEFAULT_ACTIONS = [
  'For Review',
  'For Appropriate Action',
  'For Signature',
  'For Compliance',
  'For Endorsement',
  'For Information',
  'For Filing',
];

const DEFAULT_RELEASE_MODES = [
  'Released via DMS',
  'Email',
  'Hand-Carry',
  'Courier',
  'Portal / Google Drive',
  'Pick-Up',
];

function extractDriveFileId(url: string): string | null {
  if (!url) return null;
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

function parseYearMonth(dateStr: string): { year: string; monthIdx: number } | null {
  const clean = String(dateStr || '').trim();
  const iso = clean.match(/^(\d{4})-(\d{2})/);
  if (iso) {
    const m = parseInt(iso[2], 10) - 1;
    if (m >= 0 && m <= 11) return { year: iso[1], monthIdx: m };
  }
  const parsed = new Date(clean);
  if (!isNaN(parsed.getTime())) {
    return { year: String(parsed.getFullYear()), monthIdx: parsed.getMonth() };
  }
  return null;
}

async function parseResponseSafely(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    if (res.status === 413 || text.toLowerCase().includes('request entity too large')) {
      return {
        ok: false,
        error: 'Dako ra kaayo ang file (lapas 4 MB limit). Palihug i-compress una ang PDF o i-scan sa 150 DPI.',
      };
    }
    return { ok: false, error: text.slice(0, 160) || `Server error (${res.status})` };
  }
}

async function compressImageIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= 1.5 * 1024 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1800;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(file);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) return resolve(file);
          const baseName = file.name.replace(/\.[^.]+$/, '');
          resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.78
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

function getStageInfo(row: DocRow) {
  const status = (row['Status'] || '').trim();
  const hasOutgoing = Boolean(
    (row['Date of Release'] || '').trim() ||
      (row['DMS No. After Release'] || '').trim() ||
      (row['Release Mode'] || '').trim() ||
      ['Released', 'Filed / Archived'].includes(status)
  );
  const hasActed = Boolean(
    hasOutgoing ||
      (row['Action Date'] || '').trim() ||
      ['Complied / Acted Upon', 'Ongoing', 'For Signature'].includes(status)
  );
  const hasAction = Boolean(
    hasActed ||
      (row['Action Needed'] || '').trim() ||
      (row['Forwarded to'] || '').trim() ||
      ['For Review', 'For Action'].includes(status)
  );

  if (hasOutgoing) {
    return { step: 3, acted: true, released: true, label: 'Released / Outgoing', color: 'bg-emerald-100 text-emerald-800' };
  }
  if (hasAction) {
    return { step: 2, acted: hasActed, released: false, label: 'For Action / In Process', color: 'bg-amber-100 text-amber-800' };
  }
  return { step: 1, acted: false, released: false, label: 'Incoming / Logged', color: 'bg-sky-100 text-sky-800' };
}

const TONE_STYLES: Record<
  BusyTone,
  { ring: string; glow: string; badge: string; bar: string }
> = {
  blue: {
    ring: 'border-t-[#061534] border-r-sky-500',
    glow: 'bg-sky-400/20',
    badge: 'bg-sky-100 text-[#061534]',
    bar: 'bg-gradient-to-r from-[#061534] via-sky-500 to-[#061534]',
  },
  emerald: {
    ring: 'border-t-emerald-600 border-r-teal-400',
    glow: 'bg-emerald-400/20',
    badge: 'bg-emerald-100 text-emerald-900',
    bar: 'bg-gradient-to-r from-emerald-600 via-teal-400 to-emerald-600',
  },
  amber: {
    ring: 'border-t-amber-500 border-r-orange-400',
    glow: 'bg-amber-400/20',
    badge: 'bg-amber-100 text-amber-950',
    bar: 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500',
  },
  rose: {
    ring: 'border-t-rose-600 border-r-pink-400',
    glow: 'bg-rose-400/20',
    badge: 'bg-rose-100 text-rose-900',
    bar: 'bg-gradient-to-r from-rose-600 via-pink-400 to-rose-600',
  },
};

export default function DocumentTracker() {
  const [tab, setTab] = useState<TabType>('DMS');
  const [dmsRows, setDmsRows] = useState<DocRow[]>([]);
  const [nonDmsRows, setNonDmsRows] = useState<DocRow[]>([]);
  const [dropdowns, setDropdowns] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<BusyState | null>({
    title: 'Loading Document Tracker',
    subtitle: 'Syncing records from Google Sheet...',
    tone: 'blue',
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [fileDateFilter, setFileDateFilter] = useState('ALL');
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  // Monthly Dashboard
  const [showMonthly, setShowMonthly] = useState(true);
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));

  // Add / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [modalSource, setModalSource] = useState<RecordSource>('DMS');
  const [editingRow, setEditingRow] = useState<DocRow | null>(null);
  const [form, setForm] = useState<DocRow>({});
  const [customClassification, setCustomClassification] = useState('');
  const [saveCustomToDropdown, setSaveCustomToDropdown] = useState(true);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Track Document Modal
  const [showTrackModal, setShowTrackModal] = useState(false);
  const [trackQuery, setTrackQuery] = useState('');
  const [trackedDoc, setTrackedDoc] = useState<{ source: RecordSource; row: DocRow } | null>(null);

  // Manage Lists Modal (Forwarded To & Classifications)
  const [showListsModal, setShowListsModal] = useState(false);
  const [editForwardedList, setEditForwardedList] = useState<string[]>([]);
  const [editClassList, setEditClassList] = useState<string[]>([]);
  const [newForwardedName, setNewForwardedName] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [savingLists, setSavingLists] = useState(false);

  async function fetchTracker(showOverlay = true) {
    setLoading(true);
    setError('');
    if (showOverlay) {
      setBusy({
        title: 'Syncing Document Tracker',
        subtitle: 'Fetching latest DMS, Non-DMS, and Dropdown records from Google Sheet...',
        tone: 'blue',
      });
    }
    try {
      const res = await fetch('/api/doc-tracker', { cache: 'no-store' });
      const data = await parseResponseSafely(res);
      if (!data.ok) throw new Error(data.error || 'Failed to sync tracker.');
      setDmsRows(data.dms || []);
      setNonDmsRows(data.nonDms || []);
      setDropdowns(data.dropdowns || {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sync failed.');
    } finally {
      setLoading(false);
      if (showOverlay) setBusy(null);
    }
  }

  useEffect(() => {
    fetchTracker(true);
  }, []);

  const allDocs = useMemo(
    () => [
      ...dmsRows.map((row) => ({ source: 'DMS' as RecordSource, row })),
      ...nonDmsRows.map((row) => ({ source: 'Non-DMS' as RecordSource, row })),
    ],
    [dmsRows, nonDmsRows]
  );

  const classificationOptions = useMemo(() => {
    const fromSheet = dropdowns['Classifications'] || dropdowns['Document Types'] || [];
    const base = fromSheet.length ? [...fromSheet] : [...DEFAULT_CLASSIFICATIONS];
    if (!base.includes('Others')) base.push('Others');
    return base;
  }, [dropdowns]);

  const forwardedToOptions = useMemo(() => {
    const fromSheet = dropdowns['Forwarded To'] || [];
    return fromSheet.length ? fromSheet : DEFAULT_FORWARDED_TO;
  }, [dropdowns]);

  const statusOptions = useMemo(() => {
    const fromSheet = dropdowns['Incoming Statuses'] || [];
    return fromSheet.length ? Array.from(new Set([...fromSheet, ...DEFAULT_STATUSES])) : DEFAULT_STATUSES;
  }, [dropdowns]);

  const actionOptions = dropdowns['Action Required']?.length
    ? dropdowns['Action Required']
    : DEFAULT_ACTIONS;

  const releaseModeOptions = dropdowns['Mode of Release']?.length
    ? Array.from(new Set(['Released via DMS', ...dropdowns['Mode of Release']]))
    : DEFAULT_RELEASE_MODES;

  const availableYears = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    allDocs.forEach(({ row }) => {
      const d1 = parseYearMonth(row['Date']);
      const d2 = parseYearMonth(row['Date of Release']);
      if (d1) years.add(d1.year);
      if (d2) years.add(d2.year);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [allDocs]);

  const monthlyStats = useMemo(() => {
    const stats = MONTH_NAMES.map((name, idx) => ({
      monthIdx: idx,
      monthName: name,
      incoming: 0,
      acted: 0,
      outgoing: 0,
    }));

    allDocs.forEach(({ row }) => {
      const stage = getStageInfo(row);
      const inDate = parseYearMonth(row['Date']);
      if (inDate && inDate.year === selectedYear) {
        stats[inDate.monthIdx].incoming += 1;
        if (stage.acted) {
          stats[inDate.monthIdx].acted += 1;
        }
      }

      if (stage.released) {
        const outDate = parseYearMonth(row['Date of Release']) || inDate;
        if (outDate && outDate.year === selectedYear) {
          stats[outDate.monthIdx].outgoing += 1;
        }
      }
    });

    return stats;
  }, [allDocs, selectedYear]);

  const yearlyTotals = useMemo(
    () =>
      monthlyStats.reduce(
        (acc, m) => ({
          incoming: acc.incoming + m.incoming,
          acted: acc.acted + m.acted,
          outgoing: acc.outgoing + m.outgoing,
        }),
        { incoming: 0, acted: 0, outgoing: 0 }
      ),
    [monthlyStats]
  );

  const uploadedFilesByDate = useMemo(() => {
    const q = search.trim().toLowerCase();
    const groups: Record<string, Array<{ source: RecordSource; row: DocRow; fileId: string | null }>> = {};

    allDocs.forEach(({ source, row }) => {
      const link = (row['Scanned File Link'] || '').trim();
      if (!link) return;
      if (classFilter !== 'ALL' && (row['Classification'] || '') !== classFilter) return;

      const folderDate = (row['Date'] || 'Undated').trim();
      if (fileDateFilter !== 'ALL' && folderDate !== fileDateFilter) return;

      if (q) {
        const hay = [
          row['DMS No.'],
          row['Record ID'],
          row['Classification'],
          row['Subject'],
          row['Scanned File Name'],
          folderDate,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return;
      }

      if (!groups[folderDate]) groups[folderDate] = [];
      groups[folderDate].push({ source, row, fileId: extractDriveFileId(link) });
    });

    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [allDocs, search, classFilter, fileDateFilter]);

  const allFileDates = useMemo(() => {
    const dates = new Set<string>();
    allDocs.forEach(({ row }) => {
      if ((row['Scanned File Link'] || '').trim()) {
        dates.add((row['Date'] || 'Undated').trim());
      }
    });
    return Array.from(dates).sort((a, b) => b.localeCompare(a));
  }, [allDocs]);

  const activeRows = tab === 'Non-DMS' ? nonDmsRows : dmsRows;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (statusFilter !== 'ALL' && row['Status'] !== statusFilter) return false;
      if (classFilter !== 'ALL' && (row['Classification'] || '') !== classFilter) return false;
      if (!q) return true;
      return Object.values(row).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [activeRows, search, statusFilter, classFilter]);

  const trackMatches = useMemo(() => {
    const q = trackQuery.trim().toLowerCase();
    if (!q) return allDocs.slice(0, 8);
    return allDocs.filter(({ row }) =>
      [
        row['DMS No.'],
        row['DMS No. After Release'],
        row['Record ID'],
        row['Classification'],
        row['Subject'],
        row['Forwarded to'],
        row['Recipient'],
      ].some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [allDocs, trackQuery]);

  const kpis = useMemo(() => {
    const all = [...dmsRows, ...nonDmsRows];
    const released = all.filter((r) => getStageInfo(r).released).length;
    const acted = all.filter((r) => getStageInfo(r).acted).length;
    const scanned = all.filter((r) => (r['Scanned File Link'] || '').trim().length > 0).length;
    return {
      dmsCount: dmsRows.length,
      nonDmsCount: nonDmsRows.length,
      acted,
      released,
      scanned,
    };
  }, [dmsRows, nonDmsRows]);

  function openAddModal(source: RecordSource) {
    const today = new Date().toISOString().slice(0, 10);
    setModalSource(source);
    setEditingRow(null);
    setPendingFile(null);
    setCustomClassification('');
    setSaveCustomToDropdown(true);
    setForm({
      Date: today,
      'DMS No.': '',
      Classification: classificationOptions[0] || 'Memorandum',
      Subject: '',
      Remarks: '',
      'Forwarded to': '',
      'Action Needed': '',
      'Action Mode': '',
      'Action Subject': '',
      'Action Date': '',
      Status: 'Received',
      'Date of Release': '',
      Recipient: '',
      'DMS No. After Release': '',
      'Released by': '',
      'Release Mode': '',
    });
    setShowModal(true);
  }

  function openEditModal(source: RecordSource, row: DocRow) {
    setModalSource(source);
    setEditingRow(row);
    setPendingFile(null);
    setCustomClassification('');
    setSaveCustomToDropdown(true);
    setForm({ ...row });
    setShowModal(true);
  }

  function openTrackForRow(source: RecordSource, row: DocRow) {
    setTrackedDoc({ source, row });
    setTrackQuery(row['DMS No.'] || row['Record ID'] || '');
    setShowTrackModal(true);
  }

  function openListsModal() {
    setEditForwardedList([...forwardedToOptions]);
    setEditClassList([...classificationOptions]);
    setNewForwardedName('');
    setNewClassName('');
    setShowListsModal(true);
  }

  async function handleDownloadFile(fileId: string, fallbackName?: string) {
    setError('');
    setNotice('');
    setBusy({
      title: 'Downloading Scanned File',
      subtitle: fallbackName
        ? `Preparing "${fallbackName}" from Google Drive...`
        : 'Fetching file from Google Drive...',
      tone: 'emerald',
    });
    try {
      const res = await fetch(`/api/doc-tracker?downloadId=${encodeURIComponent(fileId)}`, {
        cache: 'no-store',
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || contentType.includes('application/json')) {
        const data = await parseResponseSafely(res);
        throw new Error(data.error || 'Unable to download file.');
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const nameMatch = disposition.match(/filename="([^"]+)"/i);
      const downloadName = nameMatch?.[1] || fallbackName || 'scanned_document.pdf';

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
      setNotice(`Downloaded "${downloadName}" successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveLists() {
    setSavingLists(true);
    setError('');
    setNotice('');
    setBusy({
      title: 'Saving Dropdown Lists',
      subtitle: 'Updating Forwarded To names and Classifications in Google Sheet...',
      tone: 'blue',
    });
    try {
      const res = await fetch('/api/doc-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveDropdowns',
          forwardedTo: editForwardedList,
          classifications: editClassList,
        }),
      });
      const data = await parseResponseSafely(res);
      if (!data.ok) throw new Error(data.error || 'Failed to save lists.');
      if (data.dropdowns) setDropdowns(data.dropdowns);
      setShowListsModal(false);
      setNotice('Na-update na ang Forwarded To ug Classification lists sa Google Sheet.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save lists.');
    } finally {
      setSavingLists(false);
      setBusy(null);
    }
  }

  async function uploadScannedFile(
    rawFile: File,
    source: RecordSource,
    recordId: string,
    dmsNo: string,
    folderDate: string
  ) {
    const fileToUpload = await compressImageIfNeeded(rawFile);
    if (fileToUpload.size > MAX_UPLOAD_BYTES) {
      throw new Error(
        `Dako ra kaayo ang "${rawFile.name}" (${(fileToUpload.size / (1024 * 1024)).toFixed(1)} MB). Max 4 MB limit — palihug i-compress una ang PDF o i-scan sa 150 DPI.`
      );
    }

    const fd = new FormData();
    fd.append('file', fileToUpload);
    fd.append('tab', source);
    fd.append('recordId', recordId);
    fd.append('dmsNo', dmsNo);
    fd.append('folderDate', folderDate || new Date().toISOString().slice(0, 10));

    const res = await fetch('/api/doc-tracker', { method: 'POST', body: fd });
    const data = await parseResponseSafely(res);
    if (!data.ok) throw new Error(data.error || 'Upload failed.');
    return data as { fileName: string; fileUrl: string; folderName?: string };
  }

  async function handleQuickRowUpload(source: RecordSource, row: DocRow, file: File) {
    const id = row['Record ID'];
    const rowDate = row['Date'] || new Date().toISOString().slice(0, 10);
    setUploadingId(id);
    setError('');
    setNotice('');
    setBusy({
      title: 'Uploading Scanned File',
      subtitle: `Saving "${file.name}" to Drive Date Folder (${rowDate})...`,
      tone: 'amber',
    });
    try {
      const uploaded = await uploadScannedFile(file, source, id, row['DMS No.'] || id, rowDate);
      setBusy({
        title: 'Syncing Updated Record',
        subtitle: 'Linking scanned copy to Google Sheet...',
        tone: 'blue',
      });
      await fetchTracker(false);
      setNotice(`Uploaded "${uploaded.fileName}" sa Drive folder: ${uploaded.folderName || rowDate}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'File upload failed.');
    } finally {
      setUploadingId(null);
      setBusy(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payloadRecord = { ...form };

      if (payloadRecord['Classification'] === 'Others') {
        const cleanCustom = customClassification.trim();
        if (!cleanCustom) {
          setSaving(false);
          setError('Palihug isulat ang bag-ong Classification sa ubos sa "Others".');
          return;
        }
        payloadRecord['Classification'] = cleanCustom;

        if (saveCustomToDropdown && !classificationOptions.includes(cleanCustom)) {
          setBusy({
            title: 'Adding New Classification',
            subtitle: `Saving "${cleanCustom}" to Google Sheet dropdowns...`,
            tone: 'blue',
          });
          const withoutOthers = classificationOptions.filter((c) => c !== 'Others');
          const updatedClasses = [...withoutOthers, cleanCustom, 'Others'];
          await fetch('/api/doc-tracker', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'saveDropdowns',
              classifications: updatedClasses,
            }),
          });
        }
      }

      const recordDate = payloadRecord['Date'] || new Date().toISOString().slice(0, 10);

      if (pendingFile) {
        setBusy({
          title: 'Uploading Scanned Copy',
          subtitle: `Uploading "${pendingFile.name}" to Drive folder (${recordDate})...`,
          tone: 'amber',
        });
        const uploaded = await uploadScannedFile(
          pendingFile,
          modalSource,
          editingRow ? editingRow['Record ID'] : '',
          payloadRecord['DMS No.'] || '',
          recordDate
        );
        payloadRecord['Scanned File Name'] = uploaded.fileName;
        payloadRecord['Scanned File Link'] = uploaded.fileUrl;
      }

      setBusy({
        title: editingRow ? 'Updating Document Record' : 'Saving New Document',
        subtitle: 'Writing changes to Google Sheet...',
        tone: 'blue',
      });

      const res = await fetch('/api/doc-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingRow ? 'update' : 'add',
          tab: modalSource,
          record: payloadRecord,
        }),
      });
      const data = await parseResponseSafely(res);
      if (!data.ok) throw new Error(data.error || 'Save failed.');

      setShowModal(false);
      setCustomClassification('');
      setBusy({
        title: 'Refreshing Tracker',
        subtitle: 'Syncing updated records...',
        tone: 'blue',
      });
      await fetchTracker(false);
      setNotice('Na-save na sa Google Sheet ug Google Drive.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save record.');
    } finally {
      setSaving(false);
      setBusy(null);
    }
  }

  async function handleDelete(source: RecordSource, recordId: string) {
    if (!confirm(`Delete record ${recordId} from ${source} Tracker?`)) return;
    setError('');
    setNotice('');
    setBusy({
      title: 'Deleting Document Record',
      subtitle: `Removing ${recordId} from ${source} Tracker...`,
      tone: 'rose',
    });
    try {
      const res = await fetch('/api/doc-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', tab: source, recordId }),
      });
      const data = await parseResponseSafely(res);
      if (!data.ok) throw new Error(data.error || 'Delete failed.');
      await fetchTracker(false);
      setNotice(`Record ${recordId} has been deleted.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    } finally {
      setBusy(null);
    }
  }

  const activeTone = TONE_STYLES[busy?.tone || 'blue'];

  return (
    <div className="space-y-5 text-slate-800 relative">
      {/* MODERN GLASSMORPHISM LOADING OVERLAY */}
      {busy && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="status"
          aria-live="polite"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white/95 border border-white/60 shadow-2xl p-6 text-center space-y-4">
            {/* Dual Animated Spinner */}
            <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
              <div className={`absolute inset-0 rounded-full animate-ping ${activeTone.glow}`} />
              <div className="absolute inset-0 rounded-full border-4 border-slate-200" />
              <div
                className={`absolute inset-0 rounded-full border-4 border-transparent animate-spin ${activeTone.ring}`}
              />
              <div className="w-7 h-7 rounded-full bg-[#061534] text-amber-300 flex items-center justify-center text-[10px] font-black shadow-inner">
                PDMU
              </div>
            </div>

            <div className="space-y-1">
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${activeTone.badge}`}
              >
                Please Wait
              </span>
              <h4 className="text-sm font-black text-[#061534]">{busy.title}</h4>
              <p className="text-xs text-slate-500 leading-relaxed">{busy.subtitle}</p>
            </div>

            {/* Animated Progress Bar */}
            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div className={`h-full w-2/3 rounded-full animate-pulse ${activeTone.bar}`} />
            </div>
          </div>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-sky-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-sky-800">DMS Documents</p>
          <p className="text-2xl font-black text-blue-950 mt-1">{kpis.dmsCount}</p>
        </div>
        <div className="bg-white border border-violet-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-violet-800">Non-DMS Documents</p>
          <p className="text-2xl font-black text-violet-900 mt-1">{kpis.nonDmsCount}</p>
        </div>
        <div className="bg-white border border-rose-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-rose-700">Acted Upon</p>
          <p className="text-2xl font-black text-rose-600 mt-1">{kpis.acted}</p>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-amber-800">Released / Outgoing</p>
          <p className="text-2xl font-black text-amber-600 mt-1">{kpis.released}</p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-emerald-700">Uploaded Scans</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">{kpis.scanned}</p>
        </div>
      </div>

      {/* MONTHLY SUMMARY DASHBOARD */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#061534]">
              Monthly Document Summary ({selectedYear})
            </h3>
            <span className="text-[11px] bg-sky-50 text-sky-900 px-2.5 py-0.5 rounded-full font-bold">
              Incoming: {yearlyTotals.incoming}
            </span>
            <span className="text-[11px] bg-rose-50 text-rose-800 px-2.5 py-0.5 rounded-full font-bold">
              Acted Upon: {yearlyTotals.acted}
            </span>
            <span className="text-[11px] bg-amber-50 text-amber-900 px-2.5 py-0.5 rounded-full font-bold">
              Outgoing: {yearlyTotals.outgoing}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  Year {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowMonthly((prev) => !prev)}
              className="text-xs font-bold text-blue-900 hover:underline cursor-pointer"
            >
              {showMonthly ? 'Hide Monthly Grid' : 'Show Monthly Grid'}
            </button>
          </div>
        </div>

        {showMonthly && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {monthlyStats.map((m) => (
              <div
                key={m.monthName}
                className={`rounded-xl border p-2.5 text-xs ${
                  m.incoming > 0 || m.outgoing > 0
                    ? 'border-blue-200 bg-slate-50/70'
                    : 'border-slate-100 bg-white opacity-70'
                }`}
              >
                <div className="font-black text-[#061534] text-[11px] uppercase mb-1.5">
                  {m.monthName}
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-sky-800 font-semibold">Incoming:</span>
                  <span className="font-black text-sky-950">{m.incoming}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-rose-700 font-semibold">Acted:</span>
                  <span className="font-black text-rose-800">{m.acted}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-amber-800 font-semibold">Outgoing:</span>
                  <span className="font-black text-amber-900">{m.outgoing}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MAIN CONTROLS & WORKSPACE */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Tabs + Track Document */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab('DMS');
                setStatusFilter('ALL');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                tab === 'DMS'
                  ? 'bg-[#061534] text-amber-300 shadow'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              DMS Documents ({dmsRows.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setTab('Non-DMS');
                setStatusFilter('ALL');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                tab === 'Non-DMS'
                  ? 'bg-[#061534] text-amber-300 shadow'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Non-DMS Documents ({nonDmsRows.length})
            </button>

            <button
              type="button"
              onClick={() => setTab('Files')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                tab === 'Files'
                  ? 'bg-[#061534] text-amber-300 shadow'
                  : 'bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100'
              }`}
            >
              📁 Uploaded Files by Date ({kpis.scanned})
            </button>

            <button
              type="button"
              onClick={() => {
                setTrackedDoc(null);
                setTrackQuery('');
                setShowTrackModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition cursor-pointer"
            >
              🔍 Track Document
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openListsModal}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
            >
              ⚙️ Manage Forwarded To / Types
            </button>

            {tab !== 'Files' && (
              <button
                type="button"
                onClick={() => openAddModal(tab)}
                className="px-4 py-2 rounded-xl bg-[#061534] hover:bg-blue-900 text-white text-xs font-bold cursor-pointer"
              >
                + Add {tab} Document
              </button>
            )}

            <button
              type="button"
              onClick={() => fetchTracker(true)}
              className="px-3.5 py-2 rounded-xl border border-amber-400 text-amber-800 hover:bg-amber-50 text-xs font-bold cursor-pointer"
            >
              {loading ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === 'Files'
                ? 'Search filename, DMS No., subject, date...'
                : 'Search DMS No., subject, classification, forwarded to, recipient...'
            }
            className="flex-1 min-w-[220px] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
          />

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
          >
            <option value="ALL">All Classifications</option>
            {classificationOptions
              .filter((c) => c !== 'Others')
              .map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
          </select>

          {tab === 'Files' ? (
            <select
              value={fileDateFilter}
              onChange={(e) => setFileDateFilter(e.target.value)}
              className="border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
            >
              <option value="ALL">All Upload Dates</option>
              {allFileDates.map((d) => (
                <option key={d} value={d}>
                  Folder: {d}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
            >
              <option value="ALL">All Statuses</option>
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-4 py-2.5 font-medium">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl px-4 py-2.5 font-medium">
            {notice}
          </div>
        )}

        {/* TAB VIEW: UPLOADED FILES BY DATE */}
        {tab === 'Files' ? (
          <div className="space-y-4">
            {uploadedFilesByDate.length === 0 ? (
              <div className="border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-400">
                Walay uploaded scanned files nga nakit-an.
              </div>
            ) : (
              uploadedFilesByDate.map(([folderDate, items]) => (
                <div key={folderDate} className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-100 px-4 py-2.5 flex items-center justify-between border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <span className="text-sm">📂</span>
                      <span className="text-xs font-black text-[#061534]">
                        Date Folder: {folderDate}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold bg-white border border-slate-300 px-2.5 py-0.5 rounded-full text-slate-700">
                      {items.length} file{items.length > 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {items.map(({ source, row, fileId }) => (
                      <div
                        key={`${source}-${row['Record ID']}`}
                        className="p-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-[#061534] text-amber-300 text-[10px] font-bold">
                              {source}
                            </span>
                            {row['Classification'] && (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[10px] font-bold">
                                {row['Classification']}
                              </span>
                            )}
                            <span className="font-black text-blue-950">
                              {row['DMS No.'] || row['Record ID']}
                            </span>
                            <span className="text-slate-500 text-[11px] truncate">
                              {row['Scanned File Name'] || 'Scanned Document'}
                            </span>
                          </div>
                          <p className="text-slate-700 font-medium truncate">{row['Subject']}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={row['Scanned File Link']}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 font-bold text-[11px]"
                          >
                            View in Drive
                          </a>
                          {fileId && (
                            <button
                              type="button"
                              onClick={() => handleDownloadFile(fileId, row['Scanned File Name'])}
                              className="px-3 py-1.5 rounded-lg bg-[#061534] hover:bg-blue-900 text-white font-bold text-[11px] cursor-pointer"
                            >
                              ⬇ Download
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* TAB VIEW: DMS / NON-DMS LIFECYCLE TABLE */
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="text-[11px] font-black uppercase tracking-wider text-center">
                  <th colSpan={6} className="py-1.5 bg-sky-200 text-sky-950 border-r border-slate-300">
                    INCOMING
                  </th>
                  <th colSpan={3} className="py-1.5 bg-rose-200 text-rose-950 border-r border-slate-300">
                    FOR ACTION
                  </th>
                  <th colSpan={4} className="py-1.5 bg-amber-200 text-amber-950 border-r border-slate-300">
                    OUTGOING
                  </th>
                  <th colSpan={2} className="py-1.5 bg-slate-200 text-slate-800">
                    SCAN &amp; ACTIONS
                  </th>
                </tr>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-[11px]">
                  <th className="p-2 whitespace-nowrap">Date</th>
                  <th className="p-2 whitespace-nowrap">{tab === 'DMS' ? 'DMS No.' : 'Tracking No.'}</th>
                  <th className="p-2 whitespace-nowrap">Classification</th>
                  <th className="p-2 min-w-[200px]">Subject</th>
                  <th className="p-2">Remarks</th>
                  <th className="p-2 whitespace-nowrap border-r border-slate-200">Forwarded to</th>
                  <th className="p-2 whitespace-nowrap">Action Needed</th>
                  <th className="p-2 whitespace-nowrap">Action Date / Mode</th>
                  <th className="p-2 whitespace-nowrap border-r border-slate-200">Status</th>
                  <th className="p-2 whitespace-nowrap">Date of Release</th>
                  <th className="p-2">Recipient</th>
                  <th className="p-2 whitespace-nowrap">DMS No. After Release</th>
                  <th className="p-2 whitespace-nowrap border-r border-slate-200">Released by / Mode</th>
                  <th className="p-2 whitespace-nowrap">Scanned Copy</th>
                  <th className="p-2 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredRows.map((row) => {
                  const stage = getStageInfo(row);
                  const fileId = extractDriveFileId(row['Scanned File Link'] || '');
                  return (
                    <tr key={row['Record ID']} className="hover:bg-slate-50 align-top">
                      <td className="p-2 whitespace-nowrap text-slate-700">{row['Date']}</td>
                      <td className="p-2 font-bold text-blue-950 whitespace-nowrap">
                        {row['DMS No.'] || row['Record ID']}
                        <div className="text-[10px] font-normal text-slate-400">{row['Record ID']}</div>
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {row['Classification'] ? (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-semibold text-[10px]">
                            {row['Classification']}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-2 font-medium text-slate-900">{row['Subject']}</td>
                      <td className="p-2 text-slate-600">{row['Remarks']}</td>
                      <td className="p-2 whitespace-nowrap border-r border-slate-200 font-semibold text-slate-700">
                        {row['Forwarded to'] || '—'}
                      </td>

                      <td className="p-2 whitespace-nowrap">{row['Action Needed'] || '—'}</td>
                      <td className="p-2 whitespace-nowrap text-slate-600">
                        <div>{row['Action Date'] || '—'}</div>
                        {row['Action Mode'] && (
                          <div className="text-[10px] text-slate-500">{row['Action Mode']}</div>
                        )}
                      </td>
                      <td className="p-2 whitespace-nowrap border-r border-slate-200">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${stage.color}`}>
                          {row['Status'] || stage.label}
                        </span>
                      </td>

                      <td className="p-2 whitespace-nowrap">{row['Date of Release'] || '—'}</td>
                      <td className="p-2">{row['Recipient'] || '—'}</td>
                      <td className="p-2 whitespace-nowrap font-semibold text-slate-800">
                        {row['DMS No. After Release'] || '—'}
                      </td>
                      <td className="p-2 whitespace-nowrap border-r border-slate-200">
                        <div className="font-semibold text-slate-800">{row['Released by'] || '—'}</div>
                        {row['Release Mode'] && (
                          <div className="text-[10px] text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded inline-block mt-0.5">
                            {row['Release Mode']}
                          </div>
                        )}
                      </td>

                      <td className="p-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {row['Scanned File Link'] ? (
                            <>
                              <a
                                href={row['Scanned File Link']}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sky-700 hover:underline font-bold"
                              >
                                View
                              </a>
                              {fileId && (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadFile(fileId, row['Scanned File Name'])}
                                  className="text-emerald-700 hover:underline font-bold cursor-pointer"
                                  title="Download file directly"
                                >
                                  DL
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                          <label className="cursor-pointer px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold text-[10px]">
                            {uploadingId === row['Record ID'] ? '...' : 'Upload'}
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleQuickRowUpload(tab, row, f);
                                e.currentTarget.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </td>

                      <td className="p-2 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openTrackForRow(tab, row)}
                          className="text-emerald-700 hover:underline font-bold cursor-pointer"
                        >
                          Track
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(tab, row)}
                          className="text-blue-700 hover:underline font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(tab, row['Record ID'])}
                          className="text-red-600 hover:underline font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!loading && filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={15} className="p-8 text-center text-slate-400">
                      No {tab} documents found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MANAGE DROPDOWN LISTS MODAL (Forwarded To & Classifications) */}
      {showListsModal && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-black text-[#061534]">
                  Manage Dropdown Lists
                </h3>
                <p className="text-xs text-slate-500">
                  I-set ang mga pangalan para sa &ldquo;Forwarded To&rdquo; ug Document Classifications (syncs to Google Sheet).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowListsModal(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                ✕ Close
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Forwarded To List */}
              <div className="border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="font-black text-[#061534] uppercase text-[11px]">
                  Forwarded To (Names / Offices)
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newForwardedName}
                    onChange={(e) => setNewForwardedName(e.target.value)}
                    placeholder="Add name (e.g. Engr. Cruz)"
                    className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = newForwardedName.trim();
                        if (val && !editForwardedList.includes(val)) {
                          setEditForwardedList([...editForwardedList, val]);
                          setNewForwardedName('');
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = newForwardedName.trim();
                      if (val && !editForwardedList.includes(val)) {
                        setEditForwardedList([...editForwardedList, val]);
                        setNewForwardedName('');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#061534] text-white font-bold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5">
                  {editForwardedList.map((name) => (
                    <div
                      key={name}
                      className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                    >
                      <span className="font-medium text-slate-800">{name}</span>
                      <button
                        type="button"
                        onClick={() => setEditForwardedList(editForwardedList.filter((n) => n !== name))}
                        className="text-red-600 font-bold hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Classifications List */}
              <div className="border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="font-black text-[#061534] uppercase text-[11px]">
                  Document Classifications
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="Add type (e.g. Special Order)"
                    className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = newClassName.trim();
                        if (val && !editClassList.includes(val)) {
                          const withoutOthers = editClassList.filter((c) => c !== 'Others');
                          setEditClassList([...withoutOthers, val, 'Others']);
                          setNewClassName('');
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = newClassName.trim();
                      if (val && !editClassList.includes(val)) {
                        const withoutOthers = editClassList.filter((c) => c !== 'Others');
                        setEditClassList([...withoutOthers, val, 'Others']);
                        setNewClassName('');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#061534] text-white font-bold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5">
                  {editClassList.map((item) => (
                    <div
                      key={item}
                      className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                    >
                      <span className="font-medium text-slate-800">{item}</span>
                      {item !== 'Others' && (
                        <button
                          type="button"
                          onClick={() => setEditClassList(editClassList.filter((c) => c !== item))}
                          className="text-red-600 font-bold hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowListsModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingLists}
                onClick={handleSaveLists}
                className="px-4 py-2 rounded-xl bg-[#061534] text-white text-xs font-bold cursor-pointer"
              >
                {savingLists ? 'Saving...' : 'Save Dropdown Lists'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRACK DOCUMENT MODAL */}
      {showTrackModal && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-black text-[#061534]">Track Document Status</h3>
                <p className="text-xs text-slate-500">
                  Search by DMS No., Non-DMS Tracking No., Classification, Subject, or Forwarded To.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTrackModal(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                ✕ Close
              </button>
            </div>

            <input
              type="text"
              autoFocus
              value={trackQuery}
              onChange={(e) => {
                setTrackQuery(e.target.value);
                setTrackedDoc(null);
              }}
              placeholder="Enter DMS No., Classification, or Subject..."
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#061534]"
            />

            {!trackedDoc ? (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {trackMatches.map(({ source, row }) => {
                  const stage = getStageInfo(row);
                  return (
                    <button
                      key={`${source}-${row['Record ID']}`}
                      type="button"
                      onClick={() => setTrackedDoc({ source, row })}
                      className="w-full text-left border border-slate-200 hover:border-[#061534] rounded-xl p-3 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                            {source}
                          </span>
                          {row['Classification'] && (
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[10px] font-bold">
                              {row['Classification']}
                            </span>
                          )}
                          <span className="font-black text-xs text-[#061534]">
                            {row['DMS No.'] || row['Record ID']}
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${stage.color}`}>
                          {row['Status'] || stage.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 mt-1 line-clamp-2">{row['Subject']}</p>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Date: {row['Date']} • Forwarded to: <strong>{row['Forwarded to'] || 'Unassigned'}</strong>
                      </div>
                    </button>
                  );
                })}
                {trackMatches.length === 0 && (
                  <p className="text-xs text-center text-slate-400 py-6">
                    Walay nakit-an nga dokumento para sa &ldquo;{trackQuery}&rdquo;.
                  </p>
                )}
              </div>
            ) : (
              (() => {
                const { source, row } = trackedDoc;
                const stage = getStageInfo(row);
                const fileId = extractDriveFileId(row['Scanned File Link'] || '');
                return (
                  <div className="space-y-4">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#061534] text-amber-300">
                            {source}
                          </span>
                          {row['Classification'] && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                              {row['Classification']}
                            </span>
                          )}
                          <span className="text-sm font-black text-[#061534]">
                            {row['DMS No.'] || row['Record ID']}
                          </span>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${stage.color}`}>
                          {row['Status'] || stage.label}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 mt-2">{row['Subject']}</p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-xl p-3 border bg-sky-50 border-sky-300">
                        <div className="font-black text-sky-900">1. INCOMING</div>
                        <div className="text-[11px] text-slate-700 mt-1">Date: {row['Date'] || '—'}</div>
                        <div className="text-[11px] text-slate-700">
                          Forwarded: <strong>{row['Forwarded to'] || '—'}</strong>
                        </div>
                      </div>

                      <div
                        className={`rounded-xl p-3 border ${
                          stage.step >= 2 ? 'bg-rose-50 border-rose-300' : 'bg-slate-50 border-slate-200 opacity-60'
                        }`}
                      >
                        <div className="font-black text-rose-900">2. FOR ACTION</div>
                        <div className="text-[11px] text-slate-700 mt-1">
                          Action: <strong>{row['Action Needed'] || 'Pending'}</strong>
                        </div>
                        <div className="text-[11px] text-slate-700">
                          Date: {row['Action Date'] || '—'} ({row['Action Mode'] || '—'})
                        </div>
                      </div>

                      <div
                        className={`rounded-xl p-3 border ${
                          stage.step >= 3 ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200 opacity-60'
                        }`}
                      >
                        <div className="font-black text-amber-900">3. OUTGOING</div>
                        <div className="text-[11px] text-slate-700 mt-1">
                          Released: <strong>{row['Date of Release'] || 'Not yet'}</strong>
                        </div>
                        <div className="text-[11px] text-slate-700">
                          By: {row['Released by'] || '—'} ({row['Release Mode'] || '—'})
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-white border border-slate-200 rounded-xl p-3">
                      <div><span className="text-slate-500">Recipient:</span> <strong>{row['Recipient'] || '—'}</strong></div>
                      <div><span className="text-slate-500">DMS No. After Release:</span> <strong>{row['DMS No. After Release'] || '—'}</strong></div>
                      <div className="col-span-2"><span className="text-slate-500">Remarks:</span> {row['Remarks'] || '—'}</div>
                      <div className="col-span-2 flex flex-wrap items-center gap-3 pt-1">
                        <span className="text-slate-500">Scanned Copy:</span>
                        {row['Scanned File Link'] ? (
                          <>
                            <a
                              href={row['Scanned File Link']}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sky-700 hover:underline font-bold"
                            >
                              View in Drive →
                            </a>
                            {fileId && (
                              <button
                                type="button"
                                onClick={() => handleDownloadFile(fileId, row['Scanned File Name'])}
                                className="px-2.5 py-1 rounded-lg bg-[#061534] text-white font-bold text-[11px] cursor-pointer"
                              >
                                ⬇ Download File
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400">No scanned file uploaded yet</span>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-between">
                      <button
                        type="button"
                        onClick={() => setTrackedDoc(null)}
                        className="text-xs font-bold text-slate-600 hover:underline cursor-pointer"
                      >
                        ← Search Another Document
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowTrackModal(false);
                          setTab(source);
                          openEditModal(source, row);
                        }}
                        className="px-4 py-2 rounded-xl bg-[#061534] text-white text-xs font-bold cursor-pointer"
                      >
                        Update This Document
                      </button>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* ADD / EDIT MODAL */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-slate-800"
          >
            <h3 className="text-base font-black text-[#061534]">
              {editingRow
                ? `Update ${modalSource} Document (${editingRow['DMS No.'] || editingRow['Record ID']})`
                : `Add New ${modalSource} Document`}
            </h3>

            {/* 1. INCOMING */}
            <div className="border border-sky-200 bg-sky-50/40 rounded-xl p-4 space-y-3 text-xs">
              <div className="font-black text-sky-950 uppercase tracking-wider text-[11px]">
                1. Incoming Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Date</label>
                  <input
                    type="date"
                    required
                    value={form['Date'] || ''}
                    onChange={(e) => setForm({ ...form, Date: e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">
                    {modalSource === 'DMS' ? 'DMS No. *' : 'Non-DMS Tracking No.'}
                  </label>
                  <input
                    type="text"
                    required={modalSource === 'DMS'}
                    placeholder={modalSource === 'DMS' ? 'e.g. CARAGA-2026-10-01-001' : 'Auto if blank'}
                    value={form['DMS No.'] || ''}
                    onChange={(e) => setForm({ ...form, 'DMS No.': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Classification *</label>
                  <select
                    required
                    value={form['Classification'] || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm({ ...form, Classification: val });
                      if (val !== 'Others') setCustomClassification('');
                    }}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  >
                    <option value="">— Select Type —</option>
                    {classificationOptions.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    {form['Classification'] &&
                      form['Classification'] !== 'Others' &&
                      !classificationOptions.includes(form['Classification']) && (
                        <option value={form['Classification']}>{form['Classification']}</option>
                      )}
                  </select>
                </div>

                {/* Custom Classification Input when "Others" is selected */}
                {form['Classification'] === 'Others' && (
                  <div className="sm:col-span-3 bg-indigo-50 border border-indigo-200 rounded-xl p-3 space-y-2">
                    <label className="block font-bold text-indigo-950">
                      Specify New Classification *
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder="e.g. Transmittal Letter, Special Order, Notice of Meeting..."
                      value={customClassification}
                      onChange={(e) => setCustomClassification(e.target.value)}
                      className="w-full border border-indigo-300 bg-white rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-indigo-600"
                    />
                    <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-indigo-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveCustomToDropdown}
                        onChange={(e) => setSaveCustomToDropdown(e.target.checked)}
                        className="rounded border-indigo-400"
                      />
                      I-dugang sab ni sa Classification dropdown list (para mapilian na sa sunod)
                    </label>
                  </div>
                )}

                <div className="sm:col-span-3">
                  <label className="font-bold text-slate-700">Subject *</label>
                  <input
                    type="text"
                    required
                    value={form['Subject'] || ''}
                    onChange={(e) => setForm({ ...form, Subject: e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700">Forwarded to</label>
                  <select
                    value={form['Forwarded to'] || ''}
                    onChange={(e) => setForm({ ...form, 'Forwarded to': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  >
                    <option value="">— Select Person / Office —</option>
                    {forwardedToOptions.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                    {form['Forwarded to'] && !forwardedToOptions.includes(form['Forwarded to']) && (
                      <option value={form['Forwarded to']}>{form['Forwarded to']}</option>
                    )}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700">Remarks</label>
                  <input
                    type="text"
                    value={form['Remarks'] || ''}
                    onChange={(e) => setForm({ ...form, Remarks: e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
              </div>
            </div>

            {/* 2. FOR ACTION */}
            <div className="border border-rose-200 bg-rose-50/40 rounded-xl p-4 space-y-3 text-xs">
              <div className="font-black text-rose-950 uppercase tracking-wider text-[11px]">
                2. For Action
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Action Needed</label>
                  <select
                    value={form['Action Needed'] || ''}
                    onChange={(e) => setForm({ ...form, 'Action Needed': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  >
                    <option value="">— Select —</option>
                    {actionOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Mode</label>
                  <input
                    type="text"
                    placeholder="e.g. DMS / Email / Memo"
                    value={form['Action Mode'] || ''}
                    onChange={(e) => setForm({ ...form, 'Action Mode': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Action Date</label>
                  <input
                    type="date"
                    value={form['Action Date'] || ''}
                    onChange={(e) => setForm({ ...form, 'Action Date': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700">Action Subject / Notes</label>
                  <input
                    type="text"
                    value={form['Action Subject'] || ''}
                    onChange={(e) => setForm({ ...form, 'Action Subject': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Status</label>
                  <select
                    value={form['Status'] || 'Received'}
                    onChange={(e) => setForm({ ...form, Status: e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  >
                    {statusOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 3. OUTGOING */}
            <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-4 space-y-3 text-xs">
              <div className="font-black text-amber-950 uppercase tracking-wider text-[11px]">
                3. Outgoing / Release (Optional until released)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Date of Release</label>
                  <input
                    type="date"
                    value={form['Date of Release'] || ''}
                    onChange={(e) => setForm({ ...form, 'Date of Release': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Recipient</label>
                  <input
                    type="text"
                    value={form['Recipient'] || ''}
                    onChange={(e) => setForm({ ...form, Recipient: e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">DMS No. After Release</label>
                  <input
                    type="text"
                    value={form['DMS No. After Release'] || ''}
                    onChange={(e) => setForm({ ...form, 'DMS No. After Release': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Released by</label>
                  <input
                    type="text"
                    placeholder="e.g. Alexis Badon"
                    value={form['Released by'] || ''}
                    onChange={(e) => setForm({ ...form, 'Released by': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700">Mode of Release</label>
                  <select
                    value={form['Release Mode'] || ''}
                    onChange={(e) => setForm({ ...form, 'Release Mode': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  >
                    <option value="">— Select —</option>
                    {releaseModeOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Scanned File Upload */}
            <div className="text-xs">
              <label className="font-bold text-slate-700">
                Upload Scanned Copy (PDF max 4 MB / JPG &amp; PNG auto-compressed → Drive Date Folder)
              </label>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setPendingFile(e.target.files?.[0] || null)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#061534] text-white text-xs font-bold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save to Sheet & Drive'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
