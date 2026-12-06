import Link from "next/link";
import type { ReactNode } from "react";

import { ServerWarmUp } from "@/components/layout/ServerWarmUp";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Link
        href="/"
        className="flex min-h-11 items-center text-lg font-semibold tracking-tight"
      >
        DocuChat
      </Link>
      {children}
      <ServerWarmUp />
    </main>
  );
}
