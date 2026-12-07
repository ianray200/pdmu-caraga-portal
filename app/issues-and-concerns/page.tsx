'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

interface IssueRecord {
  id: string;
  name: string;
  email: string;
  lgu_or_office: string;
  category: string;
  priority: string;
  message: string;
  submitted_at: string;
  created_at?: string;
}

const LOCAL_STORAGE_KEY = 'pdmu_issues_concerns_v1';

const CATEGORIES = [
  'LGSF / Project Implementation',
  'LGU Coordination & Governance',
  'Portal & Technical Support',
  'Financial / Fund Utilization',
  'General Inquiry',
];

const PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];

export default function IssuesAndConcernsPage() {
  const [activeTab, setActiveTab] = useState<'submit' | 'inbox'>('submit');

  // Form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [lguOrOffice, setLguOrOffice] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [priority, setPriority] = useState('Normal');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<{
    id: string;
    savedToSupabase: boolean;
    emailSent: boolean;
    emailWarning?: string | null;
  } | null>(null);

  // Inbox state
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [selectedIssue, setSelectedIssue] = useState<IssueRecord | null>(null);

  async function fetchInbox(selectFirstIfEmpty = false) {
    setLoadingInbox(true);
    setInboxError(null);
    try {
      const res = await fetch('/api/issues', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Failed to load issues from database.');
      }
      const list: IssueRecord[] = Array.isArray(data.issues) ? data.issues : [];
      setIssues(list);
      if (list.length > 0 && (selectFirstIfEmpty || !selectedIssue)) {
        setSelectedIssue(list[0]);
      } else if (list.length === 0) {
        setSelectedIssue(null);
      }
    } catch (err) {
      setInboxError(
        err instanceof Error ? err.message : 'Unable to load concerns inbox.'
      );
    } finally {
      setLoadingInbox(false);
    }
  }

  useEffect(() => {
    fetchInbox(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeTab === 'inbox') {
      fetchInbox(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issues.filter((item) => {
      const matchesPriority =
        priorityFilter === 'All' ||
        String(item.priority || '').toLowerCase() === priorityFilter.toLowerCase();
      if (!matchesPriority) return false;
      if (!q) return true;

      return (
        String(item.id || '').toLowerCase().includes(q) ||
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.email || '').toLowerCase().includes(q) ||
        String(item.lgu_or_office || '').toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q) ||
        String(item.message || '').toLowerCase().includes(q)
      );
    });
  }, [issues, searchQuery, priorityFilter]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!name.trim() || !email.trim() || !message.trim()) {
      setSubmitError('Palihug isulod ang Full Name, Email Address, ug Issue / Concern Details.');
      return;
    }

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

      // Optional local backup copy
      try {
        const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '[]');
        const nextList = Array.isArray(existing) ? [payload, ...existing] : [payload];
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextList.slice(0, 50)));
      } catch {
        // Ignore storage errors
      }

      setSubmitSuccess({
        id: data.id || generatedId,
        savedToSupabase: Boolean(data.savedToSupabase),
        emailSent: Boolean(data.emailSent),
        emailWarning: data.emailWarning || null,
      });

      setName('');
      setEmail('');
      setLguOrOffice('');
      setCategory(CATEGORIES[0]);
      setPriority('Normal');
      setMessage('');

      // Refresh inbox list in background so it's ready anytime
      await fetchInbox(false);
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
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="text-sm font-medium text-blue-900 hover:underline"
          >
            &larr; Back to Home
          </Link>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('submit')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'submit'
                  ? 'bg-[#0b1736] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              Submit Concern
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'inbox'
                  ? 'bg-[#0b1736] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>Concerns Inbox</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  activeTab === 'inbox'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-100 text-slate-800'
                }`}
              >
                {issues.length}
              </span>
            </button>
          </div>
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

        {activeTab === 'submit' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Form Card */}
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
                    Naka-save na kini sa database (`public.issues`) ug makita dayon sa{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('inbox')}
                      className="font-semibold underline hover:text-emerald-950"
                    >
                      Concerns Inbox
                    </button>
                    .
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

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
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
                        <button
                          type="button"
                          onClick={() => setActiveTab('inbox')}
                          className="font-semibold text-amber-300 hover:underline"
                        >
                          &rarr; View Concerns Inbox ({issues.length})
                        </button>
                      </li>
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
        ) : (
          /* Built-in Inbox View */
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-bold text-[#0b1736]">
                  Submitted Issues &amp; Concerns Inbox
                </h2>
                <p className="text-xs text-slate-500">
                  Live records gikan sa Supabase (`public.issues`) — accessible across all
                  devices.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fetchInbox(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {loadingInbox ? 'Refreshing...' : 'Refresh'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('submit')}
                  className="rounded-lg bg-[#0b1736] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162859]"
                >
                  + Submit Concern
                </button>
              </div>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, sender, LGU, category, or message..."
                className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-none"
              />
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-none"
              >
                <option value="All">All Priorities</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {inboxError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
                {inboxError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-3">
                {loadingInbox && issues.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
                    Nag-load sa mga submitted concerns...
                  </div>
                ) : filteredIssues.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
                    Walay nakit-an nga concerns sa inbox.
                  </div>
                ) : (
                  filteredIssues.map((item) => {
                    const active = selectedIssue?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedIssue(item)}
                        className={`w-full text-left rounded-xl border p-4 transition ${
                          active
                            ? 'border-[#0b1736] bg-blue-50/40 ring-1 ring-[#0b1736]'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#0b1736]">
                            {item.id}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {item.priority}
                          </span>
                        </div>
                        <div className="mt-1 text-sm font-bold text-slate-900">
                          {item.category} &mdash; {item.lgu_or_office}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                          {item.message}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            {item.name} ({item.email})
                          </span>
                          <span>{item.submitted_at}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
                  {selectedIssue ? (
                    <>
                      <div className="border-b border-slate-200 pb-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#0b1736]">
                            {selectedIssue.id}
                          </span>
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            {selectedIssue.priority}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-bold text-slate-900">
                          {selectedIssue.category}
                        </h3>
                        <p className="text-xs text-slate-600">
                          {selectedIssue.lgu_or_office}
                        </p>
                      </div>

                      <dl className="mt-3 space-y-2 text-xs">
                        <div>
                          <dt className="font-semibold text-slate-500">Submitted By</dt>
                          <dd className="text-sm text-slate-900">{selectedIssue.name}</dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-slate-500">Sender Email</dt>
                          <dd className="text-sm text-slate-900">{selectedIssue.email}</dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-slate-500">Submitted At</dt>
                          <dd className="text-sm text-slate-900">
                            {selectedIssue.submitted_at}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-4">
                        <div className="mb-1.5 text-xs font-bold text-slate-700">
                          Issue / Concern Details
                        </div>
                        <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800">
                          {selectedIssue.message}
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Pag-select og concern sa wala aron mabasa ang tibuok detalye.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
