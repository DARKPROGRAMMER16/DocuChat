import { createBrowserClient } from "@supabase/ssr";

import { publicEnv } from "@/lib/env";

// TRD §9.1: the browser talks to Supabase only for auth (D1). createBrowserClient reuses one
// instance per page, so calling this from several components is cheap.
export function createClient() {
  return createBrowserClient(
    publicEnv.supabaseUrl,
    publicEnv.supabasePublishableKey,
  );
}
