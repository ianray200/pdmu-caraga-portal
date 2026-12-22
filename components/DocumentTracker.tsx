'use client';

import React, { useEffect, useMemo, useState } from 'react';

type TabType = 'Incoming' | 'Outgoing';
type DocRow = Record<string, string>;

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel limit is 4.5 MB)

async function parseResponseSafely(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    if (res.status === 413 || text.toLowerCase().includes('request entity too large')) {
      return {
        ok: false,
        error: 'Dako ra kaayo ang file (lapas 4 MB limit sa server). Palihug i-compress una ang PDF o i-scan sa 150 DPI.',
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

export default function DocumentTracker() {
  const [tab, setTab] = useState<TabType>('Incoming');
  const [incoming, setIncoming] = useState<DocRow[]>([]);
  const [outgoing, setOutgoing] = useState<DocRow[]>([]);
  const [dropdowns, setDropdowns] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  // Modal state for Add / Edit
  const [showModal, setShowModal] = useState(false);
  const [editingRow, setEditingRow] = useState<DocRow | null>(null);
  const [form, setForm] = useState<DocRow>({});
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function fetchTracker() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/doc-tracker', { cache: 'no-store' });
      const data = await parseResponseSafely(res);
      if (!data.ok) throw new Error(data.error || 'Failed to sync tracker.');
      setIncoming(data.incoming || []);
      setOutgoing(data.outgoing || []);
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

  const activeRows = tab === 'Incoming' ? incoming : outgoing;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (statusFilter !== 'ALL' && row['Status'] !== statusFilter) return false;
      if (!q) return true;
      return Object.values(row).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [activeRows, search, statusFilter]);

  const kpis = useMemo(() => {
    const pendingIn = incoming.filter((r) =>
      ['Received', 'For Review', 'For Action'].includes(r['Status'])
    ).length;
    const compliedIn = incoming.filter((r) =>
      ['Complied / Acted Upon', 'Filed / Archived'].includes(r['Status'])
    ).length;
    const scannedCount = [...incoming, ...outgoing].filter(
      (r) => (r['Scanned File Link'] || '').trim().length > 0
    ).length;
    return {
      totalIncoming: incoming.length,
      pendingIn,
      compliedIn,
      totalOutgoing: outgoing.length,
      scannedCount,
    };
  }, [incoming, outgoing]);

  function openAddModal() {
    const today = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toTimeString().slice(0, 5);
    setEditingRow(null);
    setPendingFile(null);
    setForm(
      tab === 'Incoming'
        ? {
            'Date Received': today,
            'Time Received': nowTime,
            'Document Date': today,
            'Document Type': dropdowns['Document Types']?.[0] || 'Letter',
            'Province / Area': 'Regional',
            'Action Required': 'For Review',
            Status: 'Received',
          }
        : {
            'Date Released': today,
            'Time Released': nowTime,
            'Document Date': today,
            'Document Type': dropdowns['Document Types']?.[0] || 'Letter',
            'Province / Area': 'Regional',
            'Mode of Release': 'Email',
            Status: 'Released',
          }
    );
    setShowModal(true);
  }

  function openEditModal(row: DocRow) {
    setEditingRow(row);
    setPendingFile(null);
    setForm({ ...row });
    setShowModal(true);
  }

  async function uploadScannedFile(
    rawFile: File,
    recordId: string,
    controlNo: string,
    folderDate: string
  ) {
    const fileToUpload = await compressImageIfNeeded(rawFile);
    if (fileToUpload.size > MAX_UPLOAD_BYTES) {
      throw new Error(
        `Dako ra kaayo ang "${rawFile.name}" (${(fileToUpload.size / (1024 * 1024)).toFixed(1)} MB). Maximum 4 MB ang upload limit — palihug i-compress una ang PDF o i-scan sa 150 DPI.`
      );
    }

    const fd = new FormData();
    fd.append('file', fileToUpload);
    fd.append('tab', tab);
    fd.append('recordId', recordId);
    fd.append('controlNo', controlNo);
    fd.append('folderDate', folderDate || new Date().toISOString().slice(0, 10));

    const res = await fetch('/api/doc-tracker', { method: 'POST', body: fd });
    const data = await parseResponseSafely(res);
    if (!data.ok) throw new Error(data.error || 'Upload failed.');
    return data as { fileName: string; fileUrl: string; folderName?: string };
  }

  async function handleQuickRowUpload(row: DocRow, file: File) {
    const id = row['Record ID'];
    const rowDate =
      (tab === 'Incoming' ? row['Date Received'] : row['Date Released']) ||
      new Date().toISOString().slice(0, 10);

    setUploadingId(id);
    setError('');
    setNotice('');
    try {
      const uploaded = await uploadScannedFile(file, id, row['Control No.'] || '', rowDate);
      setNotice(
        `Uploaded "${uploaded.fileName}" sa Drive folder: ${uploaded.folderName || rowDate}`
      );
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
      const recordDate =
        (tab === 'Incoming'
          ? payloadRecord['Date Received']
          : payloadRecord['Date Released']) || new Date().toISOString().slice(0, 10);

      if (pendingFile) {
        const uploaded = await uploadScannedFile(
          pendingFile,
          editingRow ? editingRow['Record ID'] : '',
          payloadRecord['Control No.'] || '',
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
    if (!confirm(`Delete record ${recordId} from ${tab}?`)) return;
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

  const statusOptions =
    tab === 'Incoming'
      ? dropdowns['Incoming Statuses'] || [
          'Received',
          'For Review',
          'For Action',
          'Complied / Acted Upon',
          'Filed / Archived',
        ]
      : dropdowns['Outgoing Statuses'] || [
          'Draft',
          'For Signature',
          'Released',
          'Acknowledged',
          'Filed',
        ];

  return (
    <div className="space-y-5 text-slate-800">
      {/* Website KPI Dashboard */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">Total Incoming</p>
          <p className="text-2xl font-black text-blue-950 mt-1">{kpis.totalIncoming}</p>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-amber-700">Pending / For Action</p>
          <p className="text-2xl font-black text-amber-600 mt-1">{kpis.pendingIn}</p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-emerald-700">Complied / Filed</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">{kpis.compliedIn}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">Total Outgoing</p>
          <p className="text-2xl font-black text-indigo-900 mt-1">{kpis.totalOutgoing}</p>
        </div>
        <div className="bg-white border border-sky-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase text-sky-700">Scanned Files Linked</p>
          <p className="text-2xl font-black text-sky-600 mt-1">{kpis.scannedCount}</p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {(['Incoming', 'Outgoing'] as TabType[]).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTab(t);
                  setStatusFilter('ALL');
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === t
                    ? 'bg-blue-950 text-amber-300 shadow'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t === 'Incoming'
                  ? `Receiving / Incoming (${incoming.length})`
                  : `Outgoing / Released (${outgoing.length})`}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              onClick={openAddModal}
              className="px-4 py-2 rounded-xl bg-blue-950 hover:bg-blue-900 text-white text-xs font-bold cursor-pointer"
            >
              + Add {tab} Document
            </button>
            <button
              onClick={fetchTracker}
              className="px-4 py-2 rounded-xl border border-amber-400 text-amber-800 hover:bg-amber-50 text-xs font-bold cursor-pointer"
            >
              {loading ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search control no., subject, office, province, filename..."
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

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="p-2.5">Control No.</th>
                <th className="p-2.5">{tab === 'Incoming' ? 'Date Received' : 'Date Released'}</th>
                <th className="p-2.5">Type &amp; Subject</th>
                <th className="p-2.5">{tab === 'Incoming' ? 'Sender Office' : 'Recipient Office'}</th>
                <th className="p-2.5">Province / Area</th>
                <th className="p-2.5">Status</th>
                <th className="p-2.5">Scanned Copy (Drive)</th>
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredRows.map((row) => (
                <tr key={row['Record ID']} className="hover:bg-slate-50">
                  <td className="p-2.5 font-bold text-blue-950 whitespace-nowrap">
                    {row['Control No.']}
                    <div className="text-[10px] font-normal text-slate-500">{row['Record ID']}</div>
                  </td>
                  <td className="p-2.5 whitespace-nowrap text-slate-700">
                    {tab === 'Incoming' ? row['Date Received'] : row['Date Released']}
                  </td>
                  <td className="p-2.5 max-w-xs">
                    <span className="inline-block bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[10px] font-semibold mr-1.5">
                      {row['Document Type']}
                    </span>
                    <span className="font-medium text-slate-900">{row['Subject / Particulars']}</span>
                  </td>
                  <td className="p-2.5 text-slate-700">
                    {tab === 'Incoming'
                      ? row['Source / Sender Office']
                      : row['Recipient / Destination Office']}
                  </td>
                  <td className="p-2.5 whitespace-nowrap text-slate-700">{row['Province / Area']}</td>
                  <td className="p-2.5 whitespace-nowrap">
                    <span className="px-2 py-1 rounded-full bg-blue-50 text-blue-800 font-semibold text-[11px]">
                      {row['Status']}
                    </span>
                  </td>
                  <td className="p-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      {row['Scanned File Link'] ? (
                        <a
                          href={row['Scanned File Link']}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sky-700 hover:underline font-semibold"
                        >
                          View Scan
                        </a>
                      ) : (
                        <span className="text-slate-400">No scan</span>
                      )}
                      <label className="cursor-pointer px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[10px]">
                        {uploadingId === row['Record ID'] ? 'Uploading...' : 'Upload Scan'}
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
                  <td className="p-2.5 text-right whitespace-nowrap space-x-2">
                    <button
                      onClick={() => openEditModal(row)}
                      className="text-blue-700 hover:underline font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(row['Record ID'])}
                      className="text-red-600 hover:underline font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && filteredRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-400">
                    No documents found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-slate-800"
          >
            <h3 className="text-base font-black text-blue-950">
              {editingRow ? `Edit ${tab} Document` : `Add New ${tab} Document`}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-600">Control No. (leave blank for auto)</label>
                <input
                  type="text"
                  value={form['Control No.'] || ''}
                  onChange={(e) => setForm({ ...form, 'Control No.': e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600">
                  {tab === 'Incoming' ? 'Date Received' : 'Date Released'}
                </label>
                <input
                  type="date"
                  required
                  value={(tab === 'Incoming' ? form['Date Received'] : form['Date Released']) || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      [tab === 'Incoming' ? 'Date Received' : 'Date Released']: e.target.value,
                    })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600">Document Type</label>
                <select
                  value={form['Document Type'] || ''}
                  onChange={(e) => setForm({ ...form, 'Document Type': e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                >
                  {(
                    dropdowns['Document Types'] || [
                      'Memorandum',
                      'Letter',
                      'Request',
                      'Report',
                      'Endorsement',
                      'Liquidation / MOV',
                    ]
                  ).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600">Province / Area</label>
                <select
                  value={form['Province / Area'] || ''}
                  onChange={(e) => setForm({ ...form, 'Province / Area': e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                >
                  {(
                    dropdowns['Provinces / Areas'] || [
                      'Regional',
                      'Agusan del Norte',
                      'Agusan del Sur',
                      'Province of Dinagat Islands',
                      'Surigao del Norte',
                      'Surigao del Sur',
                      'Central Office',
                    ]
                  ).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-600">Subject / Particulars</label>
                <input
                  type="text"
                  required
                  value={form['Subject / Particulars'] || ''}
                  onChange={(e) => setForm({ ...form, 'Subject / Particulars': e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600">
                  {tab === 'Incoming' ? 'Source / Sender Office' : 'Recipient / Destination Office'}
                </label>
                <input
                  type="text"
                  required
                  value={
                    (tab === 'Incoming'
                      ? form['Source / Sender Office']
                      : form['Recipient / Destination Office']) || ''
                  }
                  onChange={(e) =>
                    setForm({
                      ...form,
                      [tab === 'Incoming'
                        ? 'Source / Sender Office'
                        : 'Recipient / Destination Office']: e.target.value,
                    })
                  }
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600">Status</label>
                <select
                  value={form['Status'] || ''}
                  onChange={(e) => setForm({ ...form, Status: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                >
                  {statusOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-600">
                  Upload Scanned Document (PDF max 4 MB / JPG &amp; PNG auto-compressed — saves to Date folder in Drive)
                </label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setPendingFile(e.target.files?.[0] || null)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-600">Remarks</label>
                <textarea
                  rows={2}
                  value={form['Remarks'] || ''}
                  onChange={(e) => setForm({ ...form, Remarks: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 mt-1 text-slate-900"
                />
              </div>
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
                className="px-4 py-2 rounded-xl bg-blue-950 text-white text-xs font-bold cursor-pointer"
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
