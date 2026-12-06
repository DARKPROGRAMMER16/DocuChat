// FRD §4.6: when the session can't be refreshed, sign out and send the user to log in again,
// coming back to the current page afterwards.
import {
  LOGIN_PATH,
  SESSION_EXPIRED_PARAM,
  SESSION_EXPIRED_VALUE,
} from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/client";

export function sessionExpiredUrl(currentPath: string): string {
  const params = new URLSearchParams({
    next: currentPath,
    [SESSION_EXPIRED_PARAM]: SESSION_EXPIRED_VALUE,
  });
  return `${LOGIN_PATH}?${params.toString()}`;
}

export async function expireSession(): Promise<void> {
  await createClient().auth.signOut({ scope: "local" });
  const { pathname, search } = window.location;
  // A full page load also drops every cached query of this user (FR-05).
  window.location.assign(sessionExpiredUrl(pathname + search));
}
