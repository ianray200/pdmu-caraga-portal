'use client';

import React, { useEffect, useMemo, useState } from 'react';

type TabType = 'DMS' | 'Non-DMS';
type DocRow = Record<string, string>;

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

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
  const hasOutgoing = Boolean(
    (row['Date of Release'] || '').trim() ||
      (row['DMS No. After Release'] || '').trim() ||
      (row['Release Mode'] || '').trim() ||
      ['Released', 'Filed / Archived'].includes((row['Status'] || '').trim())
  );
  const hasAction = Boolean(
    (row['Action Needed'] || '').trim() ||
      (row['Forwarded to'] || '').trim() ||
      (row['Action Date'] || '').trim() ||
      ['For Review', 'For Action', 'Ongoing', 'For Signature', 'Complied / Acted Upon'].includes(
        (row['Status'] || '').trim()
      )
  );
  if (hasOutgoing) return { step: 3, label: 'Released / Outgoing', color: 'bg-emerald-100 text-emerald-800' };
  if (hasAction) return { step: 2, label: 'For Action / In Process', color: 'bg-amber-100 text-amber-800' };
  return { step: 1, label: 'Incoming / Logged', color: 'bg-sky-100 text-sky-800' };
}

export default function DocumentTracker() {
  const [tab, setTab] = useState<TabType>('DMS');
  const [dmsRows, setDmsRows] = useState<DocRow[]>([]);
  const [nonDmsRows, setNonDmsRows] = useState<DocRow[]>([]);
  const [dropdowns, setDropdowns] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  // Add / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingRow, setEditingRow] = useState<DocRow | null>(null);
  const [form, setForm] = useState<DocRow>({});
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Track Document Modal
  const [showTrackModal, setShowTrackModal] = useState(false);
  const [trackQuery, setTrackQuery] = useState('');
  const [trackedDoc, setTrackedDoc] = useState<{ source: TabType; row: DocRow } | null>(null);

  async function fetchTracker() {
    setLoading(true);
    setError('');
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
    }
  }

  useEffect(() => {
    fetchTracker();
  }, []);

  const allDocs = useMemo(
    () => [
      ...dmsRows.map((row) => ({ source: 'DMS' as TabType, row })),
      ...nonDmsRows.map((row) => ({ source: 'Non-DMS' as TabType, row })),
    ],
    [dmsRows, nonDmsRows]
  );

  const activeRows = tab === 'DMS' ? dmsRows : nonDmsRows;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (statusFilter !== 'ALL' && row['Status'] !== statusFilter) return false;
      if (!q) return true;
      return Object.values(row).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [activeRows, search, statusFilter]);

  const trackMatches = useMemo(() => {
    const q = trackQuery.trim().toLowerCase();
    if (!q) return allDocs.slice(0, 8);
    return allDocs.filter(({ row }) =>
      [
        row['DMS No.'],
        row['DMS No. After Release'],
        row['Record ID'],
        row['Subject'],
        row['Forwarded to'],
        row['Recipient'],
      ].some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [allDocs, trackQuery]);

  const kpis = useMemo(() => {
    const all = [...dmsRows, ...nonDmsRows];
    const released = all.filter((r) => getStageInfo(r).step === 3).length;
    const forAction = all.filter((r) => getStageInfo(r).step < 3).length;
    const scanned = all.filter((r) => (r['Scanned File Link'] || '').trim().length > 0).length;
    return {
      dmsCount: dmsRows.length,
      nonDmsCount: nonDmsRows.length,
      forAction,
      released,
      scanned,
    };
  }, [dmsRows, nonDmsRows]);

  const statusOptions = dropdowns['Incoming Statuses']?.length
    ? Array.from(new Set([...dropdowns['Incoming Statuses'], ...DEFAULT_STATUSES]))
    : DEFAULT_STATUSES;
  const actionOptions = dropdowns['Action Required']?.length
    ? dropdowns['Action Required']
    : DEFAULT_ACTIONS;
  const releaseModeOptions = dropdowns['Mode of Release']?.length
    ? Array.from(new Set(['Released via DMS', ...dropdowns['Mode of Release']]))
    : DEFAULT_RELEASE_MODES;

  function openAddModal() {
    const today = new Date().toISOString().slice(0, 10);
    setEditingRow(null);
    setPendingFile(null);
    setForm({
      Date: today,
      'DMS No.': '',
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

  function openEditModal(row: DocRow) {
    setEditingRow(row);
    setPendingFile(null);
    setForm({ ...row });
    setShowModal(true);
  }

  function openTrackForRow(source: TabType, row: DocRow) {
    setTrackedDoc({ source, row });
    setTrackQuery(row['DMS No.'] || row['Record ID'] || '');
    setShowTrackModal(true);
  }

  async function uploadScannedFile(
    rawFile: File,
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
    fd.append('tab', tab);
    fd.append('recordId', recordId);
    fd.append('dmsNo', dmsNo);
    fd.append('folderDate', folderDate || new Date().toISOString().slice(0, 10));

    const res = await fetch('/api/doc-tracker', { method: 'POST', body: fd });
    const data = await parseResponseSafely(res);
    if (!data.ok) throw new Error(data.error || 'Upload failed.');
    return data as { fileName: string; fileUrl: string; folderName?: string };
  }

  async function handleQuickRowUpload(row: DocRow, file: File) {
    const id = row['Record ID'];
    const rowDate = row['Date'] || new Date().toISOString().slice(0, 10);
    setUploadingId(id);
    setError('');
    setNotice('');
    try {
      const uploaded = await uploadScannedFile(file, id, row['DMS No.'] || id, rowDate);
      setNotice(`Uploaded "${uploaded.fileName}" sa Drive folder: ${uploaded.folderName || rowDate}`);
      await fetchTracker();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'File upload failed.');
    } finally {
      setUploadingId(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payloadRecord = { ...form };
      const recordDate = payloadRecord['Date'] || new Date().toISOString().slice(0, 10);

      if (pendingFile) {
        const uploaded = await uploadScannedFile(
          pendingFile,
          editingRow ? editingRow['Record ID'] : '',
          payloadRecord['DMS No.'] || '',
          recordDate
        );
        payloadRecord['Scanned File Name'] = uploaded.fileName;
        payloadRecord['Scanned File Link'] = uploaded.fileUrl;
      }

      const res = await fetch('/api/doc-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingRow ? 'update' : 'add',
          tab,
          record: payloadRecord,
        }),
      });
      const data = await parseResponseSafely(res);
      if (!data.ok) throw new Error(data.error || 'Save failed.');

      setShowModal(false);
      setNotice('Na-save na sa Google Sheet ug Google Drive.');
      await fetchTracker();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save record.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(recordId: string) {
    if (!confirm(`Delete record ${recordId} from ${tab} Tracker?`)) return;
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/doc-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', tab, recordId }),
      });
      const data = await parseResponseSafely(res);
      if (!data.ok) throw new Error(data.error || 'Delete failed.');
      await fetchTracker();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    }
  }

  return (
    <div className="space-y-5 text-slate-800">
      {/* KPI Dashboard */}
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
          <p className="text-xs font-bold uppercase text-rose-700">Incoming / For Action</p>
          <p className="text-2xl font-black text-rose-600 mt-1">{kpis.forAction}</p>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-amber-800">Released / Outgoing</p>
          <p className="text-2xl font-black text-amber-600 mt-1">{kpis.released}</p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-emerald-700">Scanned Files Linked</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">{kpis.scanned}</p>
        </div>
      </div>

      {/* Main Controls & Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Tabs + Track Document Button */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab('DMS');
                setStatusFilter('ALL');
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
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
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                tab === 'Non-DMS'
                  ? 'bg-[#061534] text-amber-300 shadow'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Non-DMS Documents ({nonDmsRows.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setTrackedDoc(null);
                setTrackQuery('');
                setShowTrackModal(true);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition cursor-pointer"
            >
              🔍 Track Document
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 rounded-xl bg-[#061534] hover:bg-blue-900 text-white text-xs font-bold cursor-pointer"
            >
              + Add {tab === 'DMS' ? 'DMS' : 'Non-DMS'} Document
            </button>
            <button
              type="button"
              onClick={fetchTracker}
              className="px-4 py-2 rounded-xl border border-amber-400 text-amber-800 hover:bg-amber-50 text-xs font-bold cursor-pointer"
            >
              {loading ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search DMS No., subject, forwarded to, recipient, status..."
            className="flex-1 min-w-[240px] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
          />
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

        {/* Color-Coded Lifecycle Table (Matching Reference Sheet) */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[11px] font-black uppercase tracking-wider text-center">
                <th colSpan={5} className="py-1.5 bg-sky-200 text-sky-950 border-r border-slate-300">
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
                <th className="p-2 min-w-[220px]">Subject</th>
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
                return (
                  <tr key={row['Record ID']} className="hover:bg-slate-50 align-top">
                    <td className="p-2 whitespace-nowrap text-slate-700">{row['Date']}</td>
                    <td className="p-2 font-bold text-blue-950 whitespace-nowrap">
                      {row['DMS No.'] || row['Record ID']}
                      <div className="text-[10px] font-normal text-slate-400">{row['Record ID']}</div>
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
                          <a
                            href={row['Scanned File Link']}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-700 hover:underline font-bold"
                          >
                            View
                          </a>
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
                              if (f) handleQuickRowUpload(row, f);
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
                        onClick={() => openEditModal(row)}
                        className="text-blue-700 hover:underline font-semibold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row['Record ID'])}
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
                  <td colSpan={14} className="p-8 text-center text-slate-400">
                    No {tab} documents recorded yet. Click <strong>+ Add {tab} Document</strong> to log one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* TRACK DOCUMENT MODAL */}
      {showTrackModal && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-black text-[#061534]">Track Document Status</h3>
                <p className="text-xs text-slate-500">
                  Search by DMS No., Non-DMS Tracking No., Subject, or Forwarded To.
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
              placeholder="Enter DMS No. (e.g. CARAGA-2026-10-01-001) or Subject..."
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
                return (
                  <div className="space-y-4">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#061534] text-amber-300 mr-2">
                            {source}
                          </span>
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

                    {/* 3-Stage Stepper */}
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
                      <div className="col-span-2">
                        <span className="text-slate-500">Scanned Copy:</span>{' '}
                        {row['Scanned File Link'] ? (
                          <a
                            href={row['Scanned File Link']}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-700 hover:underline font-bold"
                          >
                            Open Scanned File in Google Drive →
                          </a>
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
                          openEditModal(row);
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

      {/* ADD / EDIT MODAL (Grouped into INCOMING -> FOR ACTION -> OUTGOING) */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-slate-800"
          >
            <h3 className="text-base font-black text-[#061534]">
              {editingRow
                ? `Update ${tab} Document (${editingRow['DMS No.'] || editingRow['Record ID']})`
                : `Add New ${tab} Document`}
            </h3>

            {/* Section 1: INCOMING */}
            <div className="border border-sky-200 bg-sky-50/40 rounded-xl p-4 space-y-3 text-xs">
              <div className="font-black text-sky-950 uppercase tracking-wider text-[11px]">
                1. Incoming Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    {tab === 'DMS' ? 'DMS No. *' : 'Non-DMS Tracking No. (leave blank for auto)'}
                  </label>
                  <input
                    type="text"
                    required={tab === 'DMS'}
                    placeholder={tab === 'DMS' ? 'e.g. CARAGA-2026-10-01-001' : 'Auto-generated if blank'}
                    value={form['DMS No.'] || ''}
                    onChange={(e) => setForm({ ...form, 'DMS No.': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div className="sm:col-span-2">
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
                  <input
                    type="text"
                    placeholder="e.g. PDMU Chief / Engr. Dela Cruz"
                    value={form['Forwarded to'] || ''}
                    onChange={(e) => setForm({ ...form, 'Forwarded to': e.target.value })}
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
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

            {/* Section 2: FOR ACTION */}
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

            {/* Section 3: OUTGOING */}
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
