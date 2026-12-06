"use client";

import { CopyIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { API_MESSAGES } from "@/lib/api";

export const COPIED_MESSAGE = "Copied"; // FRD §7 success toasts

// FRD §3.7: copies the answer's Markdown text.
export function CopyButton({ text }: { text: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(COPIED_MESSAGE);
    } catch (error) {
      // NotAllowedError (permission denied) or TypeError (no clipboard: insecure context).
      if (!(error instanceof DOMException || error instanceof TypeError))
        throw error;
      toast.error(API_MESSAGES.internal);
    }
  }

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Copy answer"
      onClick={() => void copy()}
      // FR-61: 28 px button, 44 px touch target.
      className="relative text-muted-foreground after:absolute after:-inset-2"
    >
      <CopyIcon aria-hidden />
    </Button>
  );
}
