"use client";

import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { StatusBadge } from "@/components/documents/StatusBadge";
import { useDocuments } from "@/hooks/useDocuments";
import { DOCUMENTS_PATH } from "@/lib/documents";

// TODO(task 2.4): replace with ChatView; this only shows which PDF is open and its status.
export function DocumentPlaceholder() {
  const { id } = useParams<{ id: string }>();
  const { data, isPending } = useDocuments();
  const document = data?.find((item) => item.id === id);

  return (
    <main className="flex flex-1 flex-col gap-4 p-4">
      <Link
        href={DOCUMENTS_PATH}
        className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground lg:hidden"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        My PDFs
      </Link>
      {isPending ? null : document ? (
        <div className="flex items-center gap-3">
          <h1 className="truncate text-xl font-semibold">{document.title}</h1>
          <StatusBadge item={document} />
        </div>
      ) : (
        <p>This PDF doesn&apos;t exist or was deleted.</p>
      )}
    </main>
  );
}
