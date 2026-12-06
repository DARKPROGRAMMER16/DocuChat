// Auth routing rules (FRD §3.0, TRD §9.1). Pure: shared by proxy.ts, the callback route and forms.

export const HOME_PATH = "/documents";
export const LOGIN_PATH = "/login";
export const RESET_PASSWORD_PATH = "/reset-password";
export const AUTH_CALLBACK_PATH = "/auth/callback";
// Set on /login when an email link or OAuth code could not be exchanged.
export const LINK_ERROR_PARAM = "link";
export const LINK_ERROR_VALUE = "expired";

const PROTECTED_PREFIXES = ["/documents"];
const GUEST_ONLY_PATHS = ["/login", "/signup"];

/**
 * The `next` redirect target if it is a same-site path, else the home path.
 * "//evil.com" and "/\evil.com" start with "/" but browsers treat them as other hosts.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/\\")
  ) {
    return HOME_PATH;
  }
  return next;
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
