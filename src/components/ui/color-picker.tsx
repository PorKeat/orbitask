"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Check, Eraser, Pipette } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { readableOn } from "@/lib/covers";
import { cn } from "@/lib/utils";

export type ColorPreset = string | { name: string; value: string };

type Hsv = { h: number; s: number; v: number };

const FALLBACK = "#3B82F6";

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function normalizeHex(input: string): string | null {
  let value = input.trim().replace(/^#/, "");
  if (value.length === 3) {
    value = value
      .split("")
      .map((part) => part + part)
      .join("");
  }
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  return `#${value.toUpperCase()}`;
}

function hexToRgb(hex: string) {
  const value = hex.replace("#", "");
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b]
    .map((channel) =>
      Math.round(clamp(channel, 0, 255))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;
}

function hexToHsv(hex: string): Hsv {
  const { r, g, b } = hexToRgb(hex);
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;

  if (delta !== 0) {
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }

  return {
    h: hue,
    s: max === 0 ? 0 : delta / max,
    v: max,
  };
}

function hsvToHex({ h, s, v }: Hsv) {
  const chroma = v * s;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - chroma;
  const sector = Math.floor(h / 60) % 6;
  const [r, g, b] =
    sector === 0
      ? [chroma, x, 0]
      : sector === 1
        ? [x, chroma, 0]
        : sector === 2
          ? [0, chroma, x]
          : sector === 3
            ? [0, x, chroma]
            : sector === 4
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function presetValue(preset: ColorPreset) {
  return typeof preset === "string" ? preset : preset.value;
}

function presetLabel(preset: ColorPreset) {
  return typeof preset === "string" ? `Color ${preset}` : preset.name;
}

export function ColorPicker({
  value,
  onChange,
  presets = [],
  disabled = false,
  allowClear = false,
  clearLabel = "No color",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  presets?: readonly ColorPreset[];
  disabled?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  className?: string;
}) {
  const normalizedValue = normalizeHex(value) ?? FALLBACK;
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(normalizedValue));
  const [draft, setDraft] = useState(normalizedValue.toUpperCase());
  const lastColor = useRef(normalizeHex(value) ?? "");

  useEffect(() => {
    if (!value) return;
    const normalized = normalizeHex(value);
    if (!normalized || normalized === lastColor.current) return;
    const next = hexToHsv(normalized);
    setHsv((previous) => ({
      ...next,
      h: next.s === 0 ? previous.h : next.h,
    }));
    setDraft(normalized);
    lastColor.current = normalized;
  }, [value]);

  function apply(next: Hsv) {
    const hex = hsvToHex(next);
    lastColor.current = hex;
    setHsv(next);
    setDraft(hex);
    onChange(hex);
  }

  function updateSv(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const s = clamp((event.clientX - rect.left) / rect.width);
    const v = 1 - clamp((event.clientY - rect.top) / rect.height);
    apply({ ...hsv, s, v });
  }

  function updateHue(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const h = clamp((event.clientX - rect.left) / rect.width) * 360;
    apply({ ...hsv, h });
  }

  function onSvKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const amount = event.shiftKey ? 0.1 : 0.02;
    let next = hsv;
    if (event.key === "ArrowLeft") next = { ...hsv, s: clamp(hsv.s - amount) };
    else if (event.key === "ArrowRight")
      next = { ...hsv, s: clamp(hsv.s + amount) };
    else if (event.key === "ArrowDown")
      next = { ...hsv, v: clamp(hsv.v - amount) };
    else if (event.key === "ArrowUp")
      next = { ...hsv, v: clamp(hsv.v + amount) };
    else return;
    event.preventDefault();
    apply(next);
  }

  function onHueKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const amount = event.shiftKey ? 10 : 2;
    let hue = hsv.h;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") hue -= amount;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp")
      hue += amount;
    else return;
    event.preventDefault();
    apply({ ...hsv, h: (hue + 360) % 360 });
  }

  function updateHex(next: string) {
    setDraft(next);
    const normalized = normalizeHex(next);
    if (!normalized) return;
    lastColor.current = normalized;
    const parsed = hexToHsv(normalized);
    setHsv((previous) => ({
      ...parsed,
      h: parsed.s === 0 ? previous.h : parsed.h,
    }));
    onChange(normalized);
  }

  function selectPreset(preset: ColorPreset) {
    const next = normalizeHex(presetValue(preset));
    if (!next) return;
    lastColor.current = next;
    setHsv(hexToHsv(next));
    setDraft(next);
    onChange(next);
  }

  function clear() {
    lastColor.current = "";
    setDraft("");
    onChange("");
  }

  const selectedPreset = presets.find(
    (preset) =>
      normalizeHex(presetValue(preset))?.toLowerCase() === value.toLowerCase(),
  );
  const isCustom = Boolean(value) && !selectedPreset;
  const iconColor = readableOn(normalizedValue);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {allowClear && (
        <button
          type="button"
          disabled={disabled}
          aria-label={clearLabel}
          aria-pressed={!value}
          onClick={clear}
          className={cn(
            "grid size-8 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
            !value && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
          )}
        >
          <Eraser className="size-3.5" />
        </button>
      )}
      {presets.map((preset) => {
        const option = normalizeHex(presetValue(preset)) ?? FALLBACK;
        const selected = selectedPreset === preset;
        return (
          <button
            key={`${presetLabel(preset)}-${option}`}
            type="button"
            disabled={disabled}
            aria-label={presetLabel(preset)}
            aria-pressed={selected}
            onClick={() => selectPreset(preset)}
            className={cn(
              "grid size-8 place-items-center rounded-lg ring-offset-2 ring-offset-background transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50",
              selected
                ? "ring-2 ring-foreground"
                : "ring-1 ring-border",
            )}
            style={{ backgroundColor: option }}
          >
            {selected && (
              <Check
                className="size-3.5"
                style={{ color: readableOn(option) }}
              />
            )}
          </button>
        );
      })}

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label="Choose a custom color"
            title="Custom color"
            className={cn(
              "grid size-8 place-items-center rounded-lg ring-offset-2 ring-offset-background transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50",
              isCustom
                ? "ring-2 ring-foreground"
                : "border border-dashed border-border bg-muted/30 text-muted-foreground",
            )}
            style={isCustom ? { backgroundColor: normalizedValue } : undefined}
          >
            <Pipette
              className="size-3.5"
              style={isCustom ? { color: iconColor } : undefined}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium">Custom color</p>
              <span className="font-mono text-[11px] text-muted-foreground">
                {normalizedValue}
              </span>
            </div>

            <div
              role="slider"
              tabIndex={0}
              aria-label="Saturation and brightness"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(hsv.s * 100)}
              aria-valuetext={`Saturation ${Math.round(hsv.s * 100)} percent, brightness ${Math.round(hsv.v * 100)} percent`}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                updateSv(event);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  updateSv(event);
                }
              }}
              onKeyDown={onSvKeyDown}
              className="relative h-32 w-full touch-none overflow-hidden rounded-lg border border-border/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              style={{
                backgroundImage: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h}, 100%, 50%))`,
              }}
            >
              <span
                className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                style={{
                  left: `${hsv.s * 100}%`,
                  top: `${(1 - hsv.v) * 100}%`,
                  backgroundColor: normalizedValue,
                }}
              />
            </div>

            <div
              role="slider"
              tabIndex={0}
              aria-label="Hue"
              aria-valuemin={0}
              aria-valuemax={360}
              aria-valuenow={Math.round(hsv.h)}
              aria-valuetext={`${Math.round(hsv.h)} degrees`}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                updateHue(event);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  updateHue(event);
                }
              }}
              onKeyDown={onHueKeyDown}
              className="relative h-4 w-full touch-none rounded-full border border-border/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              style={{
                backgroundImage:
                  "linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
              }}
            >
              <span
                className="pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                style={{
                  left: `${(hsv.h / 360) * 100}%`,
                  backgroundColor: normalizedValue,
                }}
              />
            </div>

            <div className="flex items-center gap-2">
              <span
                className="size-8 shrink-0 rounded-md border border-border/60"
                style={{ backgroundColor: normalizedValue }}
              />
              <Input
                value={draft}
                onChange={(event) => updateHex(event.target.value)}
                onBlur={() =>
                  setDraft(value ? (normalizeHex(value) ?? value) : "")
                }
                aria-label="Hex color"
                placeholder="#7C3AED"
                maxLength={7}
                className="h-8 font-mono text-xs uppercase tracking-wide"
              />
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
