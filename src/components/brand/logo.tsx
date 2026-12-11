import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

export function Logo({
  href = "/",
  compact = false,
  compactOnMobile = false,
  size = "md",
  className,
}: {
  href?: string;
  compact?: boolean;
  compactOnMobile?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const markHeight = size === "lg" ? 40 : size === "sm" ? 26 : 30;
  const markWidth = Math.round((markHeight * 1831) / 1605);
  const markClass =
    size === "lg"
      ? "h-10 w-auto"
      : size === "sm"
        ? "h-[26px] w-auto"
        : "h-[30px] w-auto";
  const textClass =
    size === "lg" ? "text-[20px]" : size === "sm" ? "text-[15px]" : "text-[16px]";

  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
      aria-label="TaskFlow home"
    >
      <Image
        src="/brand/taskflow-mark.svg"
        alt=""
        width={markWidth}
        height={markHeight}
        unoptimized
        className={cn(
          "shrink-0 transition-transform duration-200 group-hover:scale-[1.03]",
          markClass,
        )}
      />
      {!compact && (
        <span
          className={cn(
            "flex items-baseline leading-none tracking-tight",
            textClass,
            compactOnMobile && "hidden sm:flex",
          )}
        >
          <span className="font-bold text-foreground">Task</span>
          <span className="brand-flow font-bold">Flow</span>
        </span>
      )}
    </Link>
  );
}
