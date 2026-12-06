import { Loader2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { DocumentListItem } from "@/lib/documents";
import { cn } from "cn";

// FRD §3.6: Uploading (blue), Processing (amber, spinner), Ready (green), Failed (red).
const STYLES: Record<
  DocumentListItem["status"],
  { label: string; className: string }
> = {
  uploading: {
    label: "Uploading",
    className: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  },
  processing: {
    label: "Processing",
    className: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  ready: {
    label: "Ready",
    className: "bg-green-500/15 text-green-800 dark:text-green-300",
  },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive" },
};

export function StatusBadge({ item }: { item: DocumentListItem }) {
  const { label, className } = STYLES[item.status];
  return (
    <Badge variant="secondary" className={cn("shrink-0", className)}>
      {item.status === "processing" && (
        <Loader2Icon aria-hidden className="animate-spin" />
      )}
      {item.status === "uploading" ? `${label} ${item.progress}%` : label}
    </Badge>
  );
}
