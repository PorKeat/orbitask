export const BOARD_COVERS = {
  orbit: {
    label: "Orbit",
    css: "linear-gradient(135deg, #22A6FF 0%, #7C3AED 52%, #E879F9 100%)",
    swatch: "#7C3AED",
  },
  nebula: {
    label: "Nebula",
    css: "linear-gradient(135deg, #0B0714 0%, #4C1D95 55%, #C026D3 100%)",
    swatch: "#4C1D95",
  },
  ocean: {
    label: "Ocean",
    css: "linear-gradient(135deg, #0C66E4 0%, #0747A6 100%)",
    swatch: "#0C66E4",
  },
  aurora: {
    label: "Aurora",
    css: "linear-gradient(135deg, #6366F1 0%, #8B5CF6 45%, #06B6D4 100%)",
    swatch: "#8B5CF6",
  },
  sunset: {
    label: "Sunset",
    css: "linear-gradient(135deg, #F97316 0%, #DB2777 100%)",
    swatch: "#F97316",
  },
  forest: {
    label: "Forest",
    css: "linear-gradient(135deg, #10B981 0%, #065F46 100%)",
    swatch: "#10B981",
  },
  midnight: {
    label: "Midnight",
    css: "linear-gradient(135deg, #0EA5E9 0%, #1E1B4B 100%)",
    swatch: "#0EA5E9",
  },
  graphite: {
    label: "Graphite",
    css: "linear-gradient(135deg, #334155 0%, #0F172A 100%)",
    swatch: "#334155",
  },
} as const;

export type CoverPreset = keyof typeof BOARD_COVERS;

export function isCoverPreset(value: string): value is CoverPreset {
  return value in BOARD_COVERS;
}

export function coverStyle(preset: string) {
  return (BOARD_COVERS[preset as CoverPreset] ?? BOARD_COVERS.orbit).css;
}

export const WORKSPACE_COLORS = [
  "#7C3AED",
  "#A78BFA",
  "#E879F9",
  "#22A6FF",
  "#EC4899",
  "#0EA5E9",
  "#14B8A6",
  "#F59E0B",
  "#8B5CF6",
  "#EF4444",
  "#22C55E",
] as const;

export const LABEL_COLORS = [
  { name: "Green", value: "#22C55E" },
  { name: "Teal", value: "#14B8A6" },
  { name: "Blue", value: "#3B82F6" },
  { name: "Purple", value: "#A855F7" },
  { name: "Pink", value: "#EC4899" },
  { name: "Red", value: "#EF4444" },
  { name: "Orange", value: "#F97316" },
  { name: "Amber", value: "#F59E0B" },
] as const;


/** Pick black or white text for a user-supplied hex background. */
export function readableOn(hex: string) {
  const value = hex.replace("#", "");
  const normalized = value.length === 3
    ? value.split("").map((part) => part + part).join("")
    : value;
  const channels = [0, 2, 4].map((offset) =>
    parseInt(normalized.slice(offset, offset + 2), 16) / 255,
  );
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  return contrastWithBlack > contrastWithWhite ? "#0B0C0E" : "#FFFFFF";
}
