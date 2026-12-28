import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const DEFAULT_TOKEN =
  (process.env.PDMU_TRACKER_SCRIPT_TOKEN || 'PDMU_CARAGA_TRACKER_2026').trim();

type ProvinceCode = 'ADN' | 'ADS' | 'SDN' | 'SDS' | 'PDI';

function toProvinceCode(raw?: string | null): ProvinceCode | null {
  const val = (raw || '').trim().toLowerCase();
  if (!val) return null;
  if (val === 'adn' || val.includes('agusan del norte')) return 'ADN';
  if (val === 'ads' || val.includes('agusan del sur')) return 'ADS';
  if (val === 'sdn' || val.includes('surigao del norte')) return 'SDN';
  if (val === 'sds' || val.includes('surigao del sur')) return 'SDS';
  if (val === 'pdi' || val.includes('dinagat')) return 'PDI';
  return null;
}

function getScriptUrlForProvince(code: ProvinceCode): string {
  const map: Record<ProvinceCode, string | undefined> = {
    ADN: process.env.PDMU_TRACKER_URL_ADN,
    ADS: process.env.PDMU_TRACKER_URL_ADS,
    SDN: process.env.PDMU_TRACKER_URL_SDN || process.env.PDMU_TRACKER_SCRIPT_URL,
    SDS: process.env.PDMU_TRACKER_URL_SDS,
    PDI: process.env.PDMU_TRACKER_URL_PDI,
  };
  return (map[code] || '').trim();
}

function resolveTargetProvince(
  userProvince: string | undefined,
  requestedProvince?: string | null
): ProvinceCode {
  const isAll = !userProvince || userProvince.toUpperCase() === 'ALL';
  if (isAll) {
    return toProvinceCode(requestedProvince) || 'ADN';
  }
  return toProvinceCode(userProvince) || 'ADN';
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET(req: NextRequest) {
  const auth = requireRole(req, ['admin', 'focal']);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  const requestedProvince = req.nextUrl.searchParams.get('province');
  const targetProvince = resolveTargetProvince(auth.user.province, requestedProvince);
  const scriptUrl = getScriptUrlForProvince(targetProvince);

  if (!scriptUrl) {
    return NextResponse.json(
      {
        ok: false,
        province: targetProvince,
        error: `No Google Sheet tracker configured yet for ${targetProvince} (missing PDMU_TRACKER_URL_${targetProvince}).`,
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const requestedSheet = req.nextUrl.searchParams.get('sheet')?.trim() || '';
    const requestedMode = req.nextUrl.searchParams.get('mode')?.trim() || 'workspace';

    const url = new URL(scriptUrl);
    if (DEFAULT_TOKEN) {
      url.searchParams.set('token', DEFAULT_TOKEN);
    }
    if (requestedMode) {
      url.searchParams.set('mode', requestedMode);
    }
    if (requestedSheet) {
      url.searchParams.set('sheet', requestedSheet);
    }
    url.searchParams.set('_t', String(Date.now()));

    const res = await fetch(url.toString(), {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: 'Apps Script returned non-JSON response. Check Web App access (Anyone).',
          preview: rawText.slice(0, 200),
        },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ...parsed, province: targetProvince },
      { status: res.ok ? 200 : res.status, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to fetch tracker data',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = requireRole(req, ['admin', 'focal']);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = await req.json();
    const action = String(body?.action || '').trim().toLowerCase();
    const allowedActions = [
      'add_project',
      'update_project',
      'delete_project',
      'log_site_visit',
      'update_aor',
      'add_program',
      'add',
      'update',
      'delete',
      'addsheet',
      'addcolumn',
      'renamecolumn',
      'deletecolumn',
    ];

    if (!allowedActions.includes(action)) {
      return NextResponse.json(
        { ok: false, error: `Unsupported tracker action: ${action || '(empty)'}` },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const targetProvince = resolveTargetProvince(
      auth.user.province,
      typeof body?.province === 'string' ? body.province : null
    );
    const scriptUrl = getScriptUrlForProvince(targetProvince);

    if (!scriptUrl) {
      return NextResponse.json(
        {
          ok: false,
          province: targetProvince,
          error: `No Google Sheet tracker configured yet for ${targetProvince} (missing PDMU_TRACKER_URL_${targetProvince}).`,
        },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const payload = {
      ...body,
      token: DEFAULT_TOKEN,
    };

    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      redirect: 'follow',
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: 'Apps Script returned non-JSON response on POST.',
          preview: rawText.slice(0, 200),
        },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ...parsed, province: targetProvince },
      { status: res.ok ? 200 : res.status, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save tracker entry',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
