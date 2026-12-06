"use client";

import { ArrowLeftIcon, EllipsisVerticalIcon } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/documents/StatusBadge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useOpenDocumentFile } from "@/hooks/useDocumentActions";
import { DOCUMENTS_PATH } from "@/lib/documents";
import type { DocumentOut } from "@/types/api";

export type ChatDialog = "rename" | "clear" | "delete";

type ChatHeaderProps = {
  document: DocumentOut;
  canClear: boolean;
  onOpenDialog: (dialog: ChatDialog) => void;
};

// FRD §3.7 header: back (mobile), title, page count, menu (Open PDF, Rename, Clear chat,
// Delete PDF).
export function ChatHeader({
  document,
  canClear,
  onOpenDialog,
}: ChatHeaderProps) {
  const openFile = useOpenDocumentFile();
  const pages = `${document.page_count} ${document.page_count === 1 ? "page" : "pages"}`;

  return (
    <header className="flex min-h-14 shrink-0 items-center gap-2 border-b px-2 lg:px-4">
      <Link
        href={DOCUMENTS_PATH}
        aria-label="Back to my PDFs"
        className="flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-muted lg:hidden"
      >
        <ArrowLeftIcon aria-hidden className="size-5" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="truncate font-semibold">{document.title}</h1>
        <p className="text-xs text-muted-foreground">
          {document.status === "ready" ? (
            pages
          ) : (
            <StatusBadge item={document} />
          )}
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="PDF actions"
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <EllipsisVerticalIcon aria-hidden className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {document.status !== "failed" && (
            <DropdownMenuItem
              onClick={() =>
                openFile.mutate({
                  id: document.id,
                  tab: window.open("", "_blank"),
                })
              }
            >
              Open PDF
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => onOpenDialog("rename")}>
            Rename
          </DropdownMenuItem>
          {canClear && (
            <DropdownMenuItem onClick={() => onOpenDialog("clear")}>
              Clear chat
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => onOpenDialog("delete")}
          >
            Delete PDF
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
