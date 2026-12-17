'use client';

import React, { useState } from 'react';
import PdmuTrackerDashboard from './PdmuTrackerDashboard';

type Role = 'ADMIN' | 'USER';

const PROVINCES = [
  'Agusan del Norte',
  'Agusan del Sur',
  'Surigao del Norte',
  'Surigao del Sur',
  'Dinagat Islands',
];

interface SessionUser {
  role: Role;
  username: string;
  assignedProvince?: string;
}

export default function PdmuPortalAuth() {
  const [role, setRole] = useState<Role>('ADMIN');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [province, setProvince] = useState(PROVINCES[0]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<SessionUser | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Please enter your username and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/pdmu-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          role,
          assignedProvince: role === 'USER' ? province : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.user) {
        throw new Error(data.error || 'Authentication failed.');
      }
      setSession(data.user);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login error.');
    } finally {
      setLoading(false);
    }
  }

  if (session) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="text-xs text-slate-600">
            Signed in as <strong className="text-slate-900">{session.username}</strong> (
            <span className="font-semibold text-blue-700">
              {session.role === 'ADMIN'
                ? 'Admin'
                : `PDMU Focal • ${session.assignedProvince}`}
            </span>
            )
          </div>
          <button
            type="button"
            onClick={() => {
              setSession(null);
              setPassword('');
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Sign Out
          </button>
        </div>

        <PdmuTrackerDashboard
          assignedProvince={session.assignedProvince}
          focalUsername={session.username}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="text-center">
        <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          DILG CARAGA • PDMU WEBPORTAL
        </span>
        <h2 className="mt-2 text-xl font-bold text-slate-900">Portal Login</h2>
        <p className="mt-1 text-xs text-slate-500">
          Selected mode:{' '}
          <strong className="text-slate-800">
            {role === 'ADMIN' ? 'Admin Login' : 'User Login (PDMU Focal)'}
          </strong>
        </p>
      </div>

      <form onSubmit={handleLogin} className="mt-5 space-y-3" autoComplete="off">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Username</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={role === 'ADMIN' ? 'Enter admin username' : 'Enter PDMU focal username'}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-12 text-sm focus:border-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {role === 'USER' && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Assigned Province
            </label>
            <select
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            >
              {PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? 'Verifying...' : role === 'ADMIN' ? 'Admin Login' : 'User Login'}
        </button>
      </form>

      {/* USER LOGIN directly below ADMIN */}
      <div className="mt-4 space-y-2 border-t pt-4">
        <button
          type="button"
          onClick={() => {
            setRole('ADMIN');
            setError('');
          }}
          className={`w-full rounded-lg border px-4 py-2 text-xs font-semibold transition ${
            role === 'ADMIN'
              ? 'border-slate-900 bg-slate-100 text-slate-900'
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
          className={`w-full rounded-lg border px-4 py-2 text-xs font-semibold transition ${
            role === 'USER'
              ? 'border-blue-700 bg-blue-50 text-blue-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          USER LOGIN
        </button>
      </div>
    </div>
  );
}
