"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import { useState } from "react";

import { DeleteDialog } from "@/components/documents/DeleteDialog";
import { RenameDialog } from "@/components/documents/RenameDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useOpenDocumentFile } from "@/hooks/useDocumentActions";
import type { DocumentOut } from "@/types/api";

// FRD §3.6 three-dot menu: Rename, Open PDF (not for failed PDFs), Delete.
export function DocumentMenu({ document }: { document: DocumentOut }) {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const openFile = useOpenDocumentFile();
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Actions for ${document.title}`}
          className="mr-1 flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <EllipsisVerticalIcon aria-hidden className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onClick={() => setDialog("rename")}>
            Rename
          </DropdownMenuItem>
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
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDialog("delete")}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <RenameDialog
        document={document}
        open={dialog === "rename"}
        onOpenChange={closeDialog}
      />
      <DeleteDialog
        document={document}
        open={dialog === "delete"}
        onOpenChange={closeDialog}
      />
    </>
  );
}
