import {
  QueryClient,
  QueryClientProvider,
  type InfiniteData,
} from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { queryKeys } from "@/hooks/queryKeys";
import { useChatStream } from "@/hooks/useChatStream";
import { ApiError } from "@/lib/api";
import { StreamReadError, streamChat, type ChatEvent } from "@/lib/sse";
import type { MessageListOut, MessageOut, UsageOut } from "@/types/api";

vi.mock("@/lib/sse", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sse")>();
  return { ...actual, streamChat: vi.fn() };
});
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const DOC = "d1";
const START: ChatEvent = {
  type: "start",
  data: { user_message_id: "u1", assistant_message_id: "a1" },
};
const token = (t: string): ChatEvent => ({ type: "token", data: { t } });
const CITATIONS: ChatEvent = {
  type: "citations",
  data: {
    citations: [{ page: 4, snippet: "Either party…", score: 0.7, chunk_id: 9 }],
  },
};
const DONE: ChatEvent = {
  type: "done",
  data: {
    message_id: "a1",
    status: "complete",
    usage: { messages_today: 13, messages_limit: 50 },
  },
};

let queryClient: QueryClient;

function setup() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useChatStream(DOC), { wrapper }).result;
}

function saved(): MessageOut[] {
  const data = queryClient.getQueryData<InfiniteData<MessageListOut>>(
    queryKeys.messages(DOC),
  );
  return data?.pages.flatMap((page) => page.items) ?? [];
}

/** streamChat that plays the given events, then optionally throws. */
function playing(events: ChatEvent[], thenThrow?: unknown) {
  vi.mocked(streamChat).mockImplementation(async (_id, _body, onEvent) => {
    for (const event of events) onEvent(event);
    if (thenThrow) throw thenThrow;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.messages(DOC), {
    pages: [{ items: [], has_more: false }],
    pageParams: [null],
  });
  queryClient.setQueryData<UsageOut>(queryKeys.usage, {
    documents_used: 1,
    documents_limit: 10,
    messages_today: 12,
    messages_limit: 50,
    resets_at: "2026-12-07T00:00:00Z",
  });
});

