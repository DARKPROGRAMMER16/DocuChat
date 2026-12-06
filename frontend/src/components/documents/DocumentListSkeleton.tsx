import { Skeleton } from "@/components/ui/skeleton";

const ROWS = 4; // FRD §3.6 loading state

export function DocumentListSkeleton() {
  return (
    <ul
      aria-label="Loading your PDFs"
      aria-busy
      className="flex flex-col gap-1"
    >
      {Array.from({ length: ROWS }, (_, index) => (
        <li key={index} className="flex min-h-14 items-center gap-3 px-3 py-2">
          <Skeleton className="size-5 shrink-0" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </li>
      ))}
    </ul>
  );
}
