import { Skeleton } from "@/components/ui/skeleton";

export function ChatSkeleton() {
  return (
    <div
      aria-busy
      aria-label="Loading chat"
      className="flex flex-1 flex-col gap-4 p-4"
    >
      <Skeleton className="ml-auto h-10 w-2/3" />
      <Skeleton className="h-24 w-3/4" />
      <Skeleton className="ml-auto h-10 w-1/2" />
    </div>
  );
}
