import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

import { publicEnv } from "@/lib/env";

const READONLY_COOKIES_MESSAGE =
  "Cookies can only be modified in a Server Action or Route Handler";

export function isReadonlyCookiesError(error: unknown): boolean {
  return (
    error instanceof Error && error.message.startsWith(READONLY_COOKIES_MESSAGE)
  );
}

// TRD §9.1: server client for Server Components and Route Handlers.
export async function createClient() {
  // Auth is per user, so never prerender it (cacheComponents + partialPrefetching would
  // otherwise prerender cookie reads, and supabase-js reads Date.now() for token expiry).
  await connection();
  const cookieStore = await cookies();

  return createServerClient(
    publicEnv.supabaseUrl,
    publicEnv.supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch (error) {
            // Server Components can't set cookies (Next's ReadonlyRequestCookiesError, not
            // exported). proxy.ts refreshes the session on every request, so that is fine.
            if (!isReadonlyCookiesError(error)) throw error;
          }
        },
      },
    },
  );
}
