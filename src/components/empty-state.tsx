import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  action,
  hint,
  className,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "w-full max-w-3xl rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center",
        className,
      )}
    >
      <p className="text-base font-semibold tracking-tight">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action ? (
        <div className="mt-5 flex justify-center">{action}</div>
      ) : null}
      {hint ? (
        <p className="mt-3 text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
