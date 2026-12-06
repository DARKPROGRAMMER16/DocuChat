// Fetch wrapper for the DocuChat API (TRD §7.1, §9.1, §11; FRD §4.6).
// Adds the Supabase access token, turns error bodies into ApiError, and on 401 refreshes the
// session once and retries; if that fails too, the session is over.
import { z } from "zod";

import { AUTH_MESSAGES } from "@/lib/auth/errors";
import { expireSession } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import type {
  DocumentListOut,
  DocumentOut,
  MessageListOut,
  SignedUrlOut,
  UsageOut,
} from "@/types/api";

export const API_PREFIX = "/api/v1";
export const MESSAGES_PAGE_SIZE = 50; // FRD §6 chat history page size
export const NETWORK_ERROR_CODE = "NETWORK_ERROR";

// FRD §7: generic texts for failures that don't come with a server message.
export const API_MESSAGES = {
  network: "Can't reach the server. Check your connection.",
  internal: "Something went wrong. Please try again.",
} as const;

const HTTP_UNAUTHORIZED = 401;
const HTTP_NO_CONTENT = 204;
const MAX_QUERY_FAILURES = 3; // first try + 2 retries

/**
 * TanStack Query retry rule: a 4xx won't change on retry (and a 401 has already been
 * refreshed and retried once, FRD §4.6), so only network errors and 5xx are retried, which
 * also covers a Render cold start.
 */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  const clientError =
    error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !clientError && failureCount + 1 < MAX_QUERY_FAILURES;
}

const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).default({}),
  }),
});

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details: Record<string, unknown> = {},
    /** Seconds from the Retry-After header (429s). */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Reads `{"error": {...}}` from a failed response; anything else becomes INTERNAL_ERROR. */
export async function toApiError(response: Response): Promise<ApiError> {
  const retryAfterHeader = response.headers.get("Retry-After");
  const retryAfter =
    retryAfterHeader === null ? null : Number(retryAfterHeader) || null;
  let body: unknown = null;
  try {
    body = await response.json();
  } catch (error) {
    // Not JSON (e.g. a proxy error page): fall through to the generic error below.
    if (!(error instanceof SyntaxError)) throw error;
  }
  const parsed = errorResponseSchema.safeParse(body);
  if (!parsed.success) {
    return new ApiError(
      "INTERNAL_ERROR",
      response.status,
      API_MESSAGES.internal,
      {},
      retryAfter,
    );
  }
  const { code, message, details } = parsed.data.error;
  return new ApiError(code, response.status, message, details, retryAfter);
}

/** The current access token, refreshed by supabase-js if it is about to expire. */
export async function getAccessToken(): Promise<string | null> {
  const { data } = await createClient().auth.getSession();
  return data.session?.access_token ?? null;
}

export async function refreshAccessToken(): Promise<string | null> {
  const { data, error } = await createClient().auth.refreshSession();
  return error ? null : (data.session?.access_token ?? null);
}

async function send(
  path: string,
  init: RequestInit,
  token: string | null,
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  try {
    return await fetch(`${publicEnv.apiUrl}${API_PREFIX}${path}`, {
      ...init,
      headers,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new ApiError(NETWORK_ERROR_CODE, 0, API_MESSAGES.network);
  }
}

/**
 * Sends a request with the user's token. FRD §4.6: on 401, refresh the session once and
 * retry; if it still fails, sign out and go to /login. Returns the raw response on success.
 */
export async function apiFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  let response = await send(path, init, await getAccessToken());
  if (response.status === HTTP_UNAUTHORIZED) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await send(path, init, refreshed);
    }
  }
  if (response.status === HTTP_UNAUTHORIZED) {
    await expireSession();
    throw new ApiError(
      "UNAUTHENTICATED",
      HTTP_UNAUTHORIZED,
      AUTH_MESSAGES.sessionExpired,
    );
  }
  if (!response.ok) {
    throw await toApiError(response);
  }
  return response;
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, init);
  return (await response.json()) as T;
}

async function apiEmpty(path: string, init: RequestInit = {}): Promise<void> {
  const response = await apiFetch(path, init);
  if (response.status !== HTTP_NO_CONTENT) await response.body?.cancel();
}

const JSON_HEADERS = { "Content-Type": "application/json" };

// TRD §7.3–7.4.
export const api = {
  listDocuments: (signal?: AbortSignal) =>
    apiJson<DocumentListOut>("/documents", { signal }),
  getDocument: (id: string) =>
    apiJson<DocumentOut>(`/documents/${encodeURIComponent(id)}`),
  renameDocument: (id: string, title: string) =>
    apiJson<DocumentOut>(`/documents/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ title }),
    }),
  deleteDocument: (id: string) =>
    apiEmpty(`/documents/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getDocumentFileUrl: (id: string) =>
    apiJson<SignedUrlOut>(`/documents/${encodeURIComponent(id)}/file`),
  getUsage: () => apiJson<UsageOut>("/me/usage"),
  // TRD §7.5.
  listMessages: (id: string, before: string | null, signal?: AbortSignal) => {
    const params = new URLSearchParams({ limit: String(MESSAGES_PAGE_SIZE) });
    if (before) params.set("before", before);
    return apiJson<MessageListOut>(
      `/documents/${encodeURIComponent(id)}/messages?${params}`,
      {
        signal,
      },
    );
  },
  clearMessages: (id: string) =>
    apiEmpty(`/documents/${encodeURIComponent(id)}/messages`, {
      method: "DELETE",
    }),
};
