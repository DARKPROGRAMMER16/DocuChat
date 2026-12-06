"use client";

import type { ReactElement } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatMessageTime } from "@/lib/chat";

// FRD §3.7: the time shows on hover as a tooltip, e.g. "5 Dec, 14:32".
export function MessageTime({
  iso,
  children,
}: {
  iso: string;
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>
        <time dateTime={iso}>{formatMessageTime(iso)}</time>
      </TooltipContent>
    </Tooltip>
  );
}
