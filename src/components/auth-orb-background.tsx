"use client";

import Orb from "@/components/Orb";
import { useTheme } from "@/components/theme-provider";

export function AuthOrbBackground() {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden bg-background"
    >
      <div className="auth-orb-bg absolute inset-0" />

      <div className="absolute inset-0">
        <Orb
          colors={
            dark
              ? ["#3b82f6", "#22d3ee", "#0b1b33"]
              : ["#2563eb", "#a78bfa", "#dbeafe"]
          }
          backgroundColor={dark ? "#090d16" : "#f5f7fb"}
          size={1.15}
          glow={dark ? 0.9 : 0.55}
          bleed={1.1}
          wobble={0.7}
          highlight={1}
          trail={1}
          tiltX={-10}
          tiltY={6}
          speed={0.6}
          hoverIntensity={0.8}
          followCursor
          clickPulse
          opacity={dark ? 0.9 : 0.5}
        />
      </div>

      <div className="auth-orb-fade absolute inset-0" />

      <div className="auth-star absolute top-[12%] left-[28%] size-1.5 rounded-full bg-[var(--auth-star)] blur-[1px]" />
      <div className="auth-star absolute top-[16%] right-[20%] size-1 rounded-full bg-[var(--auth-star)] blur-[1px] [animation-delay:-3s]" />
      <div className="auth-star absolute bottom-[20%] left-[18%] size-1 rounded-full bg-[var(--auth-star)] blur-[1px] [animation-delay:-6s]" />
      <div className="auth-star absolute right-[32%] bottom-[14%] size-2 rounded-full bg-[var(--auth-star)] blur-[1px] [animation-delay:-9s]" />
    </div>
  );
}
