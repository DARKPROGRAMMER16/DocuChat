"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { queryKeys } from "@/hooks/queryKeys";
import { appendMessages, removeMessage } from "@/hooks/useMessages";
import { API_MESSAGES, ApiError } from "@/lib/api";
import { StreamReadError, streamChat, type ChatEvent } from "@/lib/sse";
import type { Citation, MessageOut, UsageOut } from "@/types/api";

/** The answer being streamed (FRD §3.7): shown after the saved messages until it finishes. */
export interface ChatDraft {
  /** The optimistic question; null when retrying a question that is already saved. */
  question: string | null;
  text: string;
  phase: "thinking" | "streaming";
}

export type SendOptions = {
  /** Retry (FRD §4.4): the saved question and the failed answer it replaces. */
  retry?: { questionId: string; failedAnswerId: string };
};

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Sends a question and streams the answer (TRD §11, FRD §4.4). Finished, failed and stopped
 * answers are written into the ["messages", id] cache; only the answer in progress lives here.
 * `send` resolves to false when nothing was sent (pre-stream error), so the input can keep
 * the text.
 */
export function useChatStream(documentId: string) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ChatDraft | null>(null);
  // Error texts of answers that failed in this session (history only knows status "error").
  const [errorTexts, setErrorTexts] = useState<ReadonlyMap<string, string>>(
    new Map(),
  );
  const controllerRef = useRef<AbortController | null>(null);

  // Leaving the PDF stops the stream; the server saves the partial answer as stopped (FR-41).
  useEffect(() => () => controllerRef.current?.abort(), []);

  const send = useCallback(
    async (content: string, { retry }: SendOptions = {}): Promise<boolean> => {
      if (controllerRef.current) return false;
      const controller = new AbortController();
      controllerRef.current = controller;
      const question = content.trim();

      // Set from the event callback; an object so TypeScript doesn't narrow it to null.
      const stream: {
        ids: { user: string; assistant: string } | null;
        finished: boolean;
      } = { ids: null, finished: false };
      let text = "";
      let citations: Citation[] = [];

      const save = (status: MessageOut["status"], answerId: string) => {
        const now = new Date().toISOString();
        const saved: MessageOut[] = [];
        if (!retry && stream.ids) {
          saved.push({
            id: stream.ids.user,
            role: "user",
            content: question,
            citations: [],
            status: "complete",
            created_at: now,
          });
        }
        saved.push({
          id: answerId,
          role: "assistant",
          content: text,
          citations: status === "complete" ? citations : [],
          status,
          created_at: now,
        });
        appendMessages(queryClient, documentId, saved);
        stream.finished = true;
        setDraft(null); // same render as the saved answer: no frame with both or neither
      };

      const fail = (answerId: string, message: string) => {
        save("error", answerId);
        setErrorTexts((previous) => new Map(previous).set(answerId, message));
      };

      const onEvent = (event: ChatEvent) => {
        switch (event.type) {
          case "start":
            stream.ids = {
              user: event.data.user_message_id,
              assistant: event.data.assistant_message_id,
            };
            break;
          case "token":
            text += event.data.t;
            setDraft(
              (current) => current && { ...current, text, phase: "streaming" },
            );
            break;
          case "citations":
            citations = event.data.citations;
            break;
          case "done":
            save("complete", event.data.message_id);
            queryClient.setQueryData<UsageOut>(queryKeys.usage, (usage) =>
              usage
                ? { ...usage, messages_today: event.data.usage.messages_today }
                : usage,
            );
            break;
          case "error":
            if (stream.ids) fail(stream.ids.assistant, event.data.message);
            break;
        }
      };

      if (retry) removeMessage(queryClient, documentId, retry.failedAnswerId);
      setDraft({
        question: retry ? null : question,
        text: "",
        phase: "thinking",
      });

      let sent = true;
      try {
        await streamChat(
          documentId,
          { content: question, retry_of: retry?.questionId ?? null },
          onEvent,
          controller.signal,
        );
        if (!stream.finished) {
          // The stream closed without done or error: show what the server saved.
          void queryClient.invalidateQueries({
            queryKey: queryKeys.messages(documentId),
          });
        }
      } catch (error) {
        if (stream.finished) {
          // The answer is already saved and shown; a late connection drop changes nothing.
        } else if (error instanceof StreamReadError || isAbort(error)) {
          // Stop, leaving the page or a broken stream. Aborting the request makes the server
          // save the partial answer as "stopped" (TRD §7.6, FR-41); show it the same way.
          controller.abort();
          if (stream.ids) {
            save("stopped", stream.ids.assistant);
          } else {
            // The server may already have saved the question: show what it has.
            void queryClient.invalidateQueries({
              queryKey: queryKeys.messages(documentId),
            });
          }
          if (!isAbort(error)) toast.error(API_MESSAGES.network);
        } else {
          // Refused before the stream started (404, 409, 422, 429, network): not sent.
          sent = false;
          if (retry)
            void queryClient.invalidateQueries({
              queryKey: queryKeys.messages(documentId),
            });
          toast.error(
            error instanceof ApiError ? error.message : API_MESSAGES.internal,
          );
        }
      } finally {
        controllerRef.current = null;
        setDraft(null);
        void queryClient.invalidateQueries({ queryKey: queryKeys.usage });
      }
      return sent;
    },
    [documentId, queryClient],
  );

  const stop = useCallback(() => controllerRef.current?.abort(), []);

  return { draft, isStreaming: draft !== null, send, stop, errorTexts };
}
