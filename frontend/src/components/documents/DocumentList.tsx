"use client";

import { RefreshCwIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { DocumentItem } from "@/components/documents/DocumentItem";
import { DocumentListSkeleton } from "@/components/documents/DocumentListSkeleton";
import { DocumentsEmptyState } from "@/components/documents/DocumentsEmptyState";
import { UploadButton } from "@/components/documents/UploadButton";
import { UploadDropzone } from "@/components/documents/UploadDropzone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDocuments } from "@/hooks/useDocuments";
import { useUpload } from "@/hooks/useUpload";
import { useUsage } from "@/hooks/useUsage";
import { docLimitMessage, documentPath, filterByTitle } from "@/lib/documents";
import { publicEnv } from "@/lib/env";
import { focusListHeadingIfRequested } from "@/lib/listHeadingFocus";

// Below this width the list and the chat are separate screens (FRD §3.6).
const SINGLE_PANE_QUERY = "(max-width: 1023.98px)";

// FRD §3.6 list pane: title + upload, search, drop zone, items and their states.
export function DocumentList() {
  const router = useRouter();
  const pathname = usePathname();
  const documents = useDocuments();
  const usage = useUsage();
  const upload = useUpload();
  const [query, setQuery] = useState("");
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // After deleting the open PDF on mobile, the list shows again once the app is back on
  // /documents; take the pending focus request then (FR-62, lib/listHeadingFocus.ts).
  useEffect(() => {
    focusListHeadingIfRequested(headingRef.current);
  }, [pathname]);

  const items = documents.data ?? [];
  const visible = filterByTitle(items, query);
  const atLimit = usage.data
    ? usage.data.documents_used >= usage.data.documents_limit
    : false;

  // FRD §4.3: after an upload on mobile, or from the empty state, open the new PDF.
  async function uploadFile(file: File) {
    const wasEmpty = items.length === 0;
    const document = await upload(file);
    if (
      document &&
      (wasEmpty || window.matchMedia(SINGLE_PANE_QUERY).matches)
    ) {
      router.push(documentPath(document.id));
    }
  }

  const uploadButton = <UploadButton onFile={uploadFile} />;

  return (
    <section
      aria-labelledby={titleId}
      className="flex min-h-0 flex-1 flex-col gap-3 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        {/* Focusable from script only: the landing spot after a delete (FR-62). */}
        <h1
          ref={headingRef}
          id={titleId}
          data-document-list-heading=""
          tabIndex={-1}
          className="text-xl font-semibold tracking-tight outline-none"
        >
          My PDFs
        </h1>
        {uploadButton}
      </div>

      <Input
        type="search"
        aria-label="Search by name"
        placeholder="Search by name"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <div className="hidden lg:block">
        {atLimit && usage.data ? (
          <p className="rounded-lg border border-dashed px-3 py-3 text-xs text-muted-foreground">
            {docLimitMessage(usage.data.documents_limit)}
          </p>
        ) : (
          <UploadDropzone
            onFile={uploadFile}
            maxUploadMb={publicEnv.maxUploadMb}
            maxPages={publicEnv.maxPages}
          />
        )}
      </div>

      <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
        {documents.isPending ? (
          <DocumentListSkeleton />
        ) : documents.isError && items.length === 0 ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 py-10 text-center text-sm"
          >
            <p>{documents.error.message}</p>
            <Button variant="outline" onClick={() => void documents.refetch()}>
              <RefreshCwIcon aria-hidden />
              Retry
            </Button>
          </div>
        ) : items.length === 0 ? (
          <DocumentsEmptyState action={uploadButton} />
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No PDFs match &quot;{query.trim()}&quot;.
          </p>
        ) : (
          <ul aria-label="Your PDFs" className="flex flex-col gap-1">
            {visible.map((item) => (
              <DocumentItem
                key={item.id}
                item={item}
                selected={pathname === documentPath(item.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
