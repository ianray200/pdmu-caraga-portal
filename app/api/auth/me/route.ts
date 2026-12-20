import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const user = getSessionFromRequest(req);
  return NextResponse.json(
    {
      ok: true,
      authenticated: Boolean(user),
      user,
    },
    { status: 200 }
  );
}
