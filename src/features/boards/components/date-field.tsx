"use client";

import { format } from "date-fns";
import { CalendarDays, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function DateField({
  value,
  onChange,
  placeholder = "Pick a date",
  clearable = true,
  className,
  ariaLabel,
}: {
  value: Date | null;
  onChange: (date: Date | null) => void;
  placeholder?: string;
  clearable?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={ariaLabel ?? placeholder}
            className={cn(
              "h-8 min-w-0 justify-start gap-1.5 px-2 text-xs font-normal",
              !value && "text-muted-foreground",
            )}
          >
            <CalendarDays className="size-3.5 shrink-0" />
            <span className="truncate">
              {value ? format(value, "MMM d, yyyy") : placeholder}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={value ?? undefined}
            onSelect={(date) => onChange(date ?? null)}
            autoFocus
          />
        </PopoverContent>
      </Popover>
      {clearable && value && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Clear ${ariaLabel ?? placeholder}`}
          onClick={() => onChange(null)}
        >
          <X className="size-3" />
        </Button>
      )}
    </div>
  );
}
