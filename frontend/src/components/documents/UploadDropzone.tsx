"use client";

import { FileUpIcon } from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";

import { PDF_ACCEPT } from "@/lib/documents";
import { cn } from "cn";

type UploadDropzoneProps = {
  onFile: (file: File) => void;
  maxUploadMb: number;
  maxPages: number;
};

// FRD §3.6 compact drop zone (desktop only; the parent hides it on small screens).
export function UploadDropzone({
  onFile,
  maxUploadMb,
  maxPages,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function drop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onFile(file);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={cn(
          "flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-left text-xs text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          dragging && "border-primary bg-muted",
        )}
      >
        <FileUpIcon aria-hidden className="size-4 shrink-0" />
        <span>
          Drag a PDF here or click to browse · max {maxUploadMb} MB, {maxPages}{" "}
          pages
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={PDF_ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={pick}
      />
    </>
  );
}
