"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { queryKeys } from "@/hooks/queryKeys";
import { api } from "@/lib/api";
import type { DocumentListItem } from "@/lib/documents";

export const RENAMED_MESSAGE = "Renamed"; // FRD §7 success toasts
export const DELETED_MESSAGE = "PDF deleted";
export const CHAT_CLEARED_MESSAGE = "Chat cleared";

function toastError(error: Error) {
  toast.error(error.message);
}

export function useRenameDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      api.renameDocument(id, title),
    onSuccess: (updated) => {
      queryClient.setQueryData<DocumentListItem[]>(
        queryKeys.documents,
        (items) =>
          items?.map((item) => (item.id === updated.id ? updated : item)),
      );
      queryClient.setQueryData(queryKeys.document(updated.id), updated);
      toast.success(RENAMED_MESSAGE);
    },
    onError: toastError,
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteDocument(id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<DocumentListItem[]>(
        queryKeys.documents,
        (items) => items?.filter((item) => item.id !== id),
      );
      queryClient.removeQueries({ queryKey: queryKeys.document(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.usage });
      toast.success(DELETED_MESSAGE);
    },
    onError: toastError,
  });
}

/**
 * FR-20: open the signed URL in a new tab. The caller opens the tab inside the click handler
 * (Safari blocks window.open after an await) and passes it in; this fills it in.
 */
export function useOpenDocumentFile() {
  return useMutation({
    mutationFn: async ({ id, tab }: { id: string; tab: Window | null }) => {
      try {
        const { url } = await api.getDocumentFileUrl(id);
        if (tab) {
          tab.opener = null;
          tab.location.href = url;
        } else {
          window.location.assign(url);
        }
      } catch (error) {
        tab?.close();
        throw error;
      }
    },
    onError: toastError,
  });
}

/** FR-43: delete every message of the PDF; the welcome state shows again. */
export function useClearChat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.clearMessages(id),
    onSuccess: (_, id) => {
      queryClient.setQueryData(queryKeys.messages(id), {
        pages: [{ items: [], has_more: false }],
        pageParams: [null],
      });
      toast.success(CHAT_CLEARED_MESSAGE);
    },
    onError: toastError,
  });
}
