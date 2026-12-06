import { Loader2Icon } from "lucide-react";

// FRD §3.7: the list polls (TRD §11), so this switches to Ready on its own.
export function ProcessingState() {
  return (
    <div
      role="status"
      className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
    >
      <Loader2Icon
        aria-hidden
        className="size-8 animate-spin text-muted-foreground"
      />
      <p>Reading your PDF… This usually takes under 30 seconds.</p>
    </div>
  );
}
