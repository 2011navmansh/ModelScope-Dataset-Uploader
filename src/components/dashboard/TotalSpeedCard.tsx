import { useEffect, useId, useRef } from "react";
import { Gauge } from "lucide-react";

import { useStore } from "../../store";

const POINTS = 40;
const SAMPLE_INTERVAL_MS = 1000;
const VIEW_W = 300;
const VIEW_H = 60;

/** Catmull-Rom spline converted to cubic beziers — gives the smooth, wavy line. */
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

function rateText(mbps: number) {
  if (mbps >= 1) return { value: mbps.toFixed(1), unit: "MB/s" };
  if (mbps >= 0.001) return { value: (mbps * 1024).toFixed(0), unit: "KB/s" };
  return { value: "0", unit: "B/s" };
}

/**
 * Live upload speed instrument. One sample per second updates the number and
 * peak; the curve eases between samples each frame but stays flat when idle —
 * no simulated activity and no per-millisecond digit changes.
 */
export function TotalSpeedCard() {
  const settings = useStore((state) => state.settings);
  const uid = useId().replace(/:/g, "");
  const lineId = `speed-line-${uid}`;
  const areaId = `speed-area-${uid}`;

  const lineRef = useRef<SVGPathElement>(null);
  const areaRef = useRef<SVGPathElement>(null);
  const valueRef = useRef<HTMLSpanElement>(null);
  const unitRef = useRef<HTMLSpanElement>(null);
  const peakRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const targets = new Array<number>(POINTS).fill(0);
    const shown = targets.slice();
    let peak = 0;
    let scaleMin = 0;
    let scaleMax = 1;

    const sample = () => {
      const state = useStore.getState();
      const liveBytes = state.uploads
        .filter((item) => item.status === "uploading")
        .reduce((sum, item) => sum + item.bytesPerSecond, 0);
      const next = liveBytes > 0 ? liveBytes / (1024 * 1024) : 0;

      state.setDisplaySpeed(liveBytes);
      targets.shift();
      targets.push(next);
      peak = next > 0 ? Math.max(peak, next) : 0;

      // Digits change once a second, never on every animation frame.
      const rate = rateText(next);
      if (valueRef.current) valueRef.current.textContent = rate.value;
      if (unitRef.current) unitRef.current.textContent = rate.unit;
      if (peakRef.current) peakRef.current.textContent = `${peak.toFixed(1)} MB/s`;
    };

    sample();
    const timer = window.setInterval(sample, SAMPLE_INTERVAL_MS);

    let frame = 0;
    let lastTime = performance.now();
    const render = (now: number) => {
      const elapsed = Math.min(80, Math.max(0, now - lastTime));
      lastTime = now;
      const ease = 1 - Math.exp(-elapsed / 110);

      for (let index = 0; index < POINTS; index += 1) {
        shown[index] += (targets[index] - shown[index]) * ease;
      }

      let lowest = Infinity;
      let highest = -Infinity;
      for (const value of shown) {
        if (value < lowest) lowest = value;
        if (value > highest) highest = value;
      }
      const padding = highest > 0 ? Math.max(0.3, (highest - lowest) * 0.25) : 1;
      scaleMin += (Math.max(0, lowest - padding) - scaleMin) * ease;
      scaleMax += (highest + padding - scaleMax) * ease;

      const { line, area } = smoothPath(shown, scaleMin, scaleMax);
      lineRef.current?.setAttribute("d", line);
      areaRef.current?.setAttribute("d", area);
      frame = window.requestAnimationFrame(render);
    };
    frame = window.requestAnimationFrame(render);

    return () => {
      window.clearInterval(timer);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  const limitLabel = settings.SpeedLimitEnabled ? `Limit ${settings.SpeedLimitKBps} KB/s` : "Limit Off";

  return (
    <div className="relative flex min-h-[104px] flex-col overflow-hidden rounded-2xl border border-line bg-panel px-4 py-3.5 shadow-card dark:border-[#232d40] dark:bg-[#0d1420]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-accent-soft/40 to-transparent dark:from-[#1b2742]/60" />

      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-muted dark:text-[#7f8da6]">
            Total speed
          </p>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              ref={valueRef}
              className="font-mono text-[24px] font-semibold leading-none tracking-[-0.04em] text-ink tabular dark:text-white"
            >
              0
            </span>
            <span ref={unitRef} className="text-[11px] font-medium text-muted dark:text-[#9aa8bf]">
              B/s
            </span>
          </div>
        </div>
      </div>

      <div className="relative mt-2 h-[34px] min-h-[34px]">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          className="h-full w-full"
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
          <path ref={areaRef} fill={`url(#${areaId})`} />
          <path
            ref={lineRef}
            fill="none"
            stroke={`url(#${lineId})`}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>

      <div className="relative mt-1 flex items-center justify-between border-t border-line pt-1.5 text-[9px] text-faint dark:border-white/[0.07] dark:text-[#8794aa]">
        <span className="inline-flex items-center gap-1">
          <Gauge className="h-3 w-3" strokeWidth={1.8} />
          {limitLabel}
        </span>
        <span>
          Peak{" "}
          <span ref={peakRef} className="font-mono tabular text-ink dark:text-[#c2ccdc]">
            0.0 MB/s
          </span>
        </span>
      </div>
    </div>
  );
}
