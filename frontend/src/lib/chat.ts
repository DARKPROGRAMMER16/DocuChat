// Chat screen logic (FRD §3.7, §4.4). Pure: no I/O, easy to test.
import type { Citation, MessageListOut, MessageOut } from "@/types/api";

// FRD §3.7 welcome chips; tapping one sends it.
export const EXAMPLE_QUESTIONS = [
  "Summarize this document",
  "What are the key points?",
  "List the important dates or numbers",
] as const;

export const COUNTER_FROM_CHARS = 800; // FRD §3.7: counter appears after 800 characters
export const STICK_TO_BOTTOM_PX = 100; // FRD §3.7 auto-scroll threshold
export const STOPPED_LABEL = "(stopped)";

/** FR-32: 1 to max characters after trimming. */
export function canSendQuestion(content: string, maxChars: number): boolean {
  const length = content.trim().length;
  return length > 0 && length <= maxChars;
}

export function showCharCounter(content: string): boolean {
  return content.length > COUNTER_FROM_CHARS;
}

/** FRD §3.7: one chip per page, sorted by page; the best-scoring passage represents a page. */
export function citationChips(citations: readonly Citation[]): Citation[] {
  const best = new Map<number, Citation>();
  for (const citation of citations) {
    const current = best.get(citation.page);
    if (!current || citation.score > current.score)
      best.set(citation.page, citation);
  }
  return [...best.values()].sort((a, b) => a.page - b.page);
}

/** FRD §3.7 tooltip: "5 Dec, 14:32" in the viewer's time zone. */
export function formatMessageTime(iso: string, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")} ${part("month")}, ${part("hour")}:${part("minute")}`;
}

/** Infinite-query pages (newest page first, each oldest-first) → one oldest-first list. */
export function flattenMessagePages(
  pages: readonly MessageListOut[],
): MessageOut[] {
  return [...pages].reverse().flatMap((page) => page.items);
}

/**
 * The question a failed answer belongs to: the user message right before it (history has
 * one answer per question). Retry re-sends it with `retry_of` (FRD §4.4).
 */
export function questionBefore(
  messages: readonly MessageOut[],
  answerId: string,
): MessageOut | null {
  const index = messages.findIndex((message) => message.id === answerId);
  const previous = index > 0 ? messages[index - 1] : undefined;
  return previous?.role === "user" ? previous : null;
}

type ScrollMetrics = {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
};

export function isNearBottom({
  scrollTop,
  scrollHeight,
  clientHeight,
}: ScrollMetrics): boolean {
  return scrollHeight - scrollTop - clientHeight <= STICK_TO_BOTTOM_PX;
}

// gpt-oss (production) cites with full-width brackets, 【p. 5】 or 【Source 1 | p. 5】; the
// backend parses both (citations.py). Show them as the [p. N] style the prompt asks for (FR-38).
const FULL_WIDTH_CITATION = /【([^【】[\]]{1,80})】/g;

export function normalizeCitationBrackets(text: string): string {
  return text.replace(FULL_WIDTH_CITATION, "[$1]");
}
