// Document list logic (FRD §3.6, §4.3, §6; TRD §11). Pure: no I/O, easy to test.
import type { DocumentOut, UsageOut } from "@/types/api";

export const MAX_TITLE_CHARS = 120; // FRD §6
import { DOCUMENTS_PATH } from "@/lib/auth/routes";

export { DOCUMENTS_PATH };
const PDF_EXTENSION = ".pdf";
const PDF_MIME = "application/pdf";
const BYTES_PER_MB = 1024 * 1024;
export const PDF_ACCEPT = `${PDF_MIME},${PDF_EXTENSION}`;

/** The list's "My PDFs" heading: where focus goes when the control that had it is deleted. */
export const LIST_HEADING_SELECTOR = "[data-document-list-heading]";

// TRD §11 / FRD §4.3: poll every 2 s while something is processing, every 10 s after 5 minutes.
export const POLL_FAST_MS = 2_000;
export const POLL_SLOW_MS = 10_000;
export const POLL_SLOW_AFTER_MS = 5 * 60 * 1_000;

/** A file on its way up: shown at the top of the list until the server answers (TRD §11). */
export interface UploadingDocument {
  id: string; // temporary, client-made
  title: string;
  status: "uploading";
  progress: number; // 0–100
  created_at: string;
}

export type DocumentListItem = DocumentOut | UploadingDocument;

export function isUploading(item: DocumentListItem): item is UploadingDocument {
  return item.status === "uploading";
}

/**
 * `now` is only called while something is processing: during server rendering the list is
 * empty, and Next.js refuses Date.now() in a prerendered Client Component (cacheComponents).
 */
export function refetchInterval(
  items: readonly DocumentListItem[],
  now: () => number = Date.now,
): number | false {
  const processing = items.filter((item) => item.status === "processing");
  if (processing.length === 0) return false;
  const oldest = Math.min(
    ...processing.map((item) => Date.parse(item.created_at)),
  );
  return now() - oldest > POLL_SLOW_AFTER_MS ? POLL_SLOW_MS : POLL_FAST_MS;
}

type UploadLimits = {
  maxUploadMb: number;
  documentsUsed: number;
  documentsLimit: number;
};

// FRD §7 texts for the checks the client does before sending (FRD §4.3).
export function uploadProblem(file: File, limits: UploadLimits): string | null {
  const looksLikePdf =
    file.type === PDF_MIME || file.name.toLowerCase().endsWith(PDF_EXTENSION);
  if (!looksLikePdf) return "Only PDF files are supported.";
  if (file.size > limits.maxUploadMb * BYTES_PER_MB) {
    return `This file is larger than ${limits.maxUploadMb} MB.`;
  }
  if (limits.documentsUsed >= limits.documentsLimit) {
    return docLimitMessage(limits.documentsLimit);
  }
  return null;
}

export function docLimitMessage(limit: number): string {
  return `You've reached ${limit} PDFs. Delete one to upload more.`;
}

/** Same rule as the server (FR-12), for the temporary item only; the server's title wins. */
export function titleFromFileName(fileName: string): string {
  const withoutExtension = fileName.toLowerCase().endsWith(PDF_EXTENSION)
    ? fileName.slice(0, -PDF_EXTENSION.length)
    : fileName;
  return withoutExtension.trim().slice(0, MAX_TITLE_CHARS) || "Untitled PDF";
}

/** FRD §3.6: client side, case-insensitive, anywhere in the title. */
export function filterByTitle<T extends { title: string }>(
  items: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();
  return needle
    ? items.filter((item) => item.title.toLowerCase().includes(needle))
    : [...items];
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** FRD §3.6 second line: "12 pages · 5 Dec 2026", or "Processing…" / "Failed". */
export function documentMeta(item: DocumentListItem): string {
  if (isUploading(item)) return "Uploading…"; // the badge shows the percentage
  if (item.status === "processing") return "Processing…";
  if (item.status === "failed") return "Failed";
  const pages = `${item.page_count} ${item.page_count === 1 ? "page" : "pages"}`;
  return `${pages} · ${DATE_FORMAT.format(new Date(item.created_at))}`;
}

/** FRD §3.6 rename: Save is enabled only for a changed title of 1–120 chars after trimming. */
export function canSaveTitle(draft: string, current: string): boolean {
  const title = draft.trim();
  return (
    title.length > 0 && title.length <= MAX_TITLE_CHARS && title !== current
  );
}

/** Documents that were processing before and are ready now (for the "ready to chat" toast). */
export function newlyReady(
  previous: ReadonlyMap<string, DocumentListItem["status"]>,
  items: readonly DocumentListItem[],
): DocumentOut[] {
  return items.filter(
    (item): item is DocumentOut =>
      !isUploading(item) &&
      item.status === "ready" &&
      previous.get(item.id) === "processing",
  );
}

export function documentPath(id: string): string {
  return `${DOCUMENTS_PATH}/${encodeURIComponent(id)}`;
}

/** FRD §3.5 usage indicator text. */
export function usageSummary(usage: UsageOut): string {
  return (
    `${usage.documents_used}/${usage.documents_limit} PDFs · ` +
    `${usage.messages_today}/${usage.messages_limit} questions today`
  );
}
