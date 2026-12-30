import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const refreshToken = request.cookies.get('refresh_token')?.value;

  const isAuthPage = pathname.startsWith('/login') || pathname.startsWith('/register');
  const isJoinPage = pathname.startsWith('/join') || pathname.startsWith('/spaces/join');
  const isProtectedPage =
    pathname === '/' ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/chat') ||
    pathname.startsWith('/analytics') ||
    pathname.startsWith('/starred') ||
    isJoinPage;

  const isDesktopOAuth = request.nextUrl.searchParams.get('desktop_oauth') === '1';

  // If user has refresh_token cookie and tries to access login or register, send to returnTo or root
  // (allow desktop_oauth=1 through so an already-signed-in browser can authorize Nebron Desktop)
  if (isAuthPage && refreshToken && !isDesktopOAuth) {
    const rt = request.nextUrl.searchParams.get('returnTo');
    const target = rt && rt.startsWith('/') && !rt.startsWith('//') ? rt : '/';
    return NextResponse.redirect(new URL(target, request.url));
  }

  // Allow social/link-preview crawlers to read Open Graph tags without auth redirect
  const userAgent = request.headers.get('user-agent') || '';
  const isCrawler =
    /bot|crawler|spider|discord|whatsapp|telegram|slack|twitter|facebookexternalhit|linkedin|preview|embed|curl/i.test(
      userAgent
    );

  // If user has no refresh_token cookie and tries to access protected page, send to login
  if (isProtectedPage && !refreshToken && !(isCrawler && isJoinPage)) {
    const loginUrl = new URL('/login', request.url);
    if (isJoinPage) {
      loginUrl.searchParams.set('returnTo', `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api routes (/api/*)
     * - static files (/_next/static/*, /_next/image/*, favicon.ico)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
