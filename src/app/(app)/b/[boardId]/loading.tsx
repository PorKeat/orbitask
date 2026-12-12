import { Skeleton } from "@/components/ui/skeleton";

export default function BoardLoading() {
  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-transparent">
      <div className="shrink-0 border-b border-border bg-muted/40 px-4 py-3">
        <Skeleton className="h-2.5 w-40" />
        <Skeleton className="mt-2 h-6 w-56" />
      </div>
      <div className="flex flex-1 gap-3 overflow-hidden bg-muted/25 p-3 sm:p-4">
        {Array.from({ length: 3 }).map((_, listIndex) => (
          <div
            key={listIndex}
            className="w-[286px] shrink-0 space-y-2 rounded-xl border border-border bg-card p-2"
          >
            <Skeleton className="h-4 w-28" />
            {Array.from({ length: 2 }).map((_, cardIndex) => (
              <Skeleton
                key={cardIndex}
                className="h-20 w-full rounded-xl"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
