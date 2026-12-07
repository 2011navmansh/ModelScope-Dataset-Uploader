import { useMemo } from "react";
import { motion } from "framer-motion";
import { Database, HardDrive } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useStore } from "../../store";
import { accountTotals, formatStorage } from "../../lib/format";
import { Card } from "../ui";
import { DiskUsageCard } from "./DiskUsageCard";
import { Sparkline } from "./Sparkline";
import { TotalSpeedCard } from "./TotalSpeedCard";

interface Metric {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  points: number[];
  tone?: "accent" | "muted";
}

export function StatsBar() {
  const datasets = useStore((state) => state.datasets);
  const syncing = useStore((state) => state.syncingDatasets);
  const syncError = useStore((state) => state.syncError);
  const cloudSynced = useStore((state) => state.cloudSynced);
  const totals = useMemo(() => accountTotals(datasets), [datasets]);

  const datasetsNote = syncing
    ? "Reading your ModelScope account…"
    : cloudSynced
      ? `All public datasets on ${datasets[0]?.Owner ?? "your account"}`
      : syncError
        ? "Saved account data · sync failed"
        : "Public datasets on your account";

  const metrics: Metric[] = [
    {
      label: "Datasets created",
      value: totals.datasetCount.toString(),
      note: datasetsNote,
      icon: Database,
      points: [2, 4, 3, 6, 5, 8, 9],
    },
    {
      label: "Total data uploaded",
      value: formatStorage(totals.totalBytes),
      note: cloudSynced
        ? `Across ${totals.datasetCount} datasets · ${totals.fileCount} files`
        : "All data stored on your account",
      icon: HardDrive,
      points: [3, 5, 4, 7, 8, 7, 11],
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
      {metrics.map((metric, index) => renderMetric(metric, index))}
      <motion.div
        key="total-speed"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08, duration: 0.28 }}
      >
        <TotalSpeedCard />
      </motion.div>
      <motion.div
        key="disk-usage"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.28 }}
      >
        <DiskUsageCard />
      </motion.div>
    </div>
  );
}
