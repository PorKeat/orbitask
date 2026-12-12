import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex items-baseline leading-none font-bold tracking-[-0.035em]",
        className,
      )}
    >
      <span>Orb</span>
      <span className="relative inline-block">
        i
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          className="absolute -top-[0.52em] left-1/2 h-[0.48em] w-[0.48em] -translate-x-1/2 fill-brand-violet"
        >
          <path d="M12 1.8C12.9 8.1 15.9 11.1 22.2 12 15.9 12.9 12.9 15.9 12 22.2 11.1 15.9 8.1 12.9 1.8 12 8.1 11.1 11.1 8.1 12 1.8Z" />
        </svg>
      </span>
      <span>task</span>
    </span>
  );
}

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
  const markHeight = size === "lg" ? 44 : size === "sm" ? 28 : 32;
  const markClass =
    size === "lg"
      ? "h-11 w-auto"
      : size === "sm"
        ? "h-7 w-auto"
        : "h-8 w-auto";
  const textClass =
    size === "lg"
      ? "text-[22px]"
      : size === "sm"
        ? "text-[16px]"
        : "text-[18px]";

  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
      aria-label="Orbitask home"
    >
      <Image
        src="/brand/orbitask-mark.svg"
        alt=""
        width={markHeight}
        height={markHeight}
        unoptimized
        className={cn(
          "shrink-0 transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-[1.04]",
          markClass,
        )}
      />
      {!compact && (
        <Wordmark
          className={cn(
            textClass,
            "text-foreground",
            compactOnMobile && "hidden sm:flex",
          )}
        />
      )}
    </Link>
  );
}
