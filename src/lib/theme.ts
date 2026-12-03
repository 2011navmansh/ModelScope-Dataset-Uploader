export const THEME_PRESETS = [
  { label: "Default", value: "" },
  { label: "Blue", value: "#3B82F6" },
  { label: "Purple", value: "#8B5CF6" },
  { label: "Pink", value: "#EC4899" },
  { label: "Red", value: "#EF4444" },
  { label: "Orange", value: "#F97316" },
  { label: "Green", value: "#22C55E" },
  { label: "Cyan", value: "#06B6D4" },
];

export function normalizeHex(value: string): string | null {
  const text = value.trim().replace(/^#/, "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(text)) return null;
  const full = text.length === 3 ? text.split("").map((char) => char + char).join("") : text;
  return `#${full.toUpperCase()}`;
}

function toRgb(hex: string): [number, number, number] {
  const value = normalizeHex(hex) ?? "#3B82F6";
  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16),
  ];
}

function mix(rgb: [number, number, number], target: [number, number, number], weight: number): string {
  return rgb
    .map((channel, index) => Math.round(channel * (1 - weight) + target[index] * weight))
    .join(" ");
}

export function applyAccentColor(color: string, theme: "dark" | "light") {
  const root = document.documentElement;
  const valid = normalizeHex(color);
  if (!valid) {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--accent-soft");
    root.style.removeProperty("--accent-ink");
    return;
  }
  const rgb = toRgb(valid);
  root.style.setProperty("--accent", rgb.join(" "));
  root.style.setProperty(
    "--accent-soft",
    theme === "dark" ? mix(rgb, [9, 9, 11], 0.62) : mix(rgb, [255, 255, 255], 0.85),
  );
  root.style.setProperty(
    "--accent-ink",
    theme === "dark" ? mix(rgb, [255, 255, 255], 0.35) : mix(rgb, [0, 0, 0], 0.13),
  );
}
