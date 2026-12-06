// Auth routing rules (FRD §3.0, TRD §9.1). Pure: shared by proxy.ts, the callback route and forms.

export const LANDING_PATH = "/";
export const DOCUMENTS_PATH = "/documents";
export const HOME_PATH = DOCUMENTS_PATH;
export const LOGIN_PATH = "/login";
export const SIGNUP_PATH = "/signup";
export const RESET_PASSWORD_PATH = "/reset-password";
export const AUTH_CALLBACK_PATH = "/auth/callback";
// Set on /login when an email link or OAuth code could not be exchanged.
export const LINK_ERROR_PARAM = "link";
export const LINK_ERROR_VALUE = "expired";
// Set on /login when an API call found the session gone (FRD §4.6).
export const SESSION_EXPIRED_PARAM = "session";
export const SESSION_EXPIRED_VALUE = "expired";

const PROTECTED_PREFIXES = ["/documents"];
const GUEST_ONLY_PATHS = [LOGIN_PATH, SIGNUP_PATH];

// Any origin works: it only tells us whether `next` resolves to this site or elsewhere.
const PLACEHOLDER_ORIGIN = "http://docuchat.invalid";

function resolvesHere(path: string): boolean {
  return new URL(path, PLACEHOLDER_ORIGIN).origin === PLACEHOLDER_ORIGIN;
}

/**
 * The `next` redirect target if it is a path on this site, else the home path (TRD §9.1, §12).
 * Checked by resolving it like a browser does, before and after normalising: "//evil.com",
 * "/\\evil.com", "/<tab>/evil.com" and "/..//evil.com" all start with "/" but end up on
 * another host.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || !resolvesHere(next)) {
    return HOME_PATH;
  }
  const url = new URL(next, PLACEHOLDER_ORIGIN);
  const path = url.pathname + url.search + url.hash;
  // Dot segments can collapse into "//host", so the path we return is checked too.
  if (path.startsWith("//") || !resolvesHere(path)) {
    return HOME_PATH;
  }
  return path;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Where the proxy should send this request, or null to let it through. */
export function authRedirect(
  pathname: string,
  search: string,
  isLoggedIn: boolean,
): string | null {
  if (
    !isLoggedIn &&
    PROTECTED_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix))
  ) {
    return `${LOGIN_PATH}?next=${encodeURIComponent(pathname + search)}`;
  }
  if (isLoggedIn && GUEST_ONLY_PATHS.includes(pathname)) {
    return HOME_PATH;
  }
  return null;
}

/** Callback URL for Supabase email links and OAuth, returning the user to `next` afterwards. */
export function authCallbackUrl(siteUrl: string, next: string): string {
  const url = new URL(AUTH_CALLBACK_PATH, siteUrl);
  url.searchParams.set("next", next);
  return url.toString();
}
