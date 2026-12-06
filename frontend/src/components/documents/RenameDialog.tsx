"use client";

import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRenameDocument } from "@/hooks/useDocumentActions";
import { canSaveTitle, MAX_TITLE_CHARS } from "@/lib/documents";
import type { DocumentOut } from "@/types/api";

type RenameDialogProps = {
  document: DocumentOut;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// FRD §3.6 rename dialog: prefilled and selected; Enter saves, Escape cancels.
export function RenameDialog({
  document,
  open,
  onOpenChange,
}: RenameDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Remounted on every open, so the draft starts from the current title. */}
        {open && (
          <RenameForm document={document} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({
  document,
  onDone,
}: {
  document: DocumentOut;
  onDone: () => void;
}) {
  const inputId = useId();
  const [draft, setDraft] = useState(document.title);
  const rename = useRenameDocument();
  const canSave = canSaveTitle(draft, document.title) && !rename.isPending;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    rename.mutate(
      { id: document.id, title: draft.trim() },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Rename PDF</DialogTitle>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor={inputId}>Title</Label>
        <Input
          id={inputId}
          value={draft}
          // Room past the limit so an over-long title disables Save visibly (FRD §3.6)
          // instead of being cut off silently while typing.
          maxLength={MAX_TITLE_CHARS * 2}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          autoFocus
        />
      </div>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={!canSave}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
