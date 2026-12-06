"use client";

import { usePathname, useRouter } from "next/navigation";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useDeleteDocument } from "@/hooks/useDocumentActions";
import {
  documentPath,
  DOCUMENTS_PATH,
  LIST_HEADING_SELECTOR,
} from "@/lib/documents";
import {
  focusListHeadingIfRequested,
  requestListHeadingFocus,
} from "@/lib/listHeadingFocus";
import type { DocumentOut } from "@/types/api";

type DeleteDialogProps = {
  document: DocumentOut;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// FRD §3.6 delete dialog; if the deleted PDF was open, go back to the list.
export function DeleteDialog({
  document,
  open,
  onOpenChange,
}: DeleteDialogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const remove = useDeleteDocument();
  // The menu button that opened this dialog is deleted with the PDF (FR-62): focus the list
  // heading now if it is shown, or let the list do it once navigation shows it (mobile).
  const finalFocus = () =>
    !focusListHeadingIfRequested(
      window.document.querySelector<HTMLElement>(LIST_HEADING_SELECTOR),
    );

  function confirm() {
    remove.mutate(document.id, {
      onSuccess: () => {
        requestListHeadingFocus();
        onOpenChange(false);
        if (pathname === documentPath(document.id))
          router.replace(DOCUMENTS_PATH);
      },
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{`Delete "${document.title}"?`}</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes the PDF and its chat history. This
            can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={confirm}
            disabled={remove.isPending}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
