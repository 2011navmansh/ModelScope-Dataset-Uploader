import { HardDrive } from "lucide-react";

import { useStore } from "../../store";
import { formatSize, formatSpeed } from "../../lib/format";
import { Card } from "../ui";
import { Sparkline } from "./Sparkline";

export function DiskUsageCard() {
  const usage = useStore((state) => state.diskUsage);
  const history = useStore((state) => state.diskReadHistory);
  const unit = useStore((state) => state.settings.SpeedUnit ?? "bytes");

  const drive = usage?.drive || "—";
  const readSpeed = formatSpeed(usage?.readBytesPerSecond ?? 0, unit);
  const note = usage?.totalBytes
    ? `${Math.round(usage.usedPercent)}% used · ${formatSize(usage.freeBytes)} free`
    : "Waiting for an active upload";
  const readTotal = usage?.totalReadBytes ? ` · ${formatSize(usage.totalReadBytes)} read` : "";

  return (
    <Card className="group relative overflow-hidden px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-muted">Disk usage</p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="truncate font-mono text-[22px] font-semibold leading-none tabular text-ink">
              {drive}
            </span>
            <span className="truncate font-mono text-[12px] font-medium tabular text-accent">
              {readSpeed}
            </span>
          </div>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-raised text-muted transition-colors group-hover:text-accent">
          <HardDrive className="h-4 w-4" strokeWidth={1.8} />
        </div>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <span className="truncate text-[10px] text-faint">
          {note}
          {readTotal}
        </span>
        <Sparkline points={history} />
      </div>
    </Card>
  );
}
