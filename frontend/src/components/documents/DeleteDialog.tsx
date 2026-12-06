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
import { documentPath, DOCUMENTS_PATH } from "@/lib/documents";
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

  function confirm() {
    remove.mutate(document.id, {
      onSuccess: () => {
        onOpenChange(false);
        if (pathname === documentPath(document.id))
          router.replace(DOCUMENTS_PATH);
      },
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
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
