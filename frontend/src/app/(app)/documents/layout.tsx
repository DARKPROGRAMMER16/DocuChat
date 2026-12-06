import { Suspense, type ReactNode } from "react";

import { DocumentListSkeleton } from "@/components/documents/DocumentListSkeleton";
import { DocumentsShell } from "@/components/documents/DocumentsShell";

// The shell reads the route (which pane to show on mobile), so it sits in Suspense
// (cacheComponents). Its data is fetched in the browser, so the fallback is the loading state.
export default function DocumentsLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="w-full p-4 lg:w-80 lg:border-r">
          <DocumentListSkeleton />
        </div>
      }
    >
      <DocumentsShell>{children}</DocumentsShell>
    </Suspense>
  );
}
