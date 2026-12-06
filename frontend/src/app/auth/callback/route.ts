import { NextResponse, type NextRequest } from "next/server";

import {
  LINK_ERROR_PARAM,
  LINK_ERROR_VALUE,
  LOGIN_PATH,
  safeNextPath,
} from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

// TRD §9.1: handles OAuth, email confirmation and password recovery links. Recovery links
// are sent with next=/reset-password, so they land there with a fresh session.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
    console.warn("auth callback: code exchange failed", {
      code: error.code,
      status: error.status,
    });
  }

  const login = new URL(LOGIN_PATH, origin);
  login.searchParams.set(LINK_ERROR_PARAM, LINK_ERROR_VALUE);
  return NextResponse.redirect(login);
}
