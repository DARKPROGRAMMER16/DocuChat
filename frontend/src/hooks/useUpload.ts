"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";

import { queryKeys } from "@/hooks/queryKeys";
import { publicEnv } from "@/lib/env";
import {
  titleFromFileName,
  uploadProblem,
  type DocumentListItem,
  type UploadingDocument,
} from "@/lib/documents";
import { uploadDocument } from "@/lib/upload";
import type { DocumentOut, UsageOut } from "@/types/api";

// Temporary ids only need to be unique in this tab. Not crypto.randomUUID(): it exists only in
// secure contexts, and testing from a phone uses http://<LAN IP>.
let uploadCount = 0;

/**
 * FRD §4.3 upload flow: client pre-checks, a temporary "Uploading n%" item at the top of the
 * list, replaced by the real document on 202 or removed (with a toast) on error.
 * Resolves to the new document, or null if the upload didn't happen.
 */
export function useUpload() {
  const queryClient = useQueryClient();

  return useCallback(
    async (file: File): Promise<DocumentOut | null> => {
      const usage = queryClient.getQueryData<UsageOut>(queryKeys.usage);
      const documents =
        queryClient.getQueryData<DocumentListItem[]>(queryKeys.documents) ?? [];
      const problem = uploadProblem(file, {
        maxUploadMb: publicEnv.maxUploadMb,
        // Count what the list shows too, so two quick uploads can't both pass the check.
        documentsUsed: Math.max(usage?.documents_used ?? 0, documents.length),
        documentsLimit: usage?.documents_limit ?? Number.POSITIVE_INFINITY,
      });
      if (problem) {
        toast.error(problem);
        return null;
      }

      const temp: UploadingDocument = {
        id: `upload-${++uploadCount}`,
        title: titleFromFileName(file.name),
        status: "uploading",
        progress: 0,
        created_at: new Date().toISOString(),
      };
      const update = (
        change: (items: DocumentListItem[]) => DocumentListItem[],
      ) =>
        queryClient.setQueryData<DocumentListItem[]>(
          queryKeys.documents,
          (items) => change(items ?? []),
        );
      update((items) => [temp, ...items]);

      try {
        const document = await uploadDocument(file, {
          onProgress: (progress) =>
            update((items) =>
              items.map((item) =>
                item.id === temp.id ? { ...temp, progress } : item,
              ),
            ),
        });
        update((items) =>
          items.map((item) => (item.id === temp.id ? document : item)),
        );
        // Cancels a list refetch that started before the upload finished (it would drop the
        // new document) and fetches again, which also starts the processing poll.
        void queryClient.invalidateQueries({ queryKey: queryKeys.documents });
        void queryClient.invalidateQueries({ queryKey: queryKeys.usage });
        return document;
      } catch (error) {
        update((items) => items.filter((item) => item.id !== temp.id));
        toast.error(error instanceof Error ? error.message : String(error));
        return null;
      }
    },
    [queryClient],
  );
}
