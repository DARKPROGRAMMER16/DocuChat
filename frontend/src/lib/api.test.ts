import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  api,
  ApiError,
  apiFetch,
  API_MESSAGES,
  shouldRetryQuery,
  toApiError,
} from "@/lib/api";
import { expireSession } from "@/lib/auth/session";
import {
  getServerStatus,
  resetServerStatusForTests,
  WAKING_AFTER_MS,
} from "@/lib/serverWake";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));
vi.mock("@/lib/auth/session", () => ({ expireSession: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();

function json(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function sentToken(call: number): string | null {
  const init = fetchMock.mock.calls[call]?.[1];
  return new Headers(init?.headers).get("Authorization");
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  auth.getSession.mockResolvedValue({
    data: { session: { access_token: "old" } },
  });
  auth.refreshSession.mockResolvedValue({
    data: { session: { access_token: "new" } },
    error: null,
  });
  vi.mocked(expireSession).mockReset();
});

describe("apiFetch", () => {
  it("sends the access token to the API base URL", async () => {
    fetchMock.mockResolvedValue(json(200, { items: [] }));

    await api.listDocuments();

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://localhost:8000/api/v1/documents",
    );
    expect(sentToken(0)).toBe("Bearer old");
  });

  it("refreshes the session once on 401 and retries with the new token", async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(200, { ok: 1 }));

    const response = await apiFetch("/me");

    expect(response.status).toBe(200);
    expect(auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(sentToken(1)).toBe("Bearer new");
    expect(expireSession).not.toHaveBeenCalled();
  });

  it("expires the session when the retry is also 401", async () => {
    fetchMock.mockResolvedValue(json(401, {}));

    await expect(apiFetch("/me")).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      status: 401,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(expireSession).toHaveBeenCalledTimes(1);
  });

  it("expires the session without retrying when the refresh fails", async () => {
    fetchMock.mockResolvedValue(json(401, {}));
    auth.refreshSession.mockResolvedValue({
      data: { session: null },
      error: new Error("x"),
    });

    await expect(apiFetch("/me")).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(expireSession).toHaveBeenCalledTimes(1);
  });

  it("turns an error body into an ApiError with the server's code and message", async () => {
    fetchMock.mockResolvedValue(
      json(404, {
        error: {
          code: "NOT_FOUND",
          message: "This PDF doesn't exist or was deleted.",
        },
      }),
    );

    await expect(api.getDocument("d1")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
      message: "This PDF doesn't exist or was deleted.",
    });
  });

  it("reports a network failure with the FRD text", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(api.listDocuments()).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      message: API_MESSAGES.network,
    });
  });

  it("sends a rename as JSON PATCH", async () => {
    fetchMock.mockResolvedValue(json(200, { id: "d1", title: "New" }));

    await api.renameDocument("d1", "New");

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("PATCH");
    expect(init?.body).toBe(JSON.stringify({ title: "New" }));
    expect(new Headers(init?.headers).get("Content-Type")).toBe(
      "application/json",
    );
  });
});

describe("toApiError", () => {
  it("falls back to a generic error for a non-JSON body", async () => {
    const error = await toApiError(
      new Response("<html>Bad gateway</html>", { status: 502 }),
    );
    expect(error).toMatchObject({
      code: "INTERNAL_ERROR",
      status: 502,
      message: API_MESSAGES.internal,
    });
  });

  it("reads Retry-After on 429", async () => {
    const error = await toApiError(
      json(
        429,
        { error: { code: "RATE_LIMITED", message: "Slow down." } },
        { "Retry-After": "30" },
      ),
    );
    expect(error.retryAfter).toBe(30);
  });
});

describe("shouldRetryQuery", () => {
  it.each([
    ["a 404", new ApiError("NOT_FOUND", 404, "x"), 0, false],
    ["an expired session", new ApiError("UNAUTHENTICATED", 401, "x"), 0, false],
    ["a 429", new ApiError("RATE_LIMITED", 429, "x"), 0, false],
    ["a network error", new ApiError("NETWORK_ERROR", 0, "x"), 0, true],
    [
      "a 503 (server waking up)",
      new ApiError("INTERNAL_ERROR", 503, "x"),
      1,
      true,
    ],
    ["a third failure", new ApiError("INTERNAL_ERROR", 503, "x"), 2, false],
  ])("%s → %s", (_, error, failures, expected) => {
    expect(shouldRetryQuery(failures, error)).toBe(expected);
  });
});

describe("apiFetch and the waking banner", () => {
  it("marks the server as waking while a request is pending for over 4 s", async () => {
    vi.useFakeTimers();
    resetServerStatusForTests();
    auth.getSession.mockResolvedValue({ data: { session: null } });
    fetchMock.mockReturnValue(new Promise(() => {}));

    void apiFetch("/documents");
    await vi.advanceTimersByTimeAsync(WAKING_AFTER_MS);

    expect(getServerStatus()).toBe("waking");
    resetServerStatusForTests();
    vi.useRealTimers();
  });
});
