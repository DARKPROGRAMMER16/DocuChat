import { Suspense } from "react";

import { ChatScreen } from "@/components/chat/ChatScreen";
import { ChatSkeleton } from "@/components/chat/ChatSkeleton";

// FRD §3.7. The screen reads the id from the URL, so it sits in Suspense (cacheComponents).
export default function DocumentPage() {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <ChatScreen />
    </Suspense>
  );
}
