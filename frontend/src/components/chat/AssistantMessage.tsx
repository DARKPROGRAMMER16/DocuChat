"use client";

import { AlertCircleIcon, RotateCcwIcon } from "lucide-react";

import { AssistantMarkdown } from "@/components/chat/AssistantMarkdown";
import { CitationChips } from "@/components/chat/CitationChips";
import { CopyButton } from "@/components/chat/CopyButton";
import { MessageTime } from "@/components/chat/MessageTime";
import { ThinkingDots } from "@/components/chat/ThinkingDots";
import { Button } from "@/components/ui/button";
import { STOPPED_LABEL } from "@/lib/chat";
import type { Citation, MessageOut } from "@/types/api";

type AssistantMessageProps = {
  content: string;
  status: MessageOut["status"] | "thinking" | "streaming";
  citations?: readonly Citation[];
  createdAt?: string;
  errorText?: string;
  /** Present when the failed answer can be retried. */
  onRetry?: () => void;
};

// FRD §3.7 / §4.4: rendered Markdown, citation chips and Copy under finished answers; a
// failed answer shows the error and Retry instead of its partial text (FR-41).
export function AssistantMessage({
  content,
  status,
  citations = [],
  createdAt,
  errorText,
  onRetry,
}: AssistantMessageProps) {
  if (status === "thinking") {
    return (
      <li className="flex">
        <ThinkingDots />
      </li>
    );
  }

  if (status === "error") {
    return (
      <li className="flex">
        <div
          role="alert"
          className="flex max-w-full flex-col items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm"
        >
          <p className="flex items-center gap-2 text-destructive">
            <AlertCircleIcon aria-hidden className="size-4 shrink-0" />
            {errorText}
          </p>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCcwIcon aria-hidden />
              Retry
            </Button>
          )}
        </div>
      </li>
    );
  }

  const streaming = status === "streaming";
  const body = (
    <div className="flex max-w-full min-w-0 flex-col gap-2 lg:max-w-[85%]">
      <AssistantMarkdown text={content} streaming={streaming} />
      {status === "stopped" && (
        <p className="text-xs text-muted-foreground">{STOPPED_LABEL}</p>
      )}
    </div>
  );

  return (
    <li className="flex flex-col items-start gap-2">
      {createdAt ? <MessageTime iso={createdAt}>{body}</MessageTime> : body}
      {!streaming && (
        <div className="flex w-full flex-col gap-2">
          {status === "complete" && <CitationChips citations={citations} />}
          {content && <CopyButton text={content} />}
        </div>
      )}
    </li>
  );
}
