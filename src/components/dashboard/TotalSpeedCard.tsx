import { Gauge } from "lucide-react";

import { useStore } from "../../store";
import { formatSpeed } from "../../lib/format";
import { SpeedGraph, speedRateText } from "../SpeedGraph";

/**
 * Live upload speed instrument. The shared sampler updates the number, peak
 * and curve once per second, so nothing here changes more often than that.
 */
export function TotalSpeedCard() {
  const settings = useStore((state) => state.settings);
  const displaySpeed = useStore((state) => state.displaySpeed);
  const speedHistory = useStore((state) => state.speedHistory);
  const unit = settings.SpeedUnit ?? "bytes";
  const rate = speedRateText(displaySpeed, unit);
  const peak = formatSpeed(Math.max(0, ...speedHistory), unit);
  const limitLabel = settings.SpeedLimitEnabled
    ? `Limit ${formatSpeed(settings.SpeedLimitKBps * 1024, unit)}`
    : "Limit Off";

  return (
    <div className="relative flex min-h-[104px] flex-col overflow-hidden rounded-2xl border border-line bg-panel px-4 py-3.5 shadow-card dark:border-[#232d40] dark:bg-[#0d1420]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-accent-soft/40 to-transparent dark:from-[#1b2742]/60" />

      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-muted dark:text-[#7f8da6]">
            Total speed
          </p>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-[24px] font-semibold leading-none tracking-[-0.04em] text-ink tabular dark:text-white">
              {rate.value}
            </span>
            <span className="text-[11px] font-medium text-muted dark:text-[#9aa8bf]">{rate.unit}</span>
          </div>
        </div>
      </div>

      <div className="relative mt-2 h-[34px] min-h-[34px]">
        <SpeedGraph samples={speedHistory} />
      </div>

      <div className="relative mt-1 flex items-center justify-between border-t border-line pt-1.5 text-[9px] text-faint dark:border-white/[0.07] dark:text-[#8794aa]">
        <span className="inline-flex items-center gap-1">
          <Gauge className="h-3 w-3" strokeWidth={1.8} />
          {limitLabel}
        </span>
        <span>
          Peak{" "}
          <span className="font-mono tabular text-ink dark:text-[#c2ccdc]">{peak}</span>
        </span>
      </div>
    </div>
  );
}
