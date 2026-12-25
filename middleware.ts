import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const refreshToken = request.cookies.get('refresh_token')?.value;

  const isAuthPage = pathname.startsWith('/login') || pathname.startsWith('/register');
  const isProtectedPage =
    pathname === '/' ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/chat') ||
    pathname.startsWith('/analytics') ||
    pathname.startsWith('/starred') ||
    pathname.startsWith('/join');

  const isDesktopOAuth = request.nextUrl.searchParams.get('desktop_oauth') === '1';

  // If user has refresh_token cookie and tries to access login or register, send to root
  // (allow desktop_oauth=1 through so an already-signed-in browser can authorize Nebron Desktop)
  if (isAuthPage && refreshToken && !isDesktopOAuth) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // Allow social/link-preview crawlers to read Open Graph tags without auth redirect
  const userAgent = request.headers.get('user-agent') || '';
  const isCrawler =
    /bot|crawler|spider|discord|whatsapp|telegram|slack|twitter|facebookexternalhit|linkedin|preview|embed|curl/i.test(
      userAgent
    );

  // If user has no refresh_token cookie and tries to access protected page, send to login
  if (isProtectedPage && !refreshToken && !(isCrawler && pathname.startsWith('/join'))) {
    const loginUrl = new URL('/login', request.url);
    if (pathname.startsWith('/join')) {
      loginUrl.searchParams.set('returnTo', pathname);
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
