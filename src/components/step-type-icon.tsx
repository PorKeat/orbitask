import type { CSSProperties } from "react";
import {
  AlertCircle,
  AlertOctagon,
  Ban,
  CheckCircle2,
  CircleDot,
  Clock,
  Eye,
  Flag,
  MessageSquare,
  Package,
  Pause,
  Rocket,
  Sparkles,
  Star,
  ThumbsUp,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import type { StepTypeIconId } from "@/lib/step-types";
import { cn } from "@/lib/utils";

const ICONS: Record<StepTypeIconId, LucideIcon> = {
  "circle-dot": CircleDot,
  "check-circle": CheckCircle2,
  "alert-circle": AlertCircle,
  "alert-octagon": AlertOctagon,
  ban: Ban,
  clock: Clock,
  flag: Flag,
  star: Star,
  sparkles: Sparkles,
  "thumbs-up": ThumbsUp,
  package: Package,
  rocket: Rocket,
  wrench: Wrench,
  message: MessageSquare,
  eye: Eye,
  pause: Pause,
};

export function StepTypeIcon({
  icon,
  className,
  style,
}: {
  icon: StepTypeIconId;
  className?: string;
  style?: CSSProperties;
}) {
  const Icon = ICONS[icon] ?? CircleDot;
  return (
    <Icon
      className={cn("size-3.5 shrink-0", className)}
      style={style}
      aria-hidden
    />
  );
}
