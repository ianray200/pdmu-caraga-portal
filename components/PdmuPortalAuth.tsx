'use client';

import React, { useEffect, useState } from 'react';
import PdmuTrackerDashboard from './PdmuTrackerDashboard';
import AdminOfficeDocTracker from './AdminOfficeDocTracker';

type LoginMode = 'ADMIN' | 'USER';
type WorkspaceTab = 'lgsf' | 'office_docs';

const PROVINCES = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Surigao del Norte',
  'Surigao del Sur',
  'Province of Dinagat Islands',
];

interface SessionUser {
  role: 'admin' | 'focal' | 'docs';
  username: string;
  province?: string;
  assignedProvince?: string;
  label?: string;
}

function normalizeUser(raw: Record<string, unknown>): SessionUser {
  const rawRole = String(raw.role || '').toLowerCase();
  const role: 'admin' | 'focal' | 'docs' =
    rawRole === 'admin' ? 'admin' : rawRole === 'docs' ? 'docs' : 'focal';
  const assignedProvince =
    typeof raw.assignedProvince === 'string'
      ? raw.assignedProvince
      : typeof raw.province === 'string'
      ? raw.province
      : undefined;

  return {
    role,
    username: String(raw.username || ''),
    province: assignedProvince,
    assignedProvince,
    label: typeof raw.label === 'string' ? raw.label : undefined,
  };
}

