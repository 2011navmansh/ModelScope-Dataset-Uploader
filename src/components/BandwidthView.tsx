import { Gauge, Info, Wifi } from "lucide-react";

import { useStore } from "../store";
import { formatSpeed } from "../lib/format";
import { BandwidthCard } from "./dashboard/BandwidthCard";
import { Card } from "./ui";

export function BandwidthView() {
  const settings = useStore((state) => state.settings);
  const unit = settings.SpeedUnit ?? "bytes";
  const live = useStore((state) =>
    state.uploads
      .filter((item) => item.status === "uploading")
      .reduce((total, item) => total + item.bytesPerSecond, 0),
  );

  return (
    <div className="mx-auto w-full max-w-[1440px] px-7 py-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">Bandwidth</h1>
        <p className="mt-1 text-[12px] text-muted">Throttle transfers so your connection stays responsive.</p>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <BandwidthCard />
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[13px] font-semibold text-ink">How throttling works</h3>
              <p className="mt-0.5 text-[11px] text-muted">Applied inside the Rust upload worker</p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-muted">
              <Info className="h-4 w-4" strokeWidth={1.8} />
            </div>
          </div>
          <div className="mt-4 space-y-3 text-[11px] leading-relaxed text-muted">
            <p>
              The limit is enforced between chunks while streaming to the ModelScope blob endpoint, so changes
              apply without restarting a transfer.
            </p>
            <p>
              Presets are applied instantly. Uploads use parallel workers for multiple files while respecting the
              configured cap.
            </p>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Wifi className="h-3.5 w-3.5 text-accent" />
              <span className="text-[11px] text-muted">Aggregate speed</span>
            </div>
            <span className="font-mono text-[12px] font-semibold tabular text-ink">{formatSpeed(live, unit)}</span>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Gauge className="h-3.5 w-3.5 text-muted" />
              <span className="text-[11px] text-muted">Configured cap</span>
            </div>
            <span className="font-mono text-[12px] font-semibold tabular text-ink">
              {settings.SpeedLimitEnabled
                ? formatSpeed(settings.SpeedLimitKBps * 1024, unit)
                : "Unlimited"}
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
