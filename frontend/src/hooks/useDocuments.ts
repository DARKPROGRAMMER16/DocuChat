"use client";

import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { queryKeys } from "@/hooks/queryKeys";
import { api } from "@/lib/api";
import {
  isUploading,
  newlyReady,
  refetchInterval,
  type DocumentListItem,
} from "@/lib/documents";

export function readyToChatMessage(title: string): string {
  return `${title} is ready to chat`; // FRD §7 success toasts
}

export async function fetchDocuments(
  queryClient: QueryClient,
  signal: AbortSignal,
): Promise<DocumentListItem[]> {
  const { items } = await api.listDocuments(signal);
  // A cancelled run's result is thrown away, so it must not toast either.
  signal.throwIfAborted();
  const previous =
    queryClient.getQueryData<DocumentListItem[]>(queryKeys.documents) ?? [];
  // Uploads in flight exist only in this cache (TRD §11); a refetch must not drop them.
  const uploading = previous.filter(isUploading);
  const statuses = new Map(previous.map((item) => [item.id, item.status]));
  // In the query function, so each fetch toasts once however many components read the list.
  for (const document of newlyReady(statuses, items)) {
    toast.success(readyToChatMessage(document.title), {
      id: `ready-${document.id}`,
    });
  }
  return [...uploading, ...items];
}

/** The user's PDFs, newest first; polls while any is processing (TRD §11, FRD §4.3). */
export function useDocuments() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.documents,
    queryFn: ({ signal }) => fetchDocuments(queryClient, signal),
    refetchInterval: (query) => refetchInterval(query.state.data ?? []),
  });
}
