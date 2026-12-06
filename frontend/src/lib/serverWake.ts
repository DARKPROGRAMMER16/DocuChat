// Server waking banner state (FRD §3.5, §7; TRD §11). The free Render backend sleeps after
// 15 idle minutes and takes up to a minute to wake, so slow requests and a failing /health on
// load tell the user to wait rather than leaving the page looking frozen.
import { publicEnv } from "@/lib/env";

export const WAKING_AFTER_MS = 4_000;
export const HEALTH_RETRY_MS = 5_000;
export const HEALTH_GIVE_UP_MS = 90_000;
const HEALTH_PATH = "/health";
// Render's proxy answers these itself while the service is down or starting (TRD §16.2).
const GATEWAY_STATUSES = new Set([502, 503, 504]);

export type ServerStatus = "ok" | "waking" | "unreachable";

let slowRequests = 0;
let health: ServerStatus = "ok";
let healthCheckStarted = false;
// Counts real answers, so the /health loop can stop once the API is known to be up.
let answeredRequests = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function setHealth(next: ServerStatus): void {
  if (health === next) return;
  health = next;
  emit();
}

export function subscribeServerStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getServerStatus(): ServerStatus {
  if (health === "unreachable") return "unreachable";
  return slowRequests > 0 || health === "waking" ? "waking" : "ok";
}

/**
 * Marks the server as waking while `request` has been pending for over 4 s. A response from the
 * app (any status but a gateway error) means the server is up, so it also clears "unreachable".
 */
export function trackRequest<T>(request: Promise<T>): Promise<T> {
  let slow = false;
  let settled = false;
  const timer = setTimeout(() => {
    if (settled) return;
    slow = true;
    slowRequests += 1;
    emit();
  }, WAKING_AFTER_MS);
  const finish = () => {
    settled = true;
    clearTimeout(timer);
    if (slow) {
      slowRequests -= 1;
      emit();
    }
  };
  return request.then(
    (value) => {
      finish();
      const gatewayError =
        value instanceof Response && GATEWAY_STATUSES.has(value.status);
      if (!gatewayError) {
        answeredRequests += 1;
        setHealth("ok");
      }
      return value;
    },
    (error: unknown) => {
      finish();
      throw error;
    },
  );
}

/** One GET /health; false on a network error or a non-2xx (e.g. Render's 502 while waking). */
export async function pingServer(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(`${publicEnv.apiUrl}${HEALTH_PATH}`, {
      signal,
      cache: "no-store",
    });
    return response.ok;
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException)
      return false;
    throw error;
  }
}

const SERVER_DOWN = new Error("server down");

/** A failed ping must not count as "server answered", or the banner flickers on each retry. */
async function pingTracked(
  ping: (signal: AbortSignal) => Promise<boolean>,
  signal: AbortSignal,
): Promise<boolean> {
  try {
    return await trackRequest(
      ping(signal).then((up) => {
        if (!up) throw SERVER_DOWN;
        return up;
      }),
    );
  } catch (error) {
    if (error === SERVER_DOWN) return false;
    throw error;
  }
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Like AbortSignal.timeout, but on a plain timer (which tests can fast-forward). */
function timeoutSignal(ms: number): AbortSignal {
  const controller = new AbortController();
  setTimeout(
    () => controller.abort(new DOMException("Timed out", "TimeoutError")),
    ms,
  );
  return controller.signal;
}

/**
 * TRD §11: on entering the app, GET /health; if it fails, retry every 5 s, and after 90 s show
 * "Can't reach the server". One check at a time; each later entry (e.g. logging in again after
 * the server fell asleep) checks again. "Unreachable" then stays until a request gets an answer.
 */
export async function checkServerOnLoad(
  ping: (signal: AbortSignal) => Promise<boolean> = pingServer,
  now: () => number = Date.now,
): Promise<void> {
  if (healthCheckStarted) return;
  healthCheckStarted = true;
  try {
    await pollHealth(ping, now);
  } catch (error) {
    // Unexpected (a bug, not a network failure): say so rather than leave "waking" forever.
    console.error("server wake check failed", error);
    setHealth("unreachable");
  } finally {
    healthCheckStarted = false;
  }
}

async function pollHealth(
  ping: (signal: AbortSignal) => Promise<boolean>,
  now: () => number,
): Promise<void> {
  const deadline = now() + HEALTH_GIVE_UP_MS;
  const answeredBefore = answeredRequests;
  // Browser shields (e.g. Brave) can block /health while the API answers: an answer ends it.
  const apiAnswered = () => answeredRequests > answeredBefore;
  for (;;) {
    if (apiAnswered()) return;
    const remaining = deadline - now();
    if (remaining <= 0) {
      setHealth("unreachable");
      return;
    }
    if (await pingTracked(ping, timeoutSignal(remaining))) {
      setHealth("ok");
      return;
    }
    if (apiAnswered()) return;
    setHealth("waking");
    await sleep(Math.min(HEALTH_RETRY_MS, Math.max(0, deadline - now())));
  }
}

/** Tests only: module state outlives a test otherwise. */
export function resetServerStatusForTests(): void {
  slowRequests = 0;
  answeredRequests = 0;
  health = "ok";
  healthCheckStarted = false;
  listeners.clear();
}
