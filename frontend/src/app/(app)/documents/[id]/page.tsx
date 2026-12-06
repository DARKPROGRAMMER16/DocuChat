import { Suspense } from "react";

import { DocumentPlaceholder } from "@/components/chat/DocumentPlaceholder";

// The chat screen comes with TRD §14 task 2.4; until then the route exists so list items,
// "open after upload" and the selected highlight work.
export default function DocumentPage() {
  return (
    <Suspense>
      <DocumentPlaceholder />
    </Suspense>
  );
}
