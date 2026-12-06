"use client";

import {
  useInfiniteQuery,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";

import { queryKeys } from "@/hooks/queryKeys";
import { api } from "@/lib/api";
import type { MessageListOut, MessageOut } from "@/types/api";

type MessagePages = InfiniteData<MessageListOut, string | null>;

/**
 * FR-42: newest 50 first, older pages with `before` = oldest loaded id. Not refetched on
 * focus: a refetch during a stream would show the saved question twice (it is also in the
 * stream's draft). New messages are written into the cache by useChatStream instead.
 */
export function useMessages(documentId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: queryKeys.messages(documentId),
    queryFn: ({ pageParam, signal }) =>
      api.listMessages(documentId, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) =>
      last.has_more ? (last.items[0]?.id ?? null) : null,
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });
}

function editNewestPage(
  queryClient: QueryClient,
  documentId: string,
  edit: (items: MessageOut[]) => MessageOut[],
) {
  queryClient.setQueryData<MessagePages>(
    queryKeys.messages(documentId),
    (data) => {
      if (!data || data.pages.length === 0) {
        return {
          pages: [{ items: edit([]), has_more: false }],
          pageParams: [null],
        };
      }
      const [newest, ...older] = data.pages;
      return {
        ...data,
        pages: [{ ...newest!, items: edit(newest!.items) }, ...older],
      };
    },
  );
}

export function appendMessages(
  queryClient: QueryClient,
  documentId: string,
  messages: MessageOut[],
) {
  editNewestPage(queryClient, documentId, (items) => [...items, ...messages]);
}

export function removeMessage(
  queryClient: QueryClient,
  documentId: string,
  id: string,
) {
  queryClient.setQueryData<MessagePages>(
    queryKeys.messages(documentId),
    (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.filter((item) => item.id !== id),
            })),
          }
        : data,
  );
}
