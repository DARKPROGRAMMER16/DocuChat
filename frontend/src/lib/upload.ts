// PDF upload with progress (TRD §11): fetch can't report upload progress, XMLHttpRequest can.
// Same token, error and 401 handling as lib/api.ts.
import {
  API_MESSAGES,
  API_PREFIX,
  ApiError,
  NETWORK_ERROR_CODE,
  getAccessToken,
  refreshAccessToken,
  toApiError,
} from "@/lib/api";
import { AUTH_MESSAGES } from "@/lib/auth/errors";
import { expireSession } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import type { DocumentOut } from "@/types/api";

const HTTP_UNAUTHORIZED = 401;
export const UPLOAD_FIELD = "file"; // FR-10

type UploadOptions = {
  /** 0–100, as the bytes leave the browser. */
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
};

function sendOnce(
  file: File,
  token: string | null,
  options: UploadOptions,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${publicEnv.apiUrl}${API_PREFIX}/documents`);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        options.onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    };
    // Wrap the result in a Response so errors are parsed exactly like fetch errors.
    xhr.onload = () => {
      const headers = new Headers();
      const retryAfter = xhr.getResponseHeader("Retry-After");
      if (retryAfter) headers.set("Retry-After", retryAfter);
      resolve(new Response(xhr.responseText, { status: xhr.status, headers }));
    };
    xhr.onerror = () =>
      reject(new ApiError(NETWORK_ERROR_CODE, 0, API_MESSAGES.network));
    xhr.onabort = () =>
      reject(new DOMException("Upload cancelled", "AbortError"));
    options.signal?.addEventListener("abort", () => xhr.abort(), {
      once: true,
    });

    const form = new FormData();
    form.append(UPLOAD_FIELD, file, file.name);
    xhr.send(form);
  });
}

/** POST /api/v1/documents (TRD §7.4) → the new document, status "processing". */
export async function uploadDocument(
  file: File,
  options: UploadOptions = {},
): Promise<DocumentOut> {
  let response = await sendOnce(file, await getAccessToken(), options);
  if (response.status === HTTP_UNAUTHORIZED) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await sendOnce(file, refreshed, options);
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
  return (await response.json()) as DocumentOut;
}
