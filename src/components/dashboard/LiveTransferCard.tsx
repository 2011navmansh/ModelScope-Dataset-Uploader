import { motion } from "framer-motion";
import { Activity, ArrowUpRight, Radio } from "lucide-react";

import { useStore } from "../../store";
import { formatEta, formatSize, formatSpeed } from "../../lib/format";
import { cn } from "../../lib/cn";
import { Card, Progress } from "../ui";
import { SpeedGraph } from "../SpeedGraph";

export function LiveTransferCard() {
  const uploads = useStore((state) => state.uploads);
  const displaySpeed = useStore((state) => state.displaySpeed);
  const speedHistory = useStore((state) => state.speedHistory);
  const unit = useStore((state) => state.settings.SpeedUnit ?? "bytes");
  const active = uploads.find((item) => ["hashing", "uploading"].includes(item.status));
  const hashing = active?.status === "hashing";
  const completed = uploads.filter((item) => item.status === "completed").length;
  const percent = active ? (hashing ? active.hashProgress : active.progress) : 0;
  const uploaded = active ? (active.fileSizeBytes * percent) / 100 : 0;

  return (
    <Card className="flex min-h-[248px] flex-col overflow-hidden p-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-[13px] font-semibold text-ink">Live transfer</h3>
          <p className="mt-0.5 text-[11px] text-muted">Real-time upload telemetry</p>
        </div>
        <div
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-lg",
            active ? "bg-accent-soft text-accent" : "bg-raised text-faint",
          )}
        >
          <Radio className={cn("h-3.5 w-3.5", active && "animate-pulse")} />
        </div>
      </div>

      {active ? (
        <motion.div
          key={active.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-5 flex flex-1 flex-col"
        >
          <p className="truncate text-[12px] font-medium text-ink">
            {active.activeFileName ?? active.fileName}
          </p>
          <p className="mt-0.5 truncate font-mono text-[10px] text-faint">
            {active.namespace}/{active.datasetName} · {active.license}
          </p>
          <div className="mt-4 h-9 w-full overflow-hidden rounded-md border border-line/60 bg-canvas/40">
            <SpeedGraph samples={speedHistory} />
          </div>
          <div className="mt-3 flex items-center justify-between font-mono text-[10px] tabular text-muted">
            <span>{Math.round(percent)}%</span>
            <span>
              {formatSize(uploaded)} / {formatSize(active.fileSizeBytes)}
            </span>
          </div>
          <Progress value={percent} tone={hashing ? "warning" : "accent"} className="mt-1.5" />
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div>
              <p className="text-[10px] text-faint">Speed</p>
              <p className="mt-0.5 font-mono text-[14px] font-semibold tabular text-ink">
                {formatSpeed(hashing ? active.hashBytesPerSecond : displaySpeed, unit)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-faint">Time left</p>
              <p className="mt-0.5 font-mono text-[14px] font-semibold tabular text-ink">
                {formatEta(hashing ? active.hashEtaSeconds : active.etaSeconds)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-faint">Size</p>
              <p className="mt-0.5 font-mono text-[14px] font-semibold tabular text-ink">
                {formatSize(active.fileSizeBytes)}
              </p>
            </div>
          </div>
          <div className="mt-auto flex items-center gap-1 pt-3 text-[10px] text-accent">
            <Activity className="h-3 w-3" />{" "}
            {hashing ? "Hashing file locally before upload" : "Streaming to ModelScope Hub"}
          </div>
        </motion.div>
      ) : (
        <div className="mt-5 flex flex-1 flex-col items-center justify-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-raised">
            <Activity className="h-5 w-5 text-faint" strokeWidth={1.7} />
          </div>
          <p className="mt-3 text-[12px] font-medium text-ink">
            {completed > 0 ? "Everything is idle" : "Ready when you are"}
          </p>
          <p className="mt-1 max-w-[210px] text-[11px] leading-relaxed text-muted">
            Start an upload and live speed, progress and ETA will appear here.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-[10px] text-accent">
            Waiting for files <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>
      )}
    </Card>
  );
}
