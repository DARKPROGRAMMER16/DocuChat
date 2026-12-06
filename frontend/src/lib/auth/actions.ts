// Browser-side Supabase Auth calls (FRD §4.1, §3.3, §3.4). Each returns a user-facing error
// message from FRD §7, or null on success, so forms only render.
import { authErrorMessage, AUTH_MESSAGES } from "@/lib/auth/errors";
import {
  authCallbackUrl,
  HOME_PATH,
  RESET_PASSWORD_PATH,
} from "@/lib/auth/routes";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

type Credentials = { email: string; password: string };

export type SignUpResult =
  | { status: "signed_in" }
  | { status: "check_email" }
  | { status: "error"; message: string };

export async function signInWithPassword({
  email,
  password,
}: Credentials): Promise<string | null> {
  const { error } = await createClient().auth.signInWithPassword({
    email,
    password,
  });
  return error ? authErrorMessage(error) : null;
}

export async function signUp({
  email,
  password,
}: Credentials): Promise<SignUpResult> {
  const { data, error } = await createClient().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: authCallbackUrl(publicEnv.siteUrl, HOME_PATH) },
  });
  if (error) {
    return { status: "error", message: authErrorMessage(error) };
  }
  // With email confirmation on, Supabase hides existing accounts by returning a user with
  // no identities instead of an error.
  if (data.user && data.user.identities?.length === 0) {
    return { status: "error", message: AUTH_MESSAGES.userExists };
  }
  // A session means confirmation is off (local Supabase default); otherwise the email is sent.
  return data.session ? { status: "signed_in" } : { status: "check_email" };
}

/** Errors are only logged: the form shows the same text either way (FRD §3.4). */
export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await createClient().auth.resetPasswordForEmail(email, {
    redirectTo: authCallbackUrl(publicEnv.siteUrl, RESET_PASSWORD_PATH),
  });
  if (error) {
    console.warn("password reset email failed", {
      code: error.code,
      status: error.status,
    });
  }
}

export async function updatePassword(password: string): Promise<string | null> {
  const { error } = await createClient().auth.updateUser({ password });
  return error ? authErrorMessage(error) : null;
}

export async function signOut(): Promise<string | null> {
  // FR-05: end this browser's session only, not the user's other devices.
  const { error } = await createClient().auth.signOut({ scope: "local" });
  return error ? authErrorMessage(error) : null;
}
