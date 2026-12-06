"use client";

import { useUsage } from "@/hooks/useUsage";
import { usageSummary } from "@/lib/documents";

// FRD §3.5: "3/10 PDFs · 12/50 questions today". Shows nothing until loaded or on error.
export function UsageIndicator({ className }: { className?: string }) {
  const { data } = useUsage();
  if (!data) return null;
  return <p className={className}>{usageSummary(data)}</p>;
}
