import { describe, expect, it } from "vitest";

import { authCallbackUrl, authRedirect, safeNextPath } from "@/lib/auth/routes";

describe("safeNextPath", () => {
  it.each([
    ["/documents/abc", "/documents/abc"],
    ["/documents?q=1", "/documents?q=1"],
    ["/documents#top", "/documents#top"],
  ])("keeps the same-site path %s", (next, expected) => {
    expect(safeNextPath(next)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    "documents",
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    // The URL parser strips tab/CR/LF, so these become //evil.com (review of PR #12).
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r/evil.com",
    "/\t\\evil.com",
    "\t//evil.com",
    // Dot segments that collapse into "//evil.com" once resolved (re-review of the fix).
    "/..//evil.com",
    "/.//evil.com",
    "/./\\evil.com",
    "/x/..//evil.com",
    "/%2e%2e//evil.com",
  ])("falls back to /documents for %j", (next) => {
    expect(safeNextPath(next)).toBe("/documents");
  });
});

describe("safeNextPath never leaves the site", () => {
  // Every combination of up to three tricky pieces, followed by a host-looking segment.
  const pieces = [
    "/",
    "//",
    "\\",
    "/./",
    "/../",
    "/.",
    "/..",
    "\t",
    "\n",
    "%2e",
    "%2e%2e/",
    "x/",
  ];
  const inputs = pieces.flatMap((a) =>
    pieces.flatMap((b) => pieces.map((c) => `/${a}${b}${c}evil.com/path`)),
  );

  it.each(inputs)("%j stays on this host", (next) => {
    const target = new URL(safeNextPath(next), "http://localhost:3000");
    expect(target.host).toBe("localhost:3000");
  });
});

describe("authRedirect", () => {
  it("sends a guest on a protected page to login with the page as next", () => {
    expect(authRedirect("/documents/abc", "?x=1", false)).toBe(
      "/login?next=%2Fdocuments%2Fabc%3Fx%3D1",
    );
  });

  it("protects /documents itself", () => {
    expect(authRedirect("/documents", "", false)).toBe(
      "/login?next=%2Fdocuments",
    );
  });

  it("does not protect paths that only start with the same letters", () => {
    expect(authRedirect("/documentsx", "", false)).toBeNull();
  });

  it.each([
    "/",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/auth/callback",
  ])("lets a guest open %s", (path) => {
    expect(authRedirect(path, "", false)).toBeNull();
  });

  it.each(["/login", "/signup"])(
    "sends a logged-in user away from %s",
    (path) => {
      expect(authRedirect(path, "", true)).toBe("/documents");
    },
  );

  it("lets a logged-in user open protected pages", () => {
    expect(authRedirect("/documents/abc", "", true)).toBeNull();
  });
});

describe("authCallbackUrl", () => {
  it("points at the callback route with next encoded", () => {
    expect(authCallbackUrl("http://localhost:3000", "/reset-password")).toBe(
      "http://localhost:3000/auth/callback?next=%2Freset-password",
    );
  });
});
