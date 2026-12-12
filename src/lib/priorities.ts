export const PRIORITY_OPTIONS = [
  {
    value: "NONE",
    label: "No priority",
    dot: "bg-muted-foreground/40",
    chip: "border-border bg-muted/40 text-muted-foreground",
  },
  {
    value: "LOW",
    label: "Low",
    dot: "bg-emerald-500",
    chip: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  {
    value: "MEDIUM",
    label: "Medium",
    dot: "bg-amber-500",
    chip: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  {
    value: "HIGH",
    label: "High",
    dot: "bg-orange-500",
    chip: "border-orange-500/25 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  },
  {
    value: "URGENT",
    label: "Urgent",
    dot: "bg-rose-500",
    chip: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
] as const;

export function priorityMeta(value: string) {
  return (
    PRIORITY_OPTIONS.find((priority) => priority.value === value) ??
    PRIORITY_OPTIONS[0]
  );
}
