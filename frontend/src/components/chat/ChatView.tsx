"use client";

import { useCallback, useState } from "react";

import { ChatEmptyState } from "@/components/chat/ChatEmptyState";
import { ChatHeader, type ChatDialog } from "@/components/chat/ChatHeader";
import { ChatInput } from "@/components/chat/ChatInput";
import { ChatSkeleton } from "@/components/chat/ChatSkeleton";
import { ClearChatDialog } from "@/components/chat/ClearChatDialog";
import { FailedState } from "@/components/chat/FailedState";
import { LoadError } from "@/components/chat/LoadError";
import { MessageList } from "@/components/chat/MessageList";
import { NotFoundState } from "@/components/chat/NotFoundState";
import { ProcessingState } from "@/components/chat/ProcessingState";
import { DeleteDialog } from "@/components/documents/DeleteDialog";
import { RenameDialog } from "@/components/documents/RenameDialog";
import { useChatStream } from "@/hooks/useChatStream";
import { useDocuments } from "@/hooks/useDocuments";
import { useMessages } from "@/hooks/useMessages";
import { ApiError } from "@/lib/api";
import { flattenMessagePages } from "@/lib/chat";
import { isUploading } from "@/lib/documents";
import type { MessageOut } from "@/types/api";

const PROCESSING_PLACEHOLDER = "Available when processing finishes"; // FRD §3.7
const HTTP_NOT_FOUND = 404;

// FRD §3.7 chat screen. The document's status comes from the polled list (TRD §11), so the
// processing state turns into the chat on its own.
export function ChatView({ documentId }: { documentId: string }) {
  const documents = useDocuments();
  const listed = documents.data?.find((item) => item.id === documentId);
  const document = listed && !isUploading(listed) ? listed : undefined;
  const ready = document?.status === "ready";

  const messages = useMessages(documentId, ready);
  const chat = useChatStream(documentId);
  const [dialog, setDialog] = useState<ChatDialog | null>(null);
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null);
  };

  const { fetchNextPage } = messages;
  const loadOlder = useCallback(() => void fetchNextPage(), [fetchNextPage]);
  const { send } = chat;
  const retry = useCallback(
    (question: MessageOut, failedAnswer: MessageOut) =>
      void send(question.content, {
        retry: { questionId: question.id, failedAnswerId: failedAnswer.id },
      }),
    [send],
  );

  if (documents.isPending) return <ChatSkeleton />;
  if (documents.isError && !documents.data) {
    return (
      <LoadError
        message={documents.error.message}
        onRetry={() => void documents.refetch()}
      />
    );
  }
  const messagesNotFound =
    messages.error instanceof ApiError &&
    messages.error.status === HTTP_NOT_FOUND;
  if (!document || messagesNotFound) return <NotFoundState />;

  const history = flattenMessagePages(messages.data?.pages ?? []);
  const isEmpty = history.length === 0 && !chat.draft;

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <ChatHeader
        document={document}
        canClear={ready && !chat.isStreaming}
        onOpenDialog={setDialog}
      />

      {document.status === "processing" && <ProcessingState />}
      {document.status === "failed" && (
        <FailedState
          reason={document.error_message}
          onDelete={() => setDialog("delete")}
        />
      )}
      {ready &&
        (messages.isPending ? (
          <ChatSkeleton />
        ) : messages.isError && !messages.data ? (
          <LoadError
            message={messages.error.message}
            onRetry={() => void messages.refetch()}
          />
        ) : isEmpty ? (
          <ChatEmptyState
            title={document.title}
            disabled={chat.isStreaming}
            onAsk={(question) => void chat.send(question)}
          />
        ) : (
          <MessageList
            messages={history}
            draft={chat.draft}
            errorTexts={chat.errorTexts}
            hasOlder={messages.hasNextPage}
            loadingOlder={messages.isFetchingNextPage}
            onLoadOlder={loadOlder}
            onRetry={retry}
          />
        ))}

      {document.status !== "failed" && (
        <ChatInput
          onSend={chat.send}
          onStop={chat.stop}
          streaming={chat.isStreaming}
          disabled={!ready}
          placeholder={ready ? undefined : PROCESSING_PLACEHOLDER}
        />
      )}

      <RenameDialog
        document={document}
        open={dialog === "rename"}
        onOpenChange={closeDialog}
      />
      <ClearChatDialog
        documentId={document.id}
        open={dialog === "clear"}
        onOpenChange={closeDialog}
      />
      <DeleteDialog
        document={document}
        open={dialog === "delete"}
        onOpenChange={closeDialog}
      />
    </main>
  );
}
