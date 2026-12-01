import { motion } from "framer-motion";
import { Database, HardDrive, Layers3 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useStore } from "../../store";
import { formatSize } from "../../lib/format";
import { Card } from "../ui";
import { TotalSpeedCard } from "./TotalSpeedCard";

function Sparkline({ points, tone = "accent" }: { points: number[]; tone?: "accent" | "muted" }) {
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
    <svg viewBox="0 0 76 28" className="h-7 w-[76px]" aria-hidden="true">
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

interface Metric {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  points: number[];
  tone?: "accent" | "muted";
}

export function StatsBar() {
  const history = useStore((state) => state.history);
  const uploads = useStore((state) => state.uploads);
  const datasets = useStore((state) => state.datasets);

  const completed = history.filter((entry) => entry.Status === 2);
  const active = uploads.filter((item) => item.status === "uploading");
  const queued = uploads.filter((item) => ["queued", "paused"].includes(item.status));
  const uploadedBytes = completed.reduce((total, entry) => total + entry.FileSizeBytes, 0);

  const metrics: Metric[] = [
    {
      label: "Datasets created",
      value: (datasets.length || new Set(completed.map((entry) => entry.DatasetName)).size).toString(),
      note: "Public repositories on ModelScope",
      icon: Database,
      points: [2, 4, 3, 6, 5, 8, 9],
    },
    {
      label: "Total data uploaded",
      value: formatSize(uploadedBytes),
      note: "All completed transfers",
      icon: HardDrive,
      points: [3, 5, 4, 7, 8, 7, 11],
      tone: "muted",
    },
    {
      label: "Active / queued",
      value: `${active.length} / ${queued.length}`,
      note: "In the upload queue",
      icon: Layers3,
      points: [4, 3, 5, 4, 6, 5, 7],
      tone: "muted",
    },
  ];

  const renderMetric = (metric: Metric, index: number) => (
    <motion.div
      key={metric.label}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.28 }}
    >
      <Card className="group relative overflow-hidden px-4 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-muted">{metric.label}</p>
            <p className="mt-1.5 truncate font-mono text-[22px] font-semibold leading-none tabular text-ink">
              {metric.value}
            </p>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-raised text-muted transition-colors group-hover:text-accent">
            <metric.icon className="h-4 w-4" strokeWidth={1.8} />
          </div>
        </div>
        <div className="mt-3 flex items-end justify-between gap-2">
          <span className="truncate text-[10px] text-faint">{metric.note}</span>
          <Sparkline points={metric.points} tone={metric.tone} />
        </div>
      </Card>
    </motion.div>
  );

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.slice(0, 2).map((metric, index) => renderMetric(metric, index))}
      <motion.div
        key="total-speed"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08, duration: 0.28 }}
      >
        <TotalSpeedCard />
      </motion.div>
      {metrics.slice(2).map((metric, index) => renderMetric(metric, index + 2))}
    </div>
  );
}