describe("useChatStream", () => {
  it("saves the question and the answer with citations when the stream is done", async () => {
    playing([START, token("30 days "), token("[p. 4]."), CITATIONS, DONE]);
    const chat = setup();

    let sent = false;
    await act(async () => {
      sent = await chat.current.send("  What is the notice period?  ");
    });

    expect(sent).toBe(true);
    expect(streamChat).toHaveBeenCalledWith(
      DOC,
      { content: "What is the notice period?", retry_of: null },
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(saved()).toEqual([
      expect.objectContaining({
        id: "u1",
        role: "user",
        content: "What is the notice period?",
      }),
      expect.objectContaining({
        id: "a1",
        role: "assistant",
        content: "30 days [p. 4].",
        status: "complete",
        citations: [expect.objectContaining({ page: 4 })],
      }),
    ]);
    expect(
      queryClient.getQueryData<UsageOut>(queryKeys.usage)?.messages_today,
    ).toBe(13);
    expect(chat.current.draft).toBeNull();
  });

  it("shows the question and the growing answer while streaming", async () => {
    let emit: (event: ChatEvent) => void = () => {};
    let finish: () => void = () => {};
    vi.mocked(streamChat).mockImplementation((_id, _body, onEvent) => {
      emit = onEvent;
      return new Promise<void>((resolve) => (finish = resolve));
    });
    const chat = setup();

    let pending: Promise<boolean> = Promise.resolve(true);
    act(() => {
      pending = chat.current.send("Hi");
    });
    expect(chat.current.draft).toEqual({
      question: "Hi",
      text: "",
      phase: "thinking",
    });
    expect(chat.current.isStreaming).toBe(true);

    act(() => {
      emit(START);
      emit(token("Hel"));
      emit(token("lo"));
    });
    expect(chat.current.draft).toEqual({
      question: "Hi",
      text: "Hello",
      phase: "streaming",
    });

    await act(async () => {
      emit(DONE);
      finish();
      await pending;
    });
    expect(chat.current.isStreaming).toBe(false);
  });

  it("keeps a failed answer with the server's error text so it can be retried", async () => {
    playing([
      START,
      token("Partial"),
      {
        type: "error",
        data: { code: "LLM_UNAVAILABLE", message: "The AI service is busy." },
      },
    ]);
    const chat = setup();

    await act(async () => {
      await chat.current.send("Q");
    });

    expect(saved().map((message) => [message.id, message.status])).toEqual([
      ["u1", "complete"],
      ["a1", "error"],
    ]);
    expect(chat.current.errorTexts.get("a1")).toBe("The AI service is busy.");
  });

  it("retries with retry_of, without adding the question again, replacing the failed answer", async () => {
    queryClient.setQueryData(queryKeys.messages(DOC), {
      pages: [
        {
          items: [
            {
              id: "u1",
              role: "user",
              content: "Q",
              citations: [],
              status: "complete",
              created_at: "",
            },
            {
              id: "a0",
              role: "assistant",
              content: "",
              citations: [],
              status: "error",
              created_at: "",
            },
          ],
          has_more: false,
        },
      ],
      pageParams: [null],
    });
    playing([START, token("Answer"), DONE]);
    const chat = setup();

    await act(async () => {
      await chat.current.send("Q", {
        retry: { questionId: "u1", failedAnswerId: "a0" },
      });
    });

    expect(vi.mocked(streamChat).mock.calls[0]?.[1]).toEqual({
      content: "Q",
      retry_of: "u1",
    });
    expect(saved().map((message) => message.id)).toEqual(["u1", "a1"]);
  });

  it("keeps the partial answer as stopped when the user stops it", async () => {
    const abort = new DOMException("aborted", "AbortError");
    playing([START, token("Half an ans")], abort);
    const chat = setup();

    await act(async () => {
      await chat.current.send("Q");
    });

    expect(saved().at(-1)).toEqual(
      expect.objectContaining({
        id: "a1",
        content: "Half an ans",
        status: "stopped",
      }),
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("stop() aborts the running request", async () => {
    let signal: AbortSignal | undefined;
    vi.mocked(streamChat).mockImplementation(
      (_id, _body, _onEvent, abortSignal) => {
        signal = abortSignal;
        return new Promise<void>((_resolve, reject) =>
          abortSignal.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          ),
        );
      },
    );
    const chat = setup();

    let pending: Promise<boolean> = Promise.resolve(true);
    act(() => {
      pending = chat.current.send("Q");
    });
    await act(async () => {
      chat.current.stop();
      await pending;
    });

    expect(signal?.aborted).toBe(true);
    expect(chat.current.isStreaming).toBe(false);
  });

  it("returns false and toasts the message when the server refuses before streaming", async () => {
    vi.mocked(streamChat).mockRejectedValue(
      new ApiError(
        "DAILY_LIMIT_REACHED",
        429,
        "You've reached today's limit of 50 questions.",
      ),
    );
    const chat = setup();

    let sent = true;
    await act(async () => {
      sent = await chat.current.send("Q");
    });

    expect(sent).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      "You've reached today's limit of 50 questions.",
    );
    expect(saved()).toEqual([]);
    expect(chat.current.draft).toBeNull();
  });

  it("ignores a second send while one is streaming", async () => {
    vi.mocked(streamChat).mockReturnValue(new Promise(() => {}));
    const chat = setup();

    act(() => {
      void chat.current.send("First");
    });
    let second = true;
    await act(async () => {
      second = await chat.current.send("Second");
    });

    expect(second).toBe(false);
    expect(streamChat).toHaveBeenCalledTimes(1);
  });

  it("keeps a half-read answer as stopped and aborts the request when the stream breaks", async () => {
    let signal: AbortSignal | undefined;
    vi.mocked(streamChat).mockImplementation(
      async (_id, _body, onEvent, abortSignal) => {
        signal = abortSignal;
        onEvent(START);
        onEvent(token("Half"));
        throw new StreamReadError(new TypeError("network error"));
      },
    );
    const chat = setup();

    let sent = false;
    await act(async () => {
      sent = await chat.current.send("Q");
    });

    expect(sent).toBe(true);
    // Aborting makes the server save "stopped" too (TRD §7.6), so both sides agree.
    expect(signal?.aborted).toBe(true);
    expect(saved().at(-1)).toEqual(
      expect.objectContaining({ id: "a1", status: "stopped" }),
    );
    expect(toast.error).toHaveBeenCalledWith(
      "Can't reach the server. Check your connection.",
    );
  });

  it("ignores a connection drop after the answer is done", async () => {
    playing(
      [START, token("Answer"), DONE],
      new StreamReadError(new TypeError("dropped")),
    );
    const chat = setup();

    let sent = false;
    await act(async () => {
      sent = await chat.current.send("Q");
    });

    expect(sent).toBe(true); // the input must not get an answered question back (FR-33)
    expect(toast.error).not.toHaveBeenCalled();
    expect(saved().at(-1)).toEqual(
      expect.objectContaining({ status: "complete" }),
    );
  });

  it("treats a break after the response but before start as sent, and reloads history", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    playing([], new StreamReadError(new TypeError("dropped")));
    const chat = setup();

    let sent = false;
    await act(async () => {
      sent = await chat.current.send("Q");
    });

    // The server already saved and counted the question.
    expect(sent).toBe(true);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: queryKeys.messages(DOC),
    });
  });

  it("reloads history when stopped before the server answered", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    playing([], new DOMException("aborted", "AbortError"));
    const chat = setup();

    await act(async () => {
      await chat.current.send("Q");
    });

    expect(invalidate).toHaveBeenCalledWith({
      queryKey: queryKeys.messages(DOC),
    });
    expect(toast.error).not.toHaveBeenCalled();
  });
});
