"use client";

import { FileTextIcon } from "lucide-react";
import Link from "next/link";

import { DocumentMenu } from "@/components/documents/DocumentMenu";
import { StatusBadge } from "@/components/documents/StatusBadge";
import { Progress } from "@/components/ui/progress";
import {
  documentMeta,
  documentPath,
  isUploading,
  type DocumentListItem,
} from "@/lib/documents";
import { cn } from "cn";

type DocumentItemProps = { item: DocumentListItem; selected: boolean };

// FRD §3.6 list item: icon, title, meta line, status badge and a three-dot menu.
export function DocumentItem({ item, selected }: DocumentItemProps) {
  const body = (
    <>
      <FileTextIcon
        aria-hidden
        className="size-5 shrink-0 text-muted-foreground"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium">{item.title}</span>
        <span className="truncate text-xs text-muted-foreground">
          {documentMeta(item)}
        </span>
        {isUploading(item) && (
          <Progress
            value={item.progress}
            aria-label={`Uploading ${item.title}`}
          />
        )}
      </span>
      <StatusBadge item={item} />
    </>
  );
  const rowClass =
    "flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2";

  return (
    <li
      className={cn(
        "group flex items-center rounded-lg hover:bg-muted",
        selected && "bg-muted",
      )}
    >
      {isUploading(item) ? (
        // Not openable yet: it has no server id until the upload finishes.
        <div className={rowClass}>{body}</div>
      ) : (
        <>
          <Link
            href={documentPath(item.id)}
            aria-current={selected ? "page" : undefined}
            className={cn(
              rowClass,
              "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            )}
          >
            {body}
          </Link>
          <DocumentMenu document={item} />
        </>
      )}
    </li>
  );
}
