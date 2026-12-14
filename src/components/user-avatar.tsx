import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { avatarGradient, initials } from "@/lib/format";
import { readableOn } from "@/lib/covers";
import { cn } from "@/lib/utils";

export function UserAvatar({
  name,
  image,
  className,
  size = "default",
  online,
  textClassName,
}: {
  name?: string | null;
  image?: string | null;
  className?: string;
  size?: "xs" | "sm" | "default" | "lg";
  online?: boolean;
  textClassName?: string;
}) {
  const sizeClass = {
    xs: "size-5",
    sm: "size-6",
    default: "size-8",
    lg: "size-10",
  }[size];
  const textClass = {
    xs: "text-[8px]",
    sm: "text-[10px]",
    default: "text-xs",
    lg: "text-sm",
  }[size];

  return (
    <Avatar
      size="default"
      className={cn(sizeClass, "select-none", className)}
    >
      {image ? <AvatarImage src={image} alt={name ?? "Member"} /> : null}
      <AvatarFallback
        className={cn(
          "bg-gradient-to-br font-semibold tracking-tight text-white",
          avatarGradient(name ?? "member"),
          textClass,
          textClassName,
        )}
      >
        {initials(name)}
      </AvatarFallback>
      {typeof online === "boolean" ? (
        <AvatarBadge
          aria-hidden="true"
          className={cn(
            "border-0",
            online
              ? "bg-emerald-500"
              : "bg-slate-400 dark:bg-slate-500",
          )}
        />
      ) : null}
    </Avatar>
  );
}

export function WorkspaceAvatar({
  name,
  color,
  image,
  className,
}: {
  name: string;
  color: string;
  image?: string | null;
  className?: string;
}) {
  return (
    <span
      data-slot="workspace-avatar"
      className={cn(
        "relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg text-xs font-bold ring-1",
        image
          ? "bg-white shadow-none ring-black/5"
          : "shadow-inner ring-white/15",
        className,
      )}
      style={
        image
          ? {
              backgroundImage: `url("${image}")`,
              backgroundSize: "contain",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "center",
            }
          : { backgroundColor: color, color: readableOn(color) }
      }
      aria-hidden={image ? true : undefined}
    >
      {image ? null : initials(name).slice(0, 1)}
    </span>
  );
}
