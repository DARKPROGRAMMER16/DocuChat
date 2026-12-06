"use client";

import { ArrowUpIcon, SquareIcon } from "lucide-react";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { canSendQuestion, showCharCounter } from "@/lib/chat";
import { publicEnv } from "@/lib/env";
import { cn } from "cn";

const MAX_HEIGHT_PX = 160; // about 6 lines (FRD §3.7)
// Phones: Enter adds a new line and only the button sends (FRD §3.7).
const TOUCH_QUERY = "(pointer: coarse)";

type ChatInputProps = {
  onSend: (question: string) => Promise<boolean>;
  onStop: () => void;
  streaming: boolean;
  disabled?: boolean;
  placeholder?: string;
};

export function ChatInput({
  onSend,
  onStop,
  streaming,
  disabled = false,
  placeholder = "Ask a question about this PDF…",
}: ChatInputProps) {
  const [value, setValue] = useState("");
  const counterId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const max = publicEnv.maxQuestionChars;
  const canSend = canSendQuestion(value, max) && !streaming && !disabled;
  // The server trims the question (FR-32), so the counter counts what will be checked.
  const length = value.trim().length;

  // Auto-grow from 1 to about 6 lines (field-sizing isn't in every browser yet).
  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [value]);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    const question = value;
    setValue("");
    const sent = await onSend(question);
    if (!sent) setValue(question); // pre-stream error: keep what was typed
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    if (window.matchMedia(TOUCH_QUERY).matches) return;
    event.preventDefault();
    void submit();
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="mx-auto flex w-full max-w-3xl flex-col gap-1 px-4 pt-2 pb-3"
    >
      <div className="flex items-end gap-2 rounded-2xl border bg-background p-1.5 focus-within:ring-3 focus-within:ring-ring/50">
        <Textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled || streaming}
          placeholder={placeholder}
          aria-label="Question"
          aria-describedby={showCharCounter(value) ? counterId : undefined}
          className="max-h-40 min-h-11 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 lg:min-h-0 dark:bg-transparent"
        />
        {streaming ? (
          <Button
            type="button"
            size="icon"
            aria-label="Stop answer"
            onClick={onStop}
            className="size-11 shrink-0 rounded-xl"
          >
            <SquareIcon aria-hidden className="fill-current" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            aria-label="Send question"
            disabled={!canSend}
            className="size-11 shrink-0 rounded-xl"
          >
            <ArrowUpIcon aria-hidden />
          </Button>
        )}
      </div>
      {showCharCounter(value) && (
        <p
          id={counterId}
          aria-live="polite"
          className={cn(
            "self-end text-xs text-muted-foreground",
            length > max && "text-destructive",
          )}
        >
          {length} / {max}
        </p>
      )}
    </form>
  );
}
