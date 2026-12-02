import { useEffect, useState } from "react";

import { useStore } from "../store";
import { cn } from "../lib/cn";
import {
  formatSpeedLimitMbps,
  isPresetSpeed,
  MAX_SPEED_MBPS,
  mbpsToKBps,
  MIN_SPEED_MBPS,
} from "../lib/speed";

export function CustomSpeedInput({ className }: { className?: string }) {
  const settings = useStore((state) => state.settings);
  const saveSettings = useStore((state) => state.saveSettings);
  const [draft, setDraft] = useState(() => formatSpeedLimitMbps(settings.SpeedLimitKBps));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatSpeedLimitMbps(settings.SpeedLimitKBps));
  }, [settings.SpeedLimitKBps, editing]);

  const active = settings.SpeedLimitEnabled && !isPresetSpeed(settings.SpeedLimitKBps);

  const commit = (raw: string) => {
    const value = Number(raw);
    if (!raw.trim() || !Number.isFinite(value) || value <= 0) return;
    const clamped = Math.min(MAX_SPEED_MBPS, Math.max(MIN_SPEED_MBPS, value));
    void saveSettings({ SpeedLimitEnabled: true, SpeedLimitKBps: mbpsToKBps(clamped) });
  };

  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-lg border px-2 transition-colors",
        active
          ? "border-accent/40 bg-accent-soft/70 text-accent shadow-sm"
          : "border-line bg-canvas text-muted hover:border-accent/25 hover:text-ink",
        className,
      )}
    >
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        aria-label="Custom speed limit in MB/s"
        title="Custom speed limit in MB/s"
        onFocus={() => setEditing(true)}
        onChange={(event) => {
          const next = event.target.value;
          if (!/^\d*\.?\d*$/.test(next)) return;
          setDraft(next);
          commit(next);
        }}
        onBlur={() => {
          setEditing(false);
          setDraft(formatSpeedLimitMbps(useStore.getState().settings.SpeedLimitKBps));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="w-full min-w-0 bg-transparent text-right font-mono text-[11px] tabular focus:outline-none"
      />
      <span className="shrink-0 text-[9px] opacity-70">MB/s</span>
    </div>
  );
}
