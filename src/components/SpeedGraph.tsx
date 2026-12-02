import { useId, useMemo } from "react";

import { cn } from "../lib/cn";

const VIEW_W = 300;
const VIEW_H = 60;
const POINTS = 40;

/** Catmull-Rom spline converted to cubic beziers for a smooth speed curve. */
function smoothPath(values: number[], min: number, max: number) {
  const span = Math.max(0.2, max - min);
  const points = values.map((value, index) => ({
    x: (index / (values.length - 1)) * VIEW_W,
    y: VIEW_H - 3 - ((value - min) / span) * (VIEW_H - 8),
  }));

  let line = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    line += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return { line, area: `${line} L ${VIEW_W} ${VIEW_H} L 0 ${VIEW_H} Z` };
}

export function speedRateText(bytesPerSecond: number) {
  if (bytesPerSecond >= 1024 * 1024) {
    return { value: (bytesPerSecond / (1024 * 1024)).toFixed(1), unit: "MB/s" };
  }
  if (bytesPerSecond >= 1024) {
    return { value: (bytesPerSecond / 1024).toFixed(0), unit: "KB/s" };
  }
  return { value: "0", unit: "B/s" };
}

/** Live speed curve driven by one sample per second — no per-frame data changes. */
export function SpeedGraph({ samples, className }: { samples: number[]; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const lineId = `speed-line-${uid}`;
  const areaId = `speed-area-${uid}`;

  const { line, area } = useMemo(() => {
    const padded = Array.from({ length: POINTS }, (_, index) => samples[index - (POINTS - samples.length)] ?? 0);
    const lowest = Math.min(...padded);
    const highest = Math.max(...padded);
    const padding = highest > 0 ? Math.max(0.2, (highest - lowest) * 0.25) : 1;
    return smoothPath(padded, Math.max(0, lowest - padding), highest + padding);
  }, [samples]);

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="none"
      className={cn("h-full w-full", className)}
      role="img"
      aria-label="Live upload speed history"
    >
      <defs>
        <linearGradient id={lineId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#4d7cff" />
          <stop offset="55%" stopColor="#6b7bff" />
          <stop offset="100%" stopColor="#8a6cff" />
        </linearGradient>
        <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5b72ff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#5b72ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${areaId})`} />
      <path
        d={line}
        fill="none"
        stroke={`url(#${lineId})`}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
