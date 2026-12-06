"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { citationChips } from "@/lib/chat";
import type { Citation } from "@/types/api";

// FRD §3.7: "p. 4" chips, sorted and deduplicated; one passage panel open at a time.
export function CitationChips({
  citations,
}: {
  citations: readonly Citation[];
}) {
  const panelId = useId();
  const [openPage, setOpenPage] = useState<number | null>(null);
  const chips = citationChips(citations);
  if (chips.length === 0) return null;
  const open = chips.find((chip) => chip.page === openPage);

  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="Sources" className="flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <li key={chip.page}>
            <Button
              variant="outline"
              size="xs"
              aria-expanded={chip.page === openPage}
              aria-controls={chip.page === openPage ? panelId : undefined}
              aria-label={`Page ${chip.page} passage`}
              // FR-61: 32 px chip, 44 px touch target.
              className="relative h-8 rounded-full after:absolute after:-inset-1.5"
              onClick={() =>
                setOpenPage((page) => (page === chip.page ? null : chip.page))
              }
            >
              p. {chip.page}
            </Button>
          </li>
        ))}
      </ul>
      {open && (
        <figure
          id={panelId}
          className="rounded-lg border bg-muted/40 p-3 text-sm"
        >
          <figcaption className="mb-1 text-xs font-medium text-muted-foreground">
            Page {open.page}
          </figcaption>
          <blockquote className="italic">“{open.snippet}”</blockquote>
        </figure>
      )}
    </div>
  );
}
