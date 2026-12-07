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

export default function IssuesInboxPage() {
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [selectedIssue, setSelectedIssue] = useState<IssueRecord | null>(null);

  async function loadIssues() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/issues', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Failed to load issues inbox.');
      }
      const list: IssueRecord[] = Array.isArray(data.issues) ? data.issues : [];
      setIssues(list);
      if (list.length > 0 && !selectedIssue) {
        setSelectedIssue(list[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch inbox.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadIssues();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredIssues = useMemo(() => {
    const q = search.trim().toLowerCase();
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
  }, [issues, search, priorityFilter]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-800">
              PDMU Caraga Web Portal
            </p>
            <h1 className="text-2xl font-bold text-slate-900">
              Issues &amp; Concerns Inbox
            </h1>
            <p className="text-sm text-slate-600">
              Direkta nga gikan sa database (`public.issues`) — makita sa bisan unsang device.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadIssues}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              {loading ? 'Nag-refresh...' : 'Refresh Inbox'}
            </button>
            <Link
              href="/issues-and-concerns"
              className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              + Bag-ong Concern
            </Link>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pangitaa pinaagi sa ID, pangalan, LGU, o mensahe..."
            className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-800 focus:outline-none"
          />
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-800 focus:outline-none"
          >
            <option value="All">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Normal">Normal</option>
            <option value="Low">Low</option>
          </select>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3">
            {loading && issues.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                Nag-load sa mga issues ug concerns...
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                Walay nakit-an nga issues/concerns nga mohaom sa imong filter.
              </div>
            ) : (
              filteredIssues.map((item) => {
                const isSelected = selectedIssue?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedIssue(item)}
                    className={`w-full text-left rounded-xl border p-4 transition ${
                      isSelected
                        ? 'border-blue-800 bg-blue-50/50 ring-1 ring-blue-800'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-900">
                        {item.id}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {item.priority}
                      </span>
                    </div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {item.category} — {item.lgu_or_office}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                      {item.message}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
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
            <div className="sticky top-6 rounded-xl border border-slate-200 bg-white p-5">
              {selectedIssue ? (
                <>
                  <div className="border-b border-slate-100 pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-blue-900">
                        {selectedIssue.id}
                      </span>
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-900">
                        {selectedIssue.priority}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">
                      {selectedIssue.category}
                    </h2>
                    <p className="text-sm text-slate-600">
                      {selectedIssue.lgu_or_office}
                    </p>
                  </div>

                  <dl className="mt-4 space-y-2 text-sm">
                    <div>
                      <dt className="font-semibold text-slate-500">Submitted By</dt>
                      <dd className="text-slate-900">{selectedIssue.name}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Sender Email</dt>
                      <dd className="text-slate-900">{selectedIssue.email}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-500">Submitted At</dt>
                      <dd className="text-slate-900">{selectedIssue.submitted_at}</dd>
                    </div>
                  </dl>

                  <div className="mt-4">
                    <div className="mb-1.5 text-sm font-semibold text-slate-700">
                      Issue / Concern Details
                    </div>
                    <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800">
                      {selectedIssue.message}
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500">
                  Pag-select og issue sa wala aron makita ang tibuok detalye.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
