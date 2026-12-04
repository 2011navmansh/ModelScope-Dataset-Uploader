import { Gauge, Infinity as InfinityIcon, Wifi } from "lucide-react";

import { useStore } from "../../store";
import { formatSpeed } from "../../lib/format";
import { mbpsToKBps, SPEED_PRESETS_MBPS } from "../../lib/speed";
import { cn } from "../../lib/cn";
import { Card, Toggle } from "../ui";
import { CustomSpeedInput } from "../CustomSpeedInput";

export function BandwidthCard() {
  const settings = useStore((state) => state.settings);
  const unit = settings.SpeedUnit ?? "bytes";
  const saveSettings = useStore((state) => state.saveSettings);
  const uploads = useStore((state) => state.uploads);
  const options: Array<{ label: string; enabled: boolean; kb: number }> = [
    { label: "Unlimited", enabled: false, kb: 1024 },
    ...SPEED_PRESETS_MBPS.map((mbps) => {
      const kb = mbpsToKBps(mbps);
      return { label: formatSpeed(kb * 1024, unit), enabled: true, kb };
    }),
  ];
  const live = uploads
    .filter((item) => item.status === "uploading")
    .reduce((total, item) => total + item.bytesPerSecond, 0);

  const selected = (option: (typeof options)[number]) =>
    settings.SpeedLimitEnabled === option.enabled &&
    (!option.enabled || Math.abs(settings.SpeedLimitKBps - option.kb) < 0.01);

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold text-ink">Bandwidth control</h3>
          <p className="mt-0.5 text-[11px] text-muted">Cap throughput for background transfers</p>
        </div>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-muted">
          <Gauge className="h-4 w-4" strokeWidth={1.8} />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {options.map((option) => (
          <button
            key={option.label}
            type="button"
            onClick={() => void saveSettings({ SpeedLimitEnabled: option.enabled, SpeedLimitKBps: option.kb })}
            className={cn(
              "flex h-9 items-center justify-center gap-1 rounded-lg border text-[11px] font-medium transition-all",
              selected(option)
                ? "border-accent/40 bg-accent-soft/70 text-accent shadow-sm"
                : "border-line bg-canvas text-muted hover:border-accent/25 hover:text-ink",
            )}
          >
            {!option.enabled && <InfinityIcon className="h-3.5 w-3.5" />}
            {option.label}
          </button>
        ))}
        <CustomSpeedInput className="h-9 w-full" />
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Wifi className="h-3.5 w-3.5 text-accent" />
          <span className="text-[11px] text-muted">Current speed</span>
        </div>
        <span className="font-mono text-[12px] font-semibold tabular text-ink">{formatSpeed(live, unit)}</span>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] text-muted">Limit upload speed</span>
        <Toggle
          on={settings.SpeedLimitEnabled}
          onChange={() => void saveSettings({ SpeedLimitEnabled: !settings.SpeedLimitEnabled })}
          label="Limit upload speed"
        />
      </div>
    </Card>
  );
}
