"use client";

import { UploadIcon } from "lucide-react";
import { useRef, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button";
import { PDF_ACCEPT } from "@/lib/documents";

type UploadButtonProps = {
  onFile: (file: File) => void;
  disabled?: boolean;
};

// FRD §3.6: icon + text; icon only under 380 px. One file per upload (FRD §4.3).
export function UploadButton({ onFile, disabled = false }: UploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so picking the same file again still fires
    if (file) onFile(file);
  }

  return (
    <>
      <Button
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        aria-label="Upload PDF"
        // FR-61: icon-only under 380 px, still 44 px wide.
        className="min-w-11"
      >
        <UploadIcon aria-hidden />
        <span className="hidden min-[380px]:inline">Upload PDF</span>
      </Button>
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
