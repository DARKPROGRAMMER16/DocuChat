// Where /auth/callback sends the user (TRD §9.1). Takes the Supabase auth client as a parameter
// so it can be tested without Next.js.
import type { EmailOtpType, SupabaseClient } from "@supabase/supabase-js";

import {
  LINK_ERROR_PARAM,
  LINK_ERROR_VALUE,
  LOGIN_PATH,
  RESET_PASSWORD_PATH,
  safeNextPath,
} from "@/lib/auth/routes";

type CallbackAuth = Pick<
  SupabaseClient["auth"],
  "exchangeCodeForSession" | "verifyOtp"
>;

const RECOVERY_TYPE: EmailOtpType = "recovery";
// Only the links our templates send (supabase/templates). Accepting magic-link or invite hashes
// would let someone sign a victim into the sender's account by sharing a link (TRD §12).
const EMAIL_LINK_TYPES: ReadonlySet<EmailOtpType> = new Set<EmailOtpType>([
  "signup",
  RECOVERY_TYPE,
]);

function isEmailLinkType(type: string | null): type is EmailOtpType {
  return type !== null && EMAIL_LINK_TYPES.has(type);
}
const LINK_EXPIRED_PATH = `${LOGIN_PATH}?${LINK_ERROR_PARAM}=${LINK_ERROR_VALUE}`;

/**
 * - `code`: OAuth, or an email link opened in the browser that asked for it (PKCE).
 * - `token_hash` + `type`: an email link from our templates; works on any device.
 * - `error` without either: the user cancelled at the provider (e.g. Google consent).
 */
export async function callbackRedirect(
  params: URLSearchParams,
  auth: CallbackAuth,
): Promise<string> {
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  const next = safeNextPath(params.get("next"));

  if (code) {
    const { error } = await auth.exchangeCodeForSession(code);
    return error ? failed(error) : next;
  }
  if (tokenHash && isEmailLinkType(type)) {
    const { error } = await auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return failed(error);
    return type === RECOVERY_TYPE ? RESET_PASSWORD_PATH : next;
  }
  // Cancelled sign-in is not an expired link: back to login without a message.
  return params.has("error") ? LOGIN_PATH : LINK_EXPIRED_PATH;
}

function failed(error: { code?: string; status?: number }): string {
  console.warn("auth callback: link could not be used", {
    code: error.code,
    status: error.status,
  });
  return LINK_EXPIRED_PATH;
}
