import { useEffect, useState } from "react";

import { useStore } from "../store";
import { cn } from "../lib/cn";
import {
  formatSpeedLimitValue,
  isPresetSpeed,
  speedLimitRange,
  speedLimitUnit,
  speedLimitValueToKBps,
} from "../lib/speed";

export function CustomSpeedInput({ className }: { className?: string }) {
  const settings = useStore((state) => state.settings);
  const saveSettings = useStore((state) => state.saveSettings);
  const unit = settings.SpeedUnit ?? "bytes";
  const label = speedLimitUnit(unit);
  const [draft, setDraft] = useState(() => formatSpeedLimitValue(settings.SpeedLimitKBps, unit));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatSpeedLimitValue(settings.SpeedLimitKBps, unit));
  }, [settings.SpeedLimitKBps, unit, editing]);

  const active = settings.SpeedLimitEnabled && !isPresetSpeed(settings.SpeedLimitKBps);

  const commit = (raw: string) => {
    const value = Number(raw);
    if (!raw.trim() || !Number.isFinite(value) || value <= 0) return;
    const [min, max] = speedLimitRange(unit);
    const clamped = Math.min(max, Math.max(min, value));
    void saveSettings({ SpeedLimitEnabled: true, SpeedLimitKBps: speedLimitValueToKBps(clamped, unit) });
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
        aria-label={`Custom speed limit in ${label}`}
        title={`Custom speed limit in ${label}`}
        onFocus={() => setEditing(true)}
        onChange={(event) => {
          const next = event.target.value;
          if (!/^\d*\.?\d*$/.test(next)) return;
          setDraft(next);
          commit(next);
        }}
        onBlur={() => {
          setEditing(false);
          setDraft(formatSpeedLimitValue(useStore.getState().settings.SpeedLimitKBps, unit));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="w-full min-w-0 bg-transparent text-right font-mono text-[11px] tabular focus:outline-none"
      />
      <span className="shrink-0 text-[9px] opacity-70">{label}</span>
    </div>
  );
}
