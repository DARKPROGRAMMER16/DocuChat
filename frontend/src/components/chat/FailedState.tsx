import { AlertCircleIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

type FailedStateProps = { reason: string | null; onDelete: () => void };

// FRD §3.7 failed body: the specific reason from the server and a Delete PDF button.
export function FailedState({ reason, onDelete }: FailedStateProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <AlertCircleIcon aria-hidden className="size-8 text-destructive" />
      <p className="font-medium">We couldn&apos;t process this PDF.</p>
      {reason && <p className="text-sm text-muted-foreground">{reason}</p>}
      <Button variant="destructive" onClick={onDelete}>
        Delete PDF
      </Button>
    </div>
  );
}
