"use client";

import { cn } from "cn";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * A message that replaces a form. Takes focus when it appears, so keyboard and screen-reader
 * users aren't left on a button that no longer exists (FR-62). Focus is what announces it, so
 * it has no role="status" (that would read it twice).
 */
export function FocusedStatus({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div ref={ref} tabIndex={-1} className={cn("outline-none", className)}>
      {children}
    </div>
  );
}
