import { useStore } from "../../store";
import { DashboardView } from "../dashboard/DashboardView";
import { DatasetsView } from "../DatasetsView";
import { TransferLogs } from "../TransferLogs";
import { BandwidthView } from "../BandwidthView";
import { SettingsView } from "../SettingsView";
import { Sidebar } from "./Sidebar";

export function AppShell() {
  const view = useStore((state) => state.view);

  return (
    <div className="flex min-h-0 flex-1">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto bg-canvas">
        {view === "uploader" && <DashboardView />}
        {view === "datasets" && <DatasetsView />}
        {view === "logs" && <TransferLogs />}
        {view === "bandwidth" && <BandwidthView />}
        {view === "settings" && <SettingsView />}
      </main>
    </div>
  );
}
