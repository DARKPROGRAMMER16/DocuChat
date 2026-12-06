// Supabase Auth error codes → the texts in FRD §7 ("Auth (Supabase) messages").
import {
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
} from "@supabase/supabase-js";

import { API_MESSAGES } from "@/lib/messages";

export const AUTH_MESSAGES = {
  invalidCredentials: "Invalid email or password.",
  emailNotConfirmed: "Please confirm your email first. Check your inbox.",
  userExists: "An account with this email already exists. Try logging in.",
  weakPassword: "Password must be at least 8 characters.",
  rateLimited: "You're going a bit fast. Try again in a few seconds.",
  linkExpired: "This link is invalid or has expired. Please request a new one.",
  // FRD §7 UNAUTHENTICATED / §4.6.
  sessionExpired: "Your session expired. Please log in again.",
  generic: API_MESSAGES.internal,
  network: API_MESSAGES.network,
  // Success texts (FRD §3.4, §7 success toasts).
  resetLinkSent:
    "If an account exists for this email, we sent a link to reset your password.",
  passwordUpdated: "Password updated",
} as const;

const MESSAGE_BY_CODE: Record<string, string> = {
  invalid_credentials: AUTH_MESSAGES.invalidCredentials,
  email_not_confirmed: AUTH_MESSAGES.emailNotConfirmed,
  user_already_exists: AUTH_MESSAGES.userExists,
  email_exists: AUTH_MESSAGES.userExists,
  weak_password: AUTH_MESSAGES.weakPassword,
  over_request_rate_limit: AUTH_MESSAGES.rateLimited,
  over_email_send_rate_limit: AUTH_MESSAGES.rateLimited,
  otp_expired: AUTH_MESSAGES.linkExpired,
  flow_state_expired: AUTH_MESSAGES.linkExpired,
  flow_state_not_found: AUTH_MESSAGES.linkExpired,
};

/** The user-facing text for an error from supabase.auth.* (anything with an optional code). */
export function authErrorMessage(error: unknown): string {
  // No session where one is needed, e.g. /reset-password opened without a recovery link.
  if (isAuthSessionMissingError(error)) {
    return AUTH_MESSAGES.linkExpired;
  }
  // The request never reached Supabase (offline, wrong host) or it answered 502–504.
  if (isAuthRetryableFetchError(error)) {
    return AUTH_MESSAGES.network;
  }
  if (typeof error === "object" && error !== null && "code" in error) {
    const { code } = error;
    if (typeof code === "string" && code in MESSAGE_BY_CODE) {
      return MESSAGE_BY_CODE[code];
    }
  }
  return AUTH_MESSAGES.generic;
}
