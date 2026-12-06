"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

import { DocumentList } from "@/components/documents/DocumentList";
import { cn } from "cn";

/**
 * FRD §3.6 / TRD §11: list and chat side by side from 1024 px; below that, the list is the
 * /documents screen and the chat is the /documents/[id] screen. The list is mounted once
 * and only its layout changes, so it hydrates once and shares one fetch.
 */
export function DocumentsShell({ children }: { children: ReactNode }) {
  // null on /documents, the PDF id on /documents/[id].
  const onListPage = useSelectedLayoutSegment() === null;

  return (
    <div className="flex min-h-0 flex-1">
      <aside
        className={cn(
          "min-h-0 flex-col lg:flex lg:w-80 lg:shrink-0 lg:border-r",
          onListPage ? "flex w-full" : "hidden",
        )}
      >
        <DocumentList />
      </aside>
      <div
        className={cn(
          "min-w-0 flex-1 flex-col lg:flex",
          onListPage ? "hidden" : "flex",
        )}
      >
        {children}
      </div>
    </div>
  );
}