export default function PdmuPortalAuth() {
  const [role, setRole] = useState<LoginMode>('ADMIN');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [province, setProvince] = useState(PROVINCES[0]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [session, setSession] = useState<SessionUser | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceTab>('lgsf');

  // Rehydrate session from HttpOnly cookie on page load / refresh
  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const res = await fetch('/api/auth/me', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
        });
        const data = await res.json();
        if (active && res.ok && data?.authenticated && data?.user) {
          const normalized = normalizeUser(data.user);
          setSession(normalized);
          if (normalized.role === 'docs') {
            setActiveWorkspace('office_docs');
          }
        }
      } catch {
        // Stay on login form if session check fails
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    checkSession();
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Please enter your username and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.user) {
        throw new Error(data.error || 'Authentication failed.');
      }

      const normalized = normalizeUser(data.user);

      if (role === 'ADMIN' && normalized.role !== 'admin') {
        throw new Error(
          'This account is a Focal / Office Documents account. Please switch to USER LOGIN.'
        );
      }
      if (role === 'USER' && normalized.role === 'admin') {
        throw new Error('This account is an Admin account. Please switch to ADMIN mode.');
      }

      setSession(normalized);
      setActiveWorkspace(normalized.role === 'docs' ? 'office_docs' : 'lgsf');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login error.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Proceed with local sign-out
    } finally {
      setSession(null);
      setPassword('');
      setActiveWorkspace('lgsf');
    }
  }

  if (checkingSession) {
    return (
      <div className="flex-1 w-full bg-[#f5f7fb] flex items-center justify-center px-4 py-12">
        <div className="rounded-2xl border border-[#eaecf0] bg-white px-6 py-5 shadow-sm text-center">
          <div className="text-xs font-bold uppercase tracking-wider text-[#111827]">
            Verifying PDMU Session...
          </div>
          <p className="mt-1 text-[11px] text-[#667085]">Please wait a moment.</p>
        </div>
      </div>
    );
  }

  if (session) {
    const isAdmin = session.role === 'admin';
    const isDocsUser = session.role === 'docs';
    const canSwitchProvince =
      isAdmin || (session.assignedProvince || session.province || '').toUpperCase() === 'ALL';
    const scopeLabel = isAdmin
      ? 'Caraga Region (All Provinces)'
      : isDocsUser
      ? 'Regional Office • Communications & Records'
      : session.assignedProvince || session.province || 'Assigned Area';

    const showOfficeDocs = isDocsUser || (isAdmin && activeWorkspace === 'office_docs');

    return (
      <div className="min-h-screen w-full bg-[#f5f7fb] flex flex-col">
        {/* Single Slim Top Utility Bar (No duplicate outer sidebar) */}
        <header className="bg-white border-b border-[#eaecf0] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-block rounded-full bg-[#eff2fe] border border-[#566cf5]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#566cf5]">
              DILG Caraga • PDMU
            </span>
            <div className="text-xs text-[#667085] truncate">
              Signed in as <strong className="text-[#111827]">{session.username}</strong> •{' '}
              <span className="font-semibold text-[#344054]">{scopeLabel}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Admin Workspace Switcher (Replaces old duplicate sidebar) */}
            {isAdmin && (
              <div className="inline-flex rounded-lg border border-[#eaecf0] bg-[#f5f7fb] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveWorkspace('lgsf')}
                  className={`rounded-md px-3 py-1 transition cursor-pointer ${
                    activeWorkspace === 'lgsf'
                      ? 'bg-white text-[#566cf5] shadow-sm'
                      : 'text-[#667085] hover:text-[#111827]'
                  }`}
                >
                  Provincial LGSF Tracker
                </button>
                <button
                  type="button"
                  onClick={() => setActiveWorkspace('office_docs')}
                  className={`rounded-md px-3 py-1 transition cursor-pointer ${
                    activeWorkspace === 'office_docs'
                      ? 'bg-white text-[#566cf5] shadow-sm'
                      : 'text-[#667085] hover:text-[#111827]'
                  }`}
                >
                  Office Document Tracker
                </button>
              </div>
            )}

            <span className="rounded-full bg-[#111827] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
              {isAdmin ? 'ADMIN VIEW' : isDocsUser ? 'OFFICE DOCS' : 'FOCAL VIEW'}
            </span>

            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg border border-[#d0d5dd] bg-white px-3 py-1 text-xs font-semibold text-[#344054] hover:bg-[#f9fafb] cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Full-Width Single-Sidebar Workspace */}
        <div className="flex-1 p-3 sm:p-5">
          {showOfficeDocs ? (
            <AdminOfficeDocTracker adminUsername={session.username} />
          ) : (
            <PdmuTrackerDashboard
              assignedProvince={session.assignedProvince}
              focalUsername={session.username}
              canSwitchProvince={canSwitchProvince}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 w-full bg-[#f5f7fb] flex flex-col">
      <div className="w-full bg-[#061534] text-white border-b-4 border-amber-500 px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="text-xs sm:text-sm font-black tracking-wide">
          DILG CARAGA • PDMU WEBPORTAL ACCESS
        </div>
        <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
          {role === 'ADMIN' ? 'ADMIN MODE' : 'USER MODE'}
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 border-t-4 border-t-[#061534] bg-white p-6 shadow-md">
          <div className="text-center">
            <span className="inline-block rounded-full bg-[#061534] px-3 py-1 text-[11px] font-extrabold tracking-wide text-amber-300">
              DILG CARAGA • PDMU WEBPORTAL
            </span>
            <h2 className="mt-2.5 text-xl font-black text-[#061534]">Portal Login</h2>
            <p className="mt-1 text-xs text-slate-500">
              Selected mode:{' '}
              <strong className="text-[#061534]">
                {role === 'ADMIN'
                  ? 'Admin Login'
                  : 'User Login (Provincial Focal / Office Docs)'}
              </strong>
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-5 space-y-3.5" autoComplete="off">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={
                  role === 'ADMIN'
                    ? 'Enter admin username'
                    : 'Enter focal or pdmu.docs username'
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2 pr-12 text-sm text-slate-900 focus:border-[#061534] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-[#061534] cursor-pointer"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {role === 'USER' && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Assigned Area (for Provincial Focals)
                </label>
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#061534] focus:outline-none"
                >
                  {PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                  <option value="OFFICE">Regional Office — Office Documents</option>
                </select>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#061534] hover:bg-[#0d2558] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Verifying...' : role === 'ADMIN' ? 'Admin Login' : 'User Login'}
            </button>
          </form>

          <div className="mt-4 space-y-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => {
                setRole('ADMIN');
                setError('');
              }}
              className={`w-full rounded-xl border px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition cursor-pointer ${
                role === 'ADMIN'
                  ? 'border-[#061534] bg-[#061534] text-amber-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              ADMIN
            </button>

            <button
              type="button"
              onClick={() => {
                setRole('USER');
                setError('');
              }}
              className={`w-full rounded-xl border px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition cursor-pointer ${
                role === 'USER'
                  ? 'border-amber-500 bg-amber-50 text-[#061534]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              USER LOGIN
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
