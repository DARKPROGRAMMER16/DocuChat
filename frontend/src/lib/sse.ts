// Chat stream client (TRD §7.6, §11): POST the question, then read Server-Sent Events.
// Uses apiFetch, so a 401 before the stream refreshes the session once, like every call, and
// pre-stream errors (404, 409, 422, 429) arrive as ApiError.
import { createParser } from "eventsource-parser";
import { z } from "zod";

import { apiFetch } from "@/lib/api";
import type { MessageIn } from "@/types/api";

const citationSchema = z.object({
  page: z.number().int(),
  snippet: z.string(),
  score: z.number(),
  chunk_id: z.number().int(),
});

const eventSchemas = {
  start: z.object({
    user_message_id: z.string(),
    assistant_message_id: z.string(),
  }),
  token: z.object({ t: z.string() }),
  citations: z.object({ citations: z.array(citationSchema) }),
  done: z.object({
    message_id: z.string(),
    status: z.literal("complete"),
    usage: z.object({ messages_today: z.number(), messages_limit: z.number() }),
  }),
  error: z.object({ code: z.string(), message: z.string() }),
};

/**
 * A failure after the server accepted the question (dropped connection, bad event). The
 * question is already saved and counted, so it must not be offered for sending again.
 */
export class StreamReadError extends Error {
  constructor(readonly cause: unknown) {
    super("The answer stream broke off.");
    this.name = "StreamReadError";
  }
}

type EventName = keyof typeof eventSchemas;
export type ChatEvent = {
  [K in EventName]: { type: K; data: z.infer<(typeof eventSchemas)[K]> };
}[EventName];

function isEventName(name: string): name is EventName {
  return Object.hasOwn(eventSchemas, name);
}

/** One SSE message → a typed chat event, or null for events this client doesn't know. */
export function parseChatEvent(
  name: string | undefined,
  data: string,
): ChatEvent | null {
  const type = name ?? "message";
  if (!isEventName(type)) return null;
  const parsed = eventSchemas[type].parse(JSON.parse(data));
  return { type, data: parsed } as ChatEvent;
}

/** Feeds a response body through the SSE parser; resolves when the stream ends. */
export async function readChatEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatEvent) => void,
): Promise<void> {
  const parser = createParser({
    onEvent: (message) => {
      const event = parseChatEvent(message.event, message.data);
      if (event) onEvent(event);
    },
  });
  const reader = body.getReader();
  const decoder = new TextDecoder(); // stream mode keeps multi-byte characters split across chunks
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        parser.feed(decoder.decode());
        return;
      }
      parser.feed(decoder.decode(value, { stream: true }));
    }
  } catch (error) {
    // Stop reading (e.g. after a bad event) so the response doesn't keep streaming.
    await reader.cancel(error);
    throw error;
  }
}

/** POST /api/v1/documents/{id}/messages and stream the answer's events to `onEvent`. */
export async function streamChat(
  documentId: string,
  body: MessageIn,
  onEvent: (event: ChatEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await apiFetch(
    `/documents/${encodeURIComponent(documentId)}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(body),
      signal,
    },
  );
  if (!response.body)
    throw new StreamReadError(new Error("The answer stream has no body."));
  try {
    await readChatEvents(response.body, onEvent);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new StreamReadError(error);
  }
}
