import { cn } from "@/lib/utils";

/**
 * Small decorative circle that shows a label's color in selectors and flow
 * nodes. Option text carries the accessible label, so the dot stays hidden
 * from assistive technology.
 */
export function LabelColorDot({
  color,
  hollow = false,
  className,
}: {
  color?: string | null;
  hollow?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-label-dot=""
      data-label-color={hollow ? "none" : (color ?? "muted")}
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full",
        hollow
          ? "border border-dashed border-muted-foreground/60 bg-transparent"
          : "ring-1 ring-black/10 ring-inset dark:ring-white/20",
        className,
      )}
      style={
        hollow
          ? undefined
          : { backgroundColor: color ?? "var(--muted-foreground)" }
      }
    />
  );
}
