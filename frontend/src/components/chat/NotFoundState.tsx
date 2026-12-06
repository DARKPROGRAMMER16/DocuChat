import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { DOCUMENTS_PATH } from "@/lib/documents";

export const NOT_FOUND_TEXT = "This PDF doesn't exist or was deleted."; // FRD §7 NOT_FOUND

export function NotFoundState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <p>{NOT_FOUND_TEXT}</p>
      <Link
        href={DOCUMENTS_PATH}
        className={buttonVariants({ variant: "outline" })}
      >
        Back to my PDFs
      </Link>
    </div>
  );
}
