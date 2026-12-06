import { describe, expect, it } from "vitest";

import { parseChatEvent, readChatEvents, type ChatEvent } from "@/lib/sse";
import { vi } from "vitest";

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(...chunks: string[]): Promise<ChatEvent[]> {
  const events: ChatEvent[] = [];
  await readChatEvents(streamOf(...chunks), (event) => events.push(event));
  return events;
}

describe("readChatEvents", () => {
  it("reads a full answer in order, ignoring ping comments", async () => {
    const events = await collect(
      'event: start\ndata: {"user_message_id":"u1","assistant_message_id":"a1"}\n\n',
      ": ping\n\n",
      'event: token\ndata: {"t":"The notice period is "}\n\n',
      'event: token\ndata: {"t":"30 days [p. 4]."}\n\n',
      'event: citations\ndata: {"citations":[{"page":4,"snippet":"Either party…","score":0.712,"chunk_id":1834}]}\n\n',
      'event: done\ndata: {"message_id":"a1","status":"complete","usage":{"messages_today":13,"messages_limit":50}}\n\n',
    );

    expect(events.map((event) => event.type)).toEqual([
      "start",
      "token",
      "token",
      "citations",
      "done",
    ]);
    expect(events[2]).toEqual({
      type: "token",
      data: { t: "30 days [p. 4]." },
    });
  });

  it("joins an event split across network chunks", async () => {
    const events = await collect(
      "event: tok",
      'en\ndata: {"t":"Hel',
      'lo"}\n',
      "\n",
    );
    expect(events).toEqual([{ type: "token", data: { t: "Hello" } }]);
  });

  it("reads an error event", async () => {
    const events = await collect(
      'event: error\ndata: {"code":"LLM_UNAVAILABLE","message":"The AI service is busy. Please try again."}\n\n',
    );
    expect(events).toEqual([
      {
        type: "error",
        data: {
          code: "LLM_UNAVAILABLE",
          message: "The AI service is busy. Please try again.",
        },
      },
    ]);
  });
});

describe("parseChatEvent", () => {
  it("ignores events it doesn't know", () => {
    expect(parseChatEvent("future", "{}")).toBeNull();
    expect(parseChatEvent(undefined, "{}")).toBeNull();
  });

  it("rejects a malformed known event", () => {
    expect(() => parseChatEvent("token", '{"text":"x"}')).toThrow();
  });
});

describe("readChatEvents on a bad event", () => {
  it("cancels the body so the request doesn't keep streaming", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode("event: token\ndata: not json\n\n"),
        );
      },
      cancel,
    });

    await expect(readChatEvents(body, () => {})).rejects.toThrow();
    expect(cancel).toHaveBeenCalled();
  });
});
