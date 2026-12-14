import Image from "next/image";

import { coverStyle } from "@/lib/covers";
import { cn } from "@/lib/utils";

export function BoardLogo({
  board,
  className,
  initialClassName,
}: {
  board: {
    id: string;
    name: string;
    coverPreset: string;
    logoImagePath: string | null;
  };
  className?: string;
  initialClassName?: string;
}) {
  const initial = board.name.trim().slice(0, 1).toUpperCase() || "B";

  return (
    <div
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-lg ring-1 ring-black/10",
        board.logoImagePath && "bg-muted",
        className,
      )}
      style={
        board.logoImagePath
          ? undefined
          : { backgroundImage: coverStyle(board.coverPreset) }
      }
    >
      {board.logoImagePath ? (
        <Image
          src={`/api/board-logo/${board.id}?v=${encodeURIComponent(board.logoImagePath)}`}
          alt=""
          fill
          sizes="64px"
          unoptimized
          className="object-contain"
        />
      ) : (
        <>
          <span className="cover-sheen absolute inset-0" />
          <span
            aria-hidden
            className={cn(
              "relative text-[15px] font-semibold tracking-tight text-white drop-shadow-sm",
              initialClassName,
            )}
          >
            {initial}
          </span>
        </>
      )}
    </div>
  );
}
