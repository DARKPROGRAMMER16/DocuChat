"use client";

import { ArrowDownIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { AssistantMessage } from "@/components/chat/AssistantMessage";
import { UserMessage } from "@/components/chat/UserMessage";
import { Button } from "@/components/ui/button";
import type { ChatDraft } from "@/hooks/useChatStream";
import { API_MESSAGES } from "@/lib/api";
import { isNearBottom, questionBefore } from "@/lib/chat";
import type { MessageOut } from "@/types/api";

type MessageListProps = {
  messages: readonly MessageOut[];
  draft: ChatDraft | null;
  errorTexts: ReadonlyMap<string, string>;
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onRetry: (question: MessageOut, failedAnswer: MessageOut) => void;
};

/**
 * FRD §3.7 message list: sticks to the bottom while streaming unless the user scrolled up
 * more than 100 px (then "New messages" appears); loads 50 older messages at the top.
 */
export function MessageList({
  messages,
  draft,
  errorTexts,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  onRetry,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  // Distance from the bottom before older messages were prepended, to keep the view still.
  const anchorRef = useRef<number | null>(null);
  const [hasUnseen, setHasUnseen] = useState(false);

  const oldestId = messages[0]?.id;
  const newestKey = `${messages.at(-1)?.id}|${draft?.question}|${draft?.text.length}|${draft?.phase}`;

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element || anchorRef.current === null) return;
    element.scrollTop = element.scrollHeight - anchorRef.current;
    anchorRef.current = null;
  }, [oldestId]);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    if (stickRef.current) {
      element.scrollTop = element.scrollHeight;
    } else {
      setHasUnseen(true);
    }
  }, [newestKey]);

  useEffect(() => {
    const root = scrollRef.current;
    const target = topRef.current;
    if (
      !root ||
      !target ||
      !hasOlder ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !loadingOlder) {
          anchorRef.current = root.scrollHeight - root.scrollTop;
          onLoadOlder();
        }
      },
      { root },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasOlder, loadingOlder, onLoadOlder]);

  // A load that failed or added nothing must not move the view at a later change.
  useEffect(() => {
    if (!loadingOlder) anchorRef.current = null;
  }, [loadingOlder, oldestId]);

  function handleScroll() {
    const element = scrollRef.current;
    if (!element) return;
    stickRef.current = isNearBottom(element);
    if (stickRef.current) setHasUnseen(false);
  }

  function scrollToBottom() {
    const element = scrollRef.current;
    if (!element) return;
    stickRef.current = true;
    setHasUnseen(false);
    element.scrollTop = element.scrollHeight;
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto px-4"
      >
        <div ref={topRef} className="flex justify-center py-2">
          {hasOlder && (
            <Button
              variant="ghost"
              size="sm"
              disabled={loadingOlder}
              onClick={onLoadOlder}
            >
              {loadingOlder ? "Loading…" : "Load older messages"}
            </Button>
          )}
        </div>
        {/* FR-62: new messages are announced; aria-busy holds a streaming answer until done
            instead of reading every token. */}
        <ol
          aria-label="Messages"
          aria-live="polite"
          aria-busy={draft !== null}
          className="mx-auto flex max-w-3xl flex-col gap-5 pb-4"
        >
          {messages.map((message) =>
            message.role === "user" ? (
              <UserMessage
                key={message.id}
                content={message.content}
                createdAt={message.created_at}
              />
            ) : (
              <AssistantMessage
                key={message.id}
                content={message.content}
                status={message.status}
                citations={message.citations}
                createdAt={message.created_at}
                errorText={errorTexts.get(message.id) ?? API_MESSAGES.internal}
                onRetry={retryHandler(messages, message, draft, onRetry)}
              />
            ),
          )}
          {draft?.question && <UserMessage content={draft.question} />}
          {draft && (
            <AssistantMessage content={draft.text} status={draft.phase} />
          )}
        </ol>
      </div>
      {hasUnseen && (
        <Button
          size="sm"
          variant="secondary"
          onClick={scrollToBottom}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-md"
        >
          <ArrowDownIcon aria-hidden />
          New messages
        </Button>
      )}
    </div>
  );
}

// The question is looked up among loaded messages. If a failed answer is the oldest loaded
// item, its question is on an unloaded page and Retry stays hidden until older messages load
// (rare: it needs 50+ newer messages after a failure).
function retryHandler(
  messages: readonly MessageOut[],
  answer: MessageOut,
  draft: ChatDraft | null,
  onRetry: MessageListProps["onRetry"],
): (() => void) | undefined {
  if (answer.status !== "error" || draft) return undefined;
  const question = questionBefore(messages, answer.id);
  return question ? () => onRetry(question, answer) : undefined;
}
