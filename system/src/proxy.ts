import { NextResponse, type NextRequest } from 'next/server';

// Szybkie przekierowanie do logowania, gdy brak ciasteczka sesji.
// Właściwa weryfikacja sesji odbywa się na stronach (lib/auth.ts).
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/kierowca')) {
    if (pathname.startsWith('/kierowca/logowanie')) return NextResponse.next();
    if (!req.cookies.has('mbp_kierowca')) return NextResponse.redirect(new URL('/kierowca/logowanie', req.url));
    return NextResponse.next();
  }
  if (!req.cookies.has('mbp_biuro')) return NextResponse.redirect(new URL('/logowanie', req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ['/zgloszenia/:path*', '/urlopy/:path*', '/rozpiska/:path*', '/flota/:path*','/statystyki/:path*', '/slowniki/:path*', '/uzytkownicy/:path*', '/konto/:path*', '/kierowca/:path*', '/kierowca', '/serwis/:path*', '/serwis'],
};
