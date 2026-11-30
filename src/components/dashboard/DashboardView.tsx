import { CalendarDays, FolderOpen, Plus } from "lucide-react";

import { useStore } from "../../store";
import { Button } from "../ui";
import { QuickSettings } from "../QuickSettings";
import { TelemetryChart } from "../TelemetryChart";
import { AccountCard } from "./AccountCard";
import { BandwidthCard } from "./BandwidthCard";
import { DropZone } from "./DropZone";
import { LiveTransferCard } from "./LiveTransferCard";
import { NamespaceCard } from "./NamespaceCard";
import { StatsBar } from "./StatsBar";
import { TotalSpeedCard } from "./TotalSpeedCard";
import { UploadsTable } from "./UploadsTable";

export function DashboardView() {
  const openFilePicker = useStore((state) => state.openFilePicker);
  const openFolderPicker = useStore((state) => state.openFolderPicker);
  const today = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="mx-auto w-full max-w-[1440px] px-7 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">Dashboard</h1>
          <p className="mt-1 text-[12px] text-muted">
            Publish public datasets, monitor uploads and control your bandwidth.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-[11px] text-muted">
            <CalendarDays className="h-3.5 w-3.5" />
            {today}
          </span>
          <Button variant="secondary" onClick={() => void openFolderPicker()}>
            <FolderOpen className="h-4 w-4" />
            Add folder
          </Button>
          <Button variant="primary" onClick={() => void openFilePicker()}>
            <Plus className="h-4 w-4" />
            New dataset
          </Button>
        </div>
      </div>

      <div className="mt-4">
        <NamespaceCard />
      </div>
      <div className="mt-3">
        <StatsBar />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-[1.35fr_1.15fr_1fr]">
        <DropZone />
        <LiveTransferCard />
        <TotalSpeedCard />
      </div>
      <div className="mt-3">
        <UploadsTable />
      </div>
      <div className="mt-3">
        <QuickSettings />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <BandwidthCard />
        <TelemetryChart />
        <AccountCard />
      </div>
    </div>
  );
}
