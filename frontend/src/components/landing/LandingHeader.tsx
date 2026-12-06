import Link from "next/link";
import { Suspense } from "react";

import { CurrentHeaderActions } from "@/components/landing/CurrentHeaderActions";
import { Skeleton } from "@/components/ui/skeleton";
import { LANDING_PATH } from "@/lib/auth/routes";

export function LandingHeader() {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 px-4 sm:px-6">
      <Link
        href={LANDING_PATH}
        className="flex min-h-11 items-center text-lg font-semibold tracking-tight"
      >
        DocuChat
      </Link>
      {/* Same size as the guest buttons, so nothing jumps when the session is read. */}
      <Suspense fallback={<Skeleton className="h-11 w-44 lg:h-8" />}>
        <CurrentHeaderActions />
      </Suspense>
    </header>
  );
}
