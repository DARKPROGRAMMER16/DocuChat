import { beforeEach, describe, expect, it, vi } from "vitest";

import { sendPasswordReset, signOut, signUp } from "@/lib/auth/actions";
import { AUTH_MESSAGES } from "@/lib/auth/errors";

const auth = {
  signUp: vi.fn(),
  signOut: vi.fn(),
  resetPasswordForEmail: vi.fn(),
};
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));

const credentials = { email: "ana@example.com", password: "long-enough" };

describe("signUp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("is signed in when Supabase returns a session (confirmation off)", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { identities: [{}] }, session: {} },
      error: null,
    });

    expect(await signUp(credentials)).toEqual({ status: "signed_in" });
  });

  it("asks to check email when Supabase returns no session (confirmation on)", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { identities: [{}] }, session: null },
      error: null,
    });

    expect(await signUp(credentials)).toEqual({ status: "check_email" });
  });

  it("reports an existing account that Supabase hides behind empty identities", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { identities: [] }, session: null },
      error: null,
    });

    expect(await signUp(credentials)).toEqual({
      status: "error",
      message: AUTH_MESSAGES.userExists,
    });
  });

  it("sends the confirmation link back through the callback route", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    });

    await signUp(credentials);

    expect(auth.signUp).toHaveBeenCalledWith({
      ...credentials,
      options: {
        emailRedirectTo:
          "http://localhost:3000/auth/callback?next=%2Fdocuments",
      },
    });
  });
});

describe("signOut", () => {
  it("ends only this browser's session (FR-05)", async () => {
    auth.signOut.mockResolvedValue({ error: null });

    expect(await signOut()).toBeNull();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});

describe("sendPasswordReset", () => {
  it("does not throw when Supabase refuses, so the form can show the same text", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    auth.resetPasswordForEmail.mockResolvedValue({
      error: { code: "over_email_send_rate_limit", status: 429 },
    });

    await expect(sendPasswordReset("ana@example.com")).resolves.toBeUndefined();
  });
});
