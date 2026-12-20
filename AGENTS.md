# AGENTS.md — PDMU Caraga Web Portal Engineering & Security Skills

## 1. Project Identity & Design System
- **App:** DILG Caraga Region XIII — Project Development and Management Unit (PDMU) Web Portal
- **Stack:** Next.js App Router (TypeScript, Tailwind CSS), Vercel, Supabase, Cloudflare R2, Google Apps Script
- **Theme:** Minimalist government-modern — Deep Navy (`#061534`), Amber/Gold accents, clean slate surfaces (`#f0f2f5` / `bg-slate-50`), `max-w-[1600px]` container, `Navbar` + `PortalPageShell`.
- **Style Rule:** Avoid "AI slop" (excessive neon gradients, cluttered badges, generic marketing filler). Keep copy direct, official, and operational.

## 2. "Do Not Break" Baseline Map (Locked Working Modules)
Before editing any file, verify that changes will NOT regress these live features:
- `/` (`app/page.tsx`): Minimalist hero banner, Quick Links, Other Funding Programs, Recent Activities (Supabase `public.activities` + R2 `pdmu-caraga-files`).
- `/admin` (`app/admin/page.tsx`): Multi-photo sequential upload via `/api/upload` (AWS SigV4 -> R2) & activity CRUD via `/api/activities`.
- `/team-access` (`app/team-access/page.tsx` & `lib/pdmuFocal.ts`): Focal login, province AOR filtering, per-LGU gap counts (must match Executive Summary count), 1-Click MLGOO/Mayor Executive Summary.
- `components/PdmuTrackerDashboard.tsx` & `/api/pdmu-tracker`: Two-way Google Sheets sync (`add`, `update`, `delete`), auto-copy headers, Program Tabs + Select Program dropdown, LGU Reminder Letter generator.
- `/issues-and-concerns`: Public concern submission -> Supabase `public.issues` + Apps Script email notification.
- `/virtual-office`: `iframe` -> `/virtual-office/index.html` (requires `X-Frame-Options: SAMEORIGIN`, never `DENY`).
- `/programs/publication` & `/about-us`: Lampus 1.0/2.0 flipbooks and `org-chart-pdmu.jpg`.

## 3. Multi-Role Review Workflow (Every Change)
1. **Context Guardian:** Use targeted diffs only. Never overwrite an entire working page to fix one section.
2. **Feature Implementer:** Follow existing TypeScript types, Tailwind tokens, and `PortalPageShell` conventions.
3. **Security Auditor:** Ensure zero hardcoded secrets in client code, enforce server-side session checks on all write/private `/api/*` routes, and sanitize all env vars/inputs.
4. **QA Tester:** Verify `npm run build` passes cleanly, test happy paths + unauthorized API calls (`401`/`403`), and check desktop + mobile layouts.

## 4. Coding & Security Standards
- **No Hardcoded Secrets:** Never put passwords, tokens, or private keys in `'use client'` files or `NEXT_PUBLIC_*` env vars.
- **Env Sanitization:** Always trim quotes, whitespace, and trailing slashes from URLs/secrets read from `process.env`.
- **API Response Contract:** Return `{ ok: boolean, ... }` with accurate HTTP status codes (`200`, `400`, `401`, `403`, `429`, `500`).
- **Auth Session:** Use HMAC-SHA256 signed `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookies via `lib/auth.ts`.
- **Protected Endpoints:**
  - Admin only: `POST /api/upload`, `POST /api/activities`, `PATCH|DELETE /api/activities/[id]`, `GET /api/issues`
  - Focal or Admin: `GET|POST /api/pdmu-tracker`
