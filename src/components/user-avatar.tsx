import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { avatarGradient, initials } from "@/lib/format";
import { readableOn } from "@/lib/covers";
import { cn } from "@/lib/utils";

export function UserAvatar({
  name,
  image,
  className,
  size = "default",
}: {
  name?: string | null;
  image?: string | null;
  className?: string;
  size?: "sm" | "default" | "lg";
}) {
  const sizeClass =
    size === "sm" ? "size-6 text-[11px]" : size === "lg" ? "size-10 text-sm" : "size-8 text-xs";

  return (
    <Avatar className={cn(sizeClass, "border border-white/10", className)}>
      {image ? <AvatarImage src={image} alt={name ?? "Member"} /> : null}
      <AvatarFallback
        className={cn(
          "bg-gradient-to-br font-semibold text-white",
          avatarGradient(name ?? "member"),
        )}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export function WorkspaceAvatar({
  name,
  color,
  className,
}: {
  name: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold shadow-inner ring-1 ring-white/15",
        className,
      )}
      style={{ backgroundColor: color, color: readableOn(color) }}
    >
      {initials(name).slice(0, 1)}
    </span>
  );
}
