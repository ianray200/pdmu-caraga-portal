'use client';

import { useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

interface IssueSubmission {
  id: string;
  name: string;
  email: string;
  lguOrOffice: string;
  category: string;
  priority: string;
  message: string;
  submittedAt: string;
  savedToSupabase?: boolean;
  emailSent?: boolean;
  emailWarning?: string | null;
}

const STORAGE_KEY = 'pdmu_issues_concerns_v1';

const issueCategories = [
  'LGSF / Project Implementation',
  'SBDP / Barangay Concerns',
  'FALGU / GEF / Other Funding',
  'Financial / Liquidation / Status',
  'PDMU Web Portal / Data / Upload',
  'General Inquiry / Technical Assistance',
];

const priorityLevels = ['Normal', 'Urgent', 'High'];

export default function IssuesAndConcernsPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [lguOrOffice, setLguOrOffice] = useState('');
  const [category, setCategory] = useState(issueCategories[0]);
  const [priority, setPriority] = useState('Normal');
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<IssueSubmission | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedRecord(null);

    if (!name.trim() || !email.trim() || !message.trim()) {
      setErrorMsg('Please complete your name, email address, and issue details.');
      return;
    }

    setSubmitting(true);

    const record: IssueSubmission = {
      id: `ISS-${Date.now().toString().slice(-6)}`,
      name: name.trim(),
      email: email.trim(),
      lguOrOffice: lguOrOffice.trim() || 'DILG Caraga / LGU Stakeholder',
      category,
      priority,
      message: message.trim(),
      submittedAt: new Date().toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    };

    try {
      const res = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to record concern right now.');
      }

      const finalRecord: IssueSubmission = {
        ...record,
        savedToSupabase: Boolean(data?.savedToSupabase),
        emailSent: Boolean(data?.emailSent),
        emailWarning: typeof data?.emailWarning === 'string' ? data.emailWarning : null,
      };

      try {
        const existingRaw = window.localStorage.getItem(STORAGE_KEY);
        const existingList: IssueSubmission[] = existingRaw ? JSON.parse(existingRaw) : [];
        const updatedList = Array.isArray(existingList)
          ? [finalRecord, ...existingList]
          : [finalRecord];
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
      } catch {
        // Ignore localStorage quota issues
      }

      setSubmittedRecord(finalRecord);
      setName('');
      setEmail('');
      setLguOrOffice('');
      setCategory(issueCategories[0]);
      setPriority('Normal');
      setMessage('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to submit your concern right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-slate-900 font-sans flex flex-col">
      {/* Top Bar */}
      <div className="bg-blue-950 text-slate-200 text-[11px] py-1.5 text-center font-medium tracking-wide">
        PDMU Web portal V.2 • DILG Caraga Region XIII
      </div>

      {/* Navigation Bar */}
      <Navbar />

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="mb-4">
          <Link
            href="/"
            className="text-xs font-semibold text-blue-900 hover:underline"
          >
            ← Back to Home
          </Link>
        </div>

        {/* Centered Page Title */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1 rounded-full mb-2">
            DILG Caraga • PDMU Support Desk
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#061534] tracking-tight">
            Issues &amp; Concerns
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-600 mt-2">
            Report project implementation bottlenecks, LGU coordination concerns, or portal support requests to PDMU Caraga.
          </p>
        </div>

        {/* Two-Column Card Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Issue Form Card */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#061534] tracking-tight">
              Submit an issue or concern
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-500 mt-1 mb-6">
              Have a project gap, LGU concern, or technical issue? Fill out the form below to log your concern with PDMU Caraga.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    LGU / Province / Office
                  </label>
                  <input
                    type="text"
                    value={lguOrOffice}
                    onChange={(e) => setLguOrOffice(e.target.value)}
                    placeholder="e.g., Agusan del Sur / Butuan"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                  >
                    {issueCategories.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Priority Level
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                  >
                    {priorityLevels.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Issue / Concern Details <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe the issue, project title, location, or concern in detail..."
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#061534]"
                />
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800">
                  {errorMsg}
                </div>
              )}

              {submittedRecord && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3.5 text-xs sm:text-sm text-emerald-950 space-y-1">
                  <p className="font-extrabold">
                    Concern logged &amp; recorded • Reference #{submittedRecord.id}
                  </p>
                  <p className="text-xs font-medium text-emerald-800">
                    Category: <strong>{submittedRecord.category}</strong> ({submittedRecord.priority}) • Submitted on {submittedRecord.submittedAt}
                  </p>
                  {submittedRecord.emailSent && (
                    <p className="text-xs font-semibold text-emerald-900">
                      Email notification also dispatched.
                    </p>
                  )}
                  {!submittedRecord.emailSent && submittedRecord.emailWarning && (
                    <p className="text-[11px] font-medium text-emerald-800/90">
                      Saved to PDMU database (direct email pending domain verification).
                    </p>
                  )}
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#061534] hover:bg-[#0d2558] text-white text-xs sm:text-sm font-bold px-6 py-3 rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Submitting Concern...' : 'Submit Concern'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Dark Navy Help & Support Card */}
          <aside className="lg:col-span-4 bg-[#061534] text-white rounded-2xl p-6 sm:p-7 shadow-xl border-b-4 border-amber-500 space-y-5">
            <div>
              <span className="inline-block bg-amber-500 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-2">
                PDMU Helpdesk
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold leading-snug">
                Hi! We are here to assist you.
              </h2>
              <p className="text-xs font-medium text-slate-300 mt-1">
                Concern submissions are recorded in our PDMU Caraga system for tracking and action.
              </p>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl bg-white/10 border border-white/10 p-3.5 flex items-start gap-3">
                <span className="text-base leading-none mt-0.5">✉️</span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Official Email
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-white mt-0.5 break-all">
                    pdmu.dilg13@gmail.com
                  </p>
                  <p className="text-[11px] text-slate-300">
                    DILG Caraga • PDMU Region XIII
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-white/10 border border-white/10 p-3.5 flex items-start gap-3">
                <span className="text-base leading-none mt-0.5">🕒</span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Support Hours
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-white mt-0.5">
                    Mon – Fri, 8:00 AM – 5:00 PM
                  </p>
                  <p className="text-[11px] text-slate-300">
                    Philippine Standard Time (PST)
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-white/10 border border-white/10 p-3.5 flex items-start gap-3">
                <span className="text-base leading-none mt-0.5">📌</span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Quick Portal Links
                  </p>
                  <div className="mt-1.5 flex flex-col gap-1.5 text-xs font-semibold">
                    <Link
                      href="/funding-programs/lgsf"
                      className="text-slate-100 hover:text-amber-300 transition"
                    >
                      → LGSF Dashboard &amp; Gaps
                    </Link>
                    <Link
                      href="/virtual-office"
                      className="text-slate-100 hover:text-amber-300 transition"
                    >
                      → PDMU Virtual Office
                    </Link>
                    <Link
                      href="/others/issuances-and-guidelines"
                      className="text-slate-100 hover:text-amber-300 transition"
                    >
                      → Issuances &amp; Guidelines
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 text-xs font-medium py-5 px-4 text-center border-t border-slate-800">
        PDMU Webportal V.2 • DILG Caraga Region XIII
      </footer>
    </div>
  );
}
