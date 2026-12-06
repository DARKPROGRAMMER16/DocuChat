import { describe, expect, it } from "vitest";

import { safeNextPath } from "@/lib/auth/routes";
import { sessionExpiredUrl } from "@/lib/auth/session";

describe("sessionExpiredUrl", () => {
  it("sends the user to log in and back to the same page", () => {
    const url = new URL(
      sessionExpiredUrl("/documents/d1?x=1"),
      "http://localhost:3000",
    );

    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("session")).toBe("expired");
    expect(safeNextPath(url.searchParams.get("next"))).toBe(
      "/documents/d1?x=1",
    );
  });
});
