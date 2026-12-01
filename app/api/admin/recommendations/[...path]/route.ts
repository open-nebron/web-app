import { NextRequest, NextResponse } from 'next/server';

const CORE_URL = (process.env.CORE_URL || process.env.NEXT_PUBLIC_CORE_URL || 'http://localhost:4002').replace(/\/+$/, '');
const RECOMMENDATION_URL = (
  process.env.RECOMMENDATION_URL ||
  process.env.NEXT_PUBLIC_RECOMMENDATION_URL ||
  'http://localhost:4006'
).replace(/\/+$/, '');
const INTERNAL_TOKEN = process.env.INTERNAL_TOKEN || 'dev-internal-token-change-me';

async function verifyAdminCaller(authHeader: string | null): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  try {
    const res = await fetch(`${CORE_URL}/admin/stats`, {
      headers: { Authorization: authHeader },
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function proxyAdminRequest(
  request: NextRequest,
  context: { params: { path: string[] } }
): Promise<NextResponse> {
  const authHeader = request.headers.get('authorization');
  const isAdmin = await verifyAdminCaller(authHeader);
  if (!isAdmin) {
    return NextResponse.json(
      { error: { code: 'forbidden', message: 'Admin privileges required' } },
      { status: 403 }
    );
  }

  const subPath = context.params.path.join('/');
  const search = request.nextUrl.search;
  const targetUrl = `${RECOMMENDATION_URL}/admin/${subPath}${search}`;

  const init: RequestInit = {
    method: request.method,
    headers: {
      'Content-Type': 'application/json',
      'x-internal-token': INTERNAL_TOKEN,
    },
    cache: 'no-store',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const rawBody = await request.text();
    if (rawBody) {
      init.body = rawBody;
    }
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': upstream.headers.get('content-type') || 'application/json' },
    });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'recommendation_service_unavailable',
          message: 'Recommendation service unreachable',
        },
      },
      { status: 503 }
    );
  }
}

export async function GET(request: NextRequest, context: { params: { path: string[] } }) {
  return proxyAdminRequest(request, context);
}

export async function POST(request: NextRequest, context: { params: { path: string[] } }) {
  return proxyAdminRequest(request, context);
}

export async function PATCH(request: NextRequest, context: { params: { path: string[] } }) {
  return proxyAdminRequest(request, context);
}
