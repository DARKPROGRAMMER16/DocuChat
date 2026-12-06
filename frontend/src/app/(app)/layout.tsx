import type { ReactNode } from "react";

import { TopBar } from "@/components/layout/TopBar";
import { WakingBanner } from "@/components/layout/WakingBanner";

// App shell for protected pages (FRD §3.5); proxy.ts keeps guests out.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <TopBar />
      <WakingBanner />
      <div className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]">
        {children}
      </div>
    </div>
  );
}
