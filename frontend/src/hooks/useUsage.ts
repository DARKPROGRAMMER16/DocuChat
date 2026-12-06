"use client";

import { useQuery } from "@tanstack/react-query";

import { queryKeys } from "@/hooks/queryKeys";
import { api } from "@/lib/api";

/** FR-50: refreshed after uploads, deletes (and, from task 2.4, each answer) by invalidation. */
export function useUsage() {
  return useQuery({ queryKey: queryKeys.usage, queryFn: api.getUsage });
}
