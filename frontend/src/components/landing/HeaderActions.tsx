import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { DOCUMENTS_PATH, LOGIN_PATH, SIGNUP_PATH } from "@/lib/auth/routes";

// FRD §3.1 header: "Log in" + "Get started" for guests, one "Go to my PDFs" when logged in.
export function HeaderActions({ loggedIn }: { loggedIn: boolean }) {
  if (loggedIn) {
    return (
      <Link href={DOCUMENTS_PATH} className={buttonVariants()}>
        Go to my PDFs
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Link href={LOGIN_PATH} className={buttonVariants({ variant: "ghost" })}>
        Log in
      </Link>
      <Link href={SIGNUP_PATH} className={buttonVariants()}>
        Get started
      </Link>
    </div>
  );
}
