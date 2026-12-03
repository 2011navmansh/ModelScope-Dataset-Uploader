import { cn } from "../../lib/cn";

export function Sparkline({
  points,
  tone = "accent",
  className,
}: {
  points: number[];
  tone?: "accent" | "muted";
  className?: string;
}) {
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const path = points
    .map((value, index) => {
      const x = (index / (points.length - 1)) * 76;
      const y = 24 - ((value - min) / (max - min || 1)) * 20;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 76 28" className={cn("h-7 w-[76px]", className)} aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke={tone === "accent" ? "rgb(var(--accent))" : "rgb(var(--faint))"}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
