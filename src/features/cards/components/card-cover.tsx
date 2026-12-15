import Image from "next/image";

import { cn } from "@/lib/utils";

export function CardCover({
  attachmentId,
  alt = "",
  className,
  sizes = "286px",
  thumb = true,
}: {
  attachmentId: string;
  alt?: string;
  className?: string;
  sizes?: string;
  thumb?: boolean;
}) {
  const src = `/api/files/${attachmentId}${thumb ? "?thumb=1" : ""}`;

  return (
    <span
      className={cn(
        "relative block overflow-hidden bg-muted/40",
        className,
      )}
    >
      <Image
        src={src}
        alt=""
        aria-hidden
        fill
        sizes="64px"
        unoptimized
        className="scale-110 object-cover opacity-70 blur-xl"
      />
      <span
        aria-hidden
        className="absolute inset-0 bg-background/20"
      />
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        unoptimized
        className="relative object-contain"
      />
    </span>
  );
}
