import Link from "next/link";
import { Suspense } from "react";

import { CurrentUserMenu } from "@/components/layout/CurrentUserMenu";
import { UsageIndicator } from "@/components/layout/UsageIndicator";
import { Skeleton } from "@/components/ui/skeleton";
import { HOME_PATH } from "@/lib/auth/routes";

// FRD §3.5 top bar: usage next to the avatar on desktop, inside its menu on mobile.
export function TopBar() {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b px-4">
      <Link
        href={HOME_PATH}
        className="flex min-h-11 items-center text-lg font-semibold tracking-tight"
      >
        DocuChat
      </Link>
      <div className="flex items-center gap-3">
        <UsageIndicator className="hidden text-sm text-muted-foreground lg:block" />
        <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
          <CurrentUserMenu />
        </Suspense>
      </div>
    </header>
  );
}
