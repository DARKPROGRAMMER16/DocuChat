import { RefreshCwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

// Error state of a data view: message + Retry (CLAUDE.md, FRD §3.6/§3.7).
export function LoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm"
    >
      <p>{message}</p>
      <Button variant="outline" onClick={onRetry}>
        <RefreshCwIcon aria-hidden />
        Retry
      </Button>
    </div>
  );
}
