import { describe, expect, it } from "vitest";

import { isReadonlyCookiesError } from "@/lib/supabase/server";

// Next.js exports this class from JS but not from its types, and doesn't document it.
// It pins the message text that isReadonlyCookiesError matches: this test fails if a Next
// upgrade rewords the error (or moves this deep import path), before Server Components start
// throwing on token refresh.
type ErrorClass = new () => Error;
const { ReadonlyRequestCookiesError } =
  (await import("next/dist/server/web/spec-extension/adapters/request-cookies.js")) as unknown as {
    ReadonlyRequestCookiesError: ErrorClass;
  };

describe("isReadonlyCookiesError", () => {
  it("recognises the error Next throws when a Server Component sets a cookie", () => {
    expect(isReadonlyCookiesError(new ReadonlyRequestCookiesError())).toBe(
      true,
    );
  });

  it("lets every other error through", () => {
    expect(isReadonlyCookiesError(new Error("database down"))).toBe(false);
    expect(isReadonlyCookiesError("not an error")).toBe(false);
  });
});
