import { beforeEach, describe, expect, it, vi } from "vitest";

import { callbackRedirect } from "@/lib/auth/callback";

const ok = { data: {}, error: null };
const failure = { data: {}, error: { code: "otp_expired", status: 403 } };

const auth = {
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
};

function redirectFor(query: string) {
  // The real client has wider types; the function only reads `error`.
  return callbackRedirect(new URLSearchParams(query), auth as never);
}

describe("callbackRedirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("exchanges an OAuth code and goes to next", async () => {
    auth.exchangeCodeForSession.mockResolvedValue(ok);

    expect(await redirectFor("code=abc&next=/documents/1")).toBe(
      "/documents/1",
    );
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("abc");
  });

  it("never follows an unsafe next", async () => {
    auth.exchangeCodeForSession.mockResolvedValue(ok);

    expect(await redirectFor("code=abc&next=/%09/evil.com")).toBe("/documents");
    expect(await redirectFor("code=abc&next=/..//evil.com")).toBe("/documents");
  });

  it("verifies an email confirmation link from any device and goes to next", async () => {
    auth.verifyOtp.mockResolvedValue(ok);

    expect(await redirectFor("token_hash=h1&type=signup&next=/documents")).toBe(
      "/documents",
    );
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: "h1",
      type: "signup",
    });
  });

  it("sends a recovery link to the reset page whatever next says", async () => {
    auth.verifyOtp.mockResolvedValue(ok);

    expect(
      await redirectFor("token_hash=h1&type=recovery&next=/documents"),
    ).toBe("/reset-password");
  });

  it.each([
    ["an expired code", "code=abc", "exchangeCodeForSession"],
    ["an expired token hash", "token_hash=h1&type=signup", "verifyOtp"],
  ] as const)(
    "shows the expired-link message for %s",
    async (_, query, method) => {
      auth[method].mockResolvedValue(failure);

      expect(await redirectFor(query)).toBe("/login?link=expired");
    },
  );

  it.each(["magiclink", "invite", "email_change", "made-up"])(
    "refuses a %s token hash without calling Supabase",
    async (type) => {
      expect(await redirectFor(`token_hash=h1&type=${type}`)).toBe(
        "/login?link=expired",
      );
      expect(auth.verifyOtp).not.toHaveBeenCalled();
    },
  );

  it("shows the expired-link message when the link has no code", async () => {
    expect(await redirectFor("next=/documents")).toBe("/login?link=expired");
  });

  it("goes back to login without a message when Google sign-in is cancelled", async () => {
    expect(
      await redirectFor("error=access_denied&error_description=denied"),
    ).toBe("/login");
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });
});
