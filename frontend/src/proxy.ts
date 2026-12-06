import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { authRedirect } from "@/lib/auth/routes";
import { publicEnv } from "@/lib/env";

// TRD §9.1: refresh the Supabase session cookie on every request, then apply the
// route rules (protected /documents, guest-only /login and /signup).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  // Cache-Control and friends from @supabase/ssr: responses that set auth cookies must not
  // be cached, redirects included.
  let authHeaders: Record<string, string> = {};

  const supabase = createServerClient(
    publicEnv.supabaseUrl,
    publicEnv.supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          authHeaders = headers;
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  // getUser() asks Supabase Auth, so a revoked session is not trusted (TRD §9.1).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  const target = authRedirect(pathname, search, user !== null);
  if (target === null) {
    return response;
  }

  const redirect = NextResponse.redirect(new URL(target, request.url));
  // Keep any refreshed session cookies on the redirect too.
  for (const cookie of response.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  for (const [key, value] of Object.entries(authHeaders)) {
    redirect.headers.set(key, value);
  }
  return redirect;
}

export const config = {
  // Everything except Next.js internals and static files.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
