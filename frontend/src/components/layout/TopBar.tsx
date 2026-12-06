import Link from "next/link";
import { Suspense } from "react";

import { CurrentUserMenu } from "@/components/layout/CurrentUserMenu";
import { Skeleton } from "@/components/ui/skeleton";
import { HOME_PATH } from "@/lib/auth/routes";

// FRD §3.5 top bar. The usage indicator joins it in task 2.3.
export function TopBar() {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b px-4">
      <Link href={HOME_PATH} className="text-lg font-semibold tracking-tight">
        DocuChat
      </Link>
      <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
        <CurrentUserMenu />
      </Suspense>
    </header>
  );
}
