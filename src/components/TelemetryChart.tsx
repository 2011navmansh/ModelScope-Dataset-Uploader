import { useMemo } from "react";
import { BarChart3 } from "lucide-react";

import { useStore } from "../store";
import { cn } from "../lib/cn";
import { Card } from "./ui";

export function TelemetryChart() {
  const history = useStore((state) => state.history);

  const { days, counts, peak, peakIndex, total } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (5 - index));
      return date;
    });
    const counts = days.map((day) =>
      history.filter((entry) => {
        if (entry.Status !== 2) return false;
        const finished = new Date(entry.FinishedAt);
        return (
          finished.getFullYear() === day.getFullYear() &&
          finished.getMonth() === day.getMonth() &&
          finished.getDate() === day.getDate()
        );
      }).length,
    );
    const peak = Math.max(0, ...counts);
    return { days, counts, peak, peakIndex: counts.indexOf(peak), total: counts.reduce((sum, value) => sum + value, 0) };
  }, [history]);

  return (
    <Card className="flex min-h-[248px] flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-ink">Dataset telemetry</h3>
          <p className="mt-0.5 text-[11px] text-muted">Upload activity · last 6 days</p>
        </div>
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-raised text-muted">
          <BarChart3 className="h-3.5 w-3.5" />
        </div>
      </div>

      <div className="mt-5 flex h-[104px] items-end justify-between gap-1.5">
        {counts.map((count, index) => {
          const active = peak > 0 && index === peakIndex;
          const height = count === 0 ? 6 : 20 + (88 * count) / Math.max(1, peak);
          return (
            <div key={index} className="relative flex h-full flex-1 items-end justify-center">
              {active && (
                <span className="absolute -top-2 whitespace-nowrap rounded-full border border-line bg-raised px-2 py-0.5 font-mono text-[9px] font-semibold text-ink shadow-sm">
                  {count}
                </span>
              )}
              <div
                className={cn(
                  "w-full max-w-[20px] rounded-md border transition-[height] duration-300",
                  active ? "border-accent/40 bg-accent" : "border-line bg-raised",
                )}
                style={{ height }}
              />
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between gap-1.5">
        {days.map((day, index) => (
          <span
            key={index}
            className={cn(
              "flex-1 text-center text-[9px]",
              peak > 0 && index === peakIndex ? "font-medium text-accent" : "text-faint",
            )}
          >
            {day.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 3)}
          </span>
        ))}
      </div>
      <p className="mt-auto pt-3 text-[10px] text-faint">
        {total === 0 ? "No uploads recorded yet" : `${total} file(s) in 6 days`}
      </p>
    </Card>
  );
}
