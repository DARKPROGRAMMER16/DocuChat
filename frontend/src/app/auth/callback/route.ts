import { NextResponse, type NextRequest } from "next/server";

import { callbackRedirect } from "@/lib/auth/callback";
import { createClient } from "@/lib/supabase/server";

// TRD §9.1: OAuth, email confirmation and password recovery links land here.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const supabase = await createClient();
  const target = await callbackRedirect(searchParams, supabase.auth);
  return NextResponse.redirect(new URL(target, origin));
}
