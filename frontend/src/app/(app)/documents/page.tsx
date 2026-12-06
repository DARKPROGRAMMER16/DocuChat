import type { Metadata } from "next";

export const metadata: Metadata = { title: "My PDFs · DocuChat" };

// Placeholder until the document list (TRD §14 task 2.3).
export default function DocumentsPage() {
  return (
    <main className="flex flex-1 flex-col gap-2 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">My PDFs</h1>
      <p className="text-muted-foreground">Your PDFs will appear here.</p>
    </main>
  );
}
