'use client';

import React, { useState } from 'react';
import Link from 'next/link';

const LOCAL_STORAGE_KEY = 'pdmu_issues_concerns_v1';

const CATEGORIES = [
  'LGSF / Project Implementation',
  'LGU Coordination & Governance',
  'Portal & Technical Support',
  'Financial / Fund Utilization',
  'General Inquiry',
];

const PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];

function validateImageFiles(
  files: FileList | null,
  onError: (msg: string) => void
): File[] {
  if (!files || files.length === 0) return [];
  const validFiles: File[] = [];

  for (const file of Array.from(files)) {
    if (!file.type.startsWith('image/')) {
      onError(`"${file.name}" is not a valid image file (JPG, PNG, WEBP).`);
      return [];
    }
    validFiles.push(file);
  }

  return validFiles;
}

async function uploadFilesToSupabaseStorage(files: File[]): Promise<string[]> {
  const uploadedUrls: string[] = [];

  for (const file of files) {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });

    const rawText = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }

    if (!res.ok) {
      throw new Error(
        typeof data?.error === 'string' && data.error.trim().length > 0
          ? data.error
          : `Failed to upload "${file.name}" (HTTP ${res.status})`
      );
    }

    if (Array.isArray(data.urls) && data.urls.length > 0) {
      const batch = (data.urls as unknown[])
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter((u) => u.length > 0);
      uploadedUrls.push(...batch);
    } else if (typeof data.url === 'string' && data.url.trim().length > 0) {
      uploadedUrls.push(data.url.trim());
    } else {
      throw new Error(`No URL returned after uploading "${file.name}".`);
    }
  }

  return uploadedUrls;
}

