import { ArrowUpRight } from "lucide-react";

import type { BoardTemplate } from "@/lib/templates";

export function TemplatePreview({ template }: { template: BoardTemplate }) {
  return (
    <div
      className="relative h-32 overflow-hidden rounded-t-lg p-4"
      style={{ background: template.gradient }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(255,255,255,0.25),transparent_45%)]" />
      <div className="relative flex h-full w-[78%] gap-1.5 rounded-lg bg-white p-2 ring-1 ring-black/10">
        {template.lists.slice(0, 3).map((list, index) => (
          <div key={list} className="flex-1 space-y-1">
            <div className="h-1.5 w-7 rounded-full bg-slate-300" />
            <div className="rounded-sm border border-slate-200 bg-white p-1">
              <div className="h-1 w-full rounded-full bg-slate-300" />
              <div className="mt-1 h-1 w-2/3 rounded-full bg-slate-200" />
            </div>
            {index < 2 && (
              <div className="rounded-sm border border-slate-200 bg-white p-1">
                <div className="h-1 w-3/4 rounded-full bg-slate-200" />
              </div>
            )}
          </div>
        ))}
      </div>
      <span className="absolute right-3 bottom-3 grid size-7 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/20 transition-colors group-hover:bg-white/25">
        <ArrowUpRight className="size-3.5" />
      </span>
    </div>
  );
}
