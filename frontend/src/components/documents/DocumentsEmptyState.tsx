import { FileTextIcon } from "lucide-react";
import type { ReactNode } from "react";

// FRD §3.6 empty state: no PDFs at all. The upload button is passed in by the list.
export function DocumentsEmptyState({ action }: { action: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <FileTextIcon aria-hidden className="size-10 text-muted-foreground" />
      <h2 className="font-semibold">Upload your first PDF</h2>
      <p className="text-sm text-muted-foreground">
        Ask questions and get answers with page references.
      </p>
      {action}
    </div>
  );
}
