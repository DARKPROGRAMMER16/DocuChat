import { MessagesSquareIcon } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "My PDFs · DocuChat" };

// FRD §3.6 desktop right pane before a PDF is chosen. On mobile, DocumentsShell shows the
// list instead of this pane.
export default function DocumentsPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
      <MessagesSquareIcon aria-hidden className="size-10" />
      <p>Select a PDF to start chatting, or upload a new one.</p>
    </div>
  );
}
