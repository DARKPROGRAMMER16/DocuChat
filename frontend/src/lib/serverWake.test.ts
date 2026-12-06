import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  checkServerOnLoad,
  getServerStatus,
  HEALTH_GIVE_UP_MS,
  HEALTH_RETRY_MS,
  resetServerStatusForTests,
  subscribeServerStatus,
  trackRequest,
  WAKING_AFTER_MS,
} from "@/lib/serverWake";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.useFakeTimers();
  resetServerStatusForTests();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("trackRequest", () => {
  it("stays ok for a request that answers within 4 s", async () => {
    const request = deferred<string>();
    const tracked = trackRequest(request.promise);

    await vi.advanceTimersByTimeAsync(WAKING_AFTER_MS - 1);
    request.resolve("done");
    await tracked;
    await vi.advanceTimersByTimeAsync(10);

    expect(getServerStatus()).toBe("ok");
  });

  it("shows waking while a request is pending for over 4 s, then clears", async () => {
    const request = deferred<string>();
    const tracked = trackRequest(request.promise);

    await vi.advanceTimersByTimeAsync(WAKING_AFTER_MS);
    expect(getServerStatus()).toBe("waking");

    request.resolve("done");
    await tracked;
    expect(getServerStatus()).toBe("ok");
  });

  it("clears waking when the slow request fails too", async () => {
    const request = deferred<string>();
    const tracked = trackRequest(request.promise).catch(() => "failed");

    await vi.advanceTimersByTimeAsync(WAKING_AFTER_MS);
    request.reject(new Error("network"));
    await tracked;

    expect(getServerStatus()).toBe("ok");
  });
});

describe("trackRequest and gateway errors", () => {
  it("doesn't treat a 502 from the proxy as the server being up", async () => {
    const done = checkServerOnLoad(async () => false);
    await vi.advanceTimersByTimeAsync(0);
    expect(getServerStatus()).toBe("waking");

    await trackRequest(Promise.resolve(new Response("", { status: 502 })));

    expect(getServerStatus()).toBe("waking");
    await vi.advanceTimersByTimeAsync(HEALTH_GIVE_UP_MS);
    await done;
  });
});

describe("checkServerOnLoad", () => {
  it("stays ok when /health answers", async () => {
    await checkServerOnLoad(async () => true);

    expect(getServerStatus()).toBe("ok");
  });

  it("shows waking while /health fails, and ok once it answers", async () => {
    const ping = vi
      .fn<(signal: AbortSignal) => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const done = checkServerOnLoad(ping);
    await vi.advanceTimersByTimeAsync(0);
    expect(getServerStatus()).toBe("waking");

    await vi.advanceTimersByTimeAsync(HEALTH_RETRY_MS);
    await done;
    expect(ping).toHaveBeenCalledTimes(2);
    expect(getServerStatus()).toBe("ok");
  });

  it("keeps showing waking between failed retries, without flickering to ok", async () => {
    const seen: string[] = [];
    subscribeServerStatus(() => seen.push(getServerStatus()));
    const ping = vi
      .fn<(signal: AbortSignal) => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const done = checkServerOnLoad(ping);
    await vi.advanceTimersByTimeAsync(2 * HEALTH_RETRY_MS);
    await done;

    expect(seen).toEqual(["waking", "ok"]);
  });

  it("stops checking once any API request is answered, even if /health is blocked", async () => {
    // Browser shields (e.g. Brave) can block /health while the API itself answers.
    const ping = vi.fn(async () => false);
    const seen: string[] = [];
    subscribeServerStatus(() => seen.push(getServerStatus()));

    const done = checkServerOnLoad(ping);
    await vi.advanceTimersByTimeAsync(0);
    await trackRequest(Promise.resolve(new Response("{}", { status: 200 })));
    await vi.advanceTimersByTimeAsync(HEALTH_GIVE_UP_MS);
    await done;

    expect(ping).toHaveBeenCalledTimes(1);
    expect(seen).toEqual(["waking", "ok"]);
  });

  it("gives up after 90 s and says the server can't be reached", async () => {
    const done = checkServerOnLoad(async () => false);

    await vi.advanceTimersByTimeAsync(HEALTH_GIVE_UP_MS);
    await done;

    expect(getServerStatus()).toBe("unreachable");
  });

  it("clears unreachable when a later request gets any response", async () => {
    const done = checkServerOnLoad(async () => false);
    await vi.advanceTimersByTimeAsync(HEALTH_GIVE_UP_MS);
    await done;

    await trackRequest(Promise.resolve(new Response(null, { status: 404 })));

    expect(getServerStatus()).toBe("ok");
  });

  it("runs one check at a time", async () => {
    const ping = vi.fn(async () => true);

    await Promise.all([checkServerOnLoad(ping), checkServerOnLoad(ping)]);

    expect(ping).toHaveBeenCalledTimes(1);
  });

  it("checks again on a later entry to the app (e.g. after logging in again)", async () => {
    const ping = vi.fn(async () => true);

    await checkServerOnLoad(ping);
    await checkServerOnLoad(ping);

    expect(ping).toHaveBeenCalledTimes(2);
  });

  it("shows waking while a ping hangs, then unreachable when it is cut off at 90 s", async () => {
    const hangUntilAborted = (signal: AbortSignal) =>
      new Promise<boolean>((resolve) => {
        signal.addEventListener("abort", () => resolve(false), { once: true });
      });

    const done = checkServerOnLoad(hangUntilAborted);
    await vi.advanceTimersByTimeAsync(WAKING_AFTER_MS);
    expect(getServerStatus()).toBe("waking");

    await vi.advanceTimersByTimeAsync(HEALTH_GIVE_UP_MS);
    await done;
    expect(getServerStatus()).toBe("unreachable");
  });

  it("shows unreachable instead of getting stuck when the check itself breaks", async () => {
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await checkServerOnLoad(async () => {
      throw new Error("bug");
    });

    expect(getServerStatus()).toBe("unreachable");
    expect(error).toHaveBeenCalled();
  });
});
