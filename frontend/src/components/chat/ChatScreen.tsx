"use client";

import { useParams } from "next/navigation";

import { ChatView } from "@/components/chat/ChatView";

// Keyed by id: switching PDFs starts a fresh chat state (and stops a running stream).
export function ChatScreen() {
  const { id } = useParams<{ id: string }>();
  return <ChatView key={id} documentId={id} />;
}
