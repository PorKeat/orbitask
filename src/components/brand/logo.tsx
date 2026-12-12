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
  const markHeight = size === "lg" ? 48 : size === "sm" ? 28 : 34;
  const markClass =
    size === "lg"
      ? "h-12 w-auto"
      : size === "sm"
        ? "h-7 w-auto"
        : "h-[34px] w-auto";
  const wideClass =
    size === "lg"
      ? "h-12 w-auto"
      : size === "sm"
        ? "h-7 w-auto"
        : "h-[34px] w-auto";

  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
      aria-label="Orbitask home"
    >
      {compact ? (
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
      ) : (
        <>
          <span
            className={cn(
              "relative shrink-0",
              compactOnMobile && "hidden sm:block",
            )}
          >
            <Image
              src="/brand/orbitask-logo-light.png"
              alt=""
              width={2000}
              height={668}
              priority
              quality={95}
              sizes="180px"
              className={cn(
                "w-auto transition-transform duration-300 group-hover:scale-[1.015] dark:hidden",
                wideClass,
              )}
            />
            <Image
              src="/brand/orbitask-logo-dark.png"
              alt=""
              width={2000}
              height={689}
              priority
              quality={95}
              sizes="180px"
              className={cn(
                "hidden w-auto transition-transform duration-300 group-hover:scale-[1.015] dark:block",
                wideClass,
              )}
            />
          </span>
          {compactOnMobile && (
            <Image
              src="/brand/orbitask-mark.svg"
              alt=""
              width={markHeight}
              height={markHeight}
              unoptimized
              className={cn("shrink-0 sm:hidden", markClass)}
            />
          )}
        </>
      )}
    </Link>
  );
}