export default function IssuesAndConcernsPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [lguOrOffice, setLguOrOffice] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [priority, setPriority] = useState('Normal');
  const [message, setMessage] = useState('');

  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<{
    id: string;
  } | null>(null);

  async function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setSubmitError(null);
    setSubmitSuccess(null);

    const validFiles = validateImageFiles(e.target.files, (msg) =>
      setSubmitError(msg)
    );
    e.target.value = '';
    if (validFiles.length === 0) return;

    const previews = validFiles.map((file) => URL.createObjectURL(file));
    setPhotoUrls((prev) => [...prev, ...previews]);
    setUploadingPhotos(true);

    try {
      const uploaded = await uploadFilesToSupabaseStorage(validFiles);
      setPhotoUrls((prev) => {
        const withoutPreviews = prev.filter((u) => !previews.includes(u));
        return [...withoutPreviews, ...uploaded];
      });
      previews.forEach((u) => URL.revokeObjectURL(u));
    } catch (err) {
      setPhotoUrls((prev) => prev.filter((u) => !previews.includes(u)));
      previews.forEach((u) => URL.revokeObjectURL(u));
      setSubmitError(
        err instanceof Error ? err.message : 'Napakyas ang pag-upload sa photo.'
      );
    } finally {
      setUploadingPhotos(false);
    }
  }

  function handleRemovePhoto(indexToRemove: number) {
    const target = photoUrls[indexToRemove];
    if (target && target.startsWith('blob:')) {
      URL.revokeObjectURL(target);
    }
    setPhotoUrls((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (uploadingPhotos) {
      setSubmitError(
        'Palihug hulata nga mahuman ang pag-upload sa photo ayha mo-submit.'
      );
      return;
    }

    if (!name.trim() || !email.trim() || !message.trim()) {
      setSubmitError(
        'Palihug isulod ang Full Name, Email Address, ug Issue / Concern Details.'
      );
      return;
    }

    const cleanPhotos = photoUrls
      .filter((u) => !u.startsWith('blob:'))
      .map((u) => u.trim())
      .filter((u) => u.length > 0);

    setSubmitting(true);
    const generatedId = `ISS-${Date.now().toString().slice(-6)}`;
    const submittedAt = new Date().toLocaleString('en-PH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const payload = {
      id: generatedId,
      name: name.trim(),
      email: email.trim(),
      lguOrOffice: lguOrOffice.trim() || 'DILG Caraga / LGU Stakeholder',
      category,
      priority,
      message: message.trim(),
      photos: cleanPhotos,
      submittedAt,
    };

    try {
      const res = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Napakyas ang pag-submit sa concern.');
      }

      try {
        const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '[]');
        const nextList = Array.isArray(existing) ? [payload, ...existing] : [payload];
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextList.slice(0, 50)));
      } catch {
        // Ignore storage errors
      }

      setSubmitSuccess({ id: data.id || generatedId });
      setName('');
      setEmail('');
      setLguOrOffice('');
      setCategory(CATEGORIES[0]);
      setPriority('Normal');
      setMessage('');
      setPhotoUrls([]);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'May sayop sa pagpadala sa concern.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <Link
            href="/"
            className="text-sm font-medium text-blue-900 hover:underline"
          >
            &larr; Back to Home
          </Link>
        </div>

        <div className="mb-8 text-center">
          <span className="inline-block rounded-full bg-amber-100 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-900">
            DILG CARAGA &bull; PDMU SUPPORT DESK
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1736] sm:text-4xl">
            Issues &amp; Concerns
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
            Report project implementation bottlenecks, LGU coordination concerns, or
            portal support requests to PDMU Caraga.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Form Card */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-bold text-[#0b1736]">
              Submit an issue or concern
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Have a project gap, LGU concern, or technical issue? Fill out the form
              below to log your concern with PDMU Caraga.
            </p>

            {submitError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
                {submitError}
              </div>
            )}

            {submitSuccess && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                <div className="font-bold">
                  Na-log na ang imong concern! Reference ID: {submitSuccess.id}
                </div>
                <p className="mt-1 text-emerald-800">
                  Nadawat na sa PDMU Caraga system ang imong concern para sa review ug
                  aksyon.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Email Address <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    LGU / Province / Office
                  </label>
                  <input
                    type="text"
                    value={lguOrOffice}
                    onChange={(e) => setLguOrOffice(e.target.value)}
                    placeholder="e.g., Agusan del Sur / Butuan"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Priority Level
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                  >
                    {PRIORITIES.map((prio) => (
                      <option key={prio} value={prio}>
                        {prio}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Issue / Concern Details <span className="text-red-600">*</span>
                </label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe the issue, project title, location, or concern in detail..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-900 focus:outline-none"
                />
              </div>

              {/* Photo Attachment Field */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Attach Photos (Optional)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-[#0b1736] transition hover:border-[#0b1736] hover:bg-slate-100">
                    <span>
                      {uploadingPhotos ? 'Uploading photo(s)...' : '+ Choose Photos'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingPhotos || submitting}
                      onChange={handlePhotoSelect}
                      className="hidden"
                    />
                  </label>
                  <span className="text-xs text-slate-500">
                    JPG, PNG, WEBP &bull; Ma-save sa Supabase
                  </span>
                </div>

                {photoUrls.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {photoUrls.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={url}
                          alt={`Attached photo ${idx + 1}`}
                          className="h-24 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(idx)}
                          aria-label={`Remove photo ${idx + 1}`}
                          className="absolute right-1.5 top-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white shadow hover:bg-red-700"
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting || uploadingPhotos}
                  className="rounded-xl bg-[#0b1736] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#162859] disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit Concern'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Helpdesk Card */}
          <div className="lg:col-span-4">
            <div className="rounded-2xl bg-[#07112b] p-6 text-white shadow-md">
              <span className="inline-block rounded bg-amber-400/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                PDMU HELPDESK
              </span>
              <h3 className="mt-3 text-2xl font-bold">
                Hi! We are here to assist you.
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Concern submissions are recorded in our PDMU Caraga system for
                tracking and action.
              </p>

              <div className="mt-5 space-y-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    OFFICIAL EMAIL
                  </div>
                  <div className="mt-1 text-sm font-semibold text-white">
                    pdmu.dilg13@gmail.com
                  </div>
                  <div className="text-xs text-slate-400">
                    DILG Caraga &bull; PDMU Region XIII
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    SUPPORT HOURS
                  </div>
                  <div className="mt-1 text-sm font-semibold text-white">
                    Mon &ndash; Fri, 8:00 AM &ndash; 5:00 PM
                  </div>
                  <div className="text-xs text-slate-400">
                    Philippine Standard Time (PST)
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    QUICK PORTAL LINKS
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-200">
                    <li>
                      <Link href="/" className="hover:underline">
                        &rarr; PDMU Portal Home
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
