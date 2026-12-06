import { describe, expect, it } from "vitest";

import { AuthSessionMissingError } from "@supabase/supabase-js";

import { AUTH_MESSAGES, authErrorMessage } from "@/lib/auth/errors";

describe("authErrorMessage", () => {
  it.each([
    ["invalid_credentials", "Invalid email or password."],
    [
      "email_not_confirmed",
      "Please confirm your email first. Check your inbox.",
    ],
    [
      "user_already_exists",
      "An account with this email already exists. Try logging in.",
    ],
    [
      "email_exists",
      "An account with this email already exists. Try logging in.",
    ],
    ["weak_password", "Password must be at least 8 characters."],
  ])("maps %s to the FRD §7 text", (code, message) => {
    expect(authErrorMessage({ code, message: "raw supabase text" })).toBe(
      message,
    );
  });

  it.each([
    { code: "something_new" },
    { message: "no code" },
    new Error("boom"),
    null,
    "text",
  ])("falls back to the generic text for %o", (error) => {
    expect(authErrorMessage(error)).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("treats a missing session (reset page without a recovery link) as an expired link", () => {
    expect(authErrorMessage(new AuthSessionMissingError())).toBe(
      AUTH_MESSAGES.linkExpired,
    );
  });
});
