import {
  CheckCircle2,
  ChevronDown,
  Database,
  Gauge,
  HelpCircle,
  LayoutDashboard,
  ListOrdered,
  Moon,
  Settings2,
  Sun,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useStore } from "../../store";
import type { ViewId } from "../../types";
import { cn } from "../../lib/cn";
import { formatSize } from "../../lib/format";
import { BrandMark } from "./Brand";
import { Progress, Toggle } from "../ui";

const groups: Array<{
  label: string;
  items: Array<{ key: ViewId; label: string; icon: LucideIcon }>;
}> = [
  {
    label: "Workspace",
    items: [
      { key: "uploader", label: "Dashboard", icon: LayoutDashboard },
      { key: "datasets", label: "Datasets", icon: Database },
      { key: "logs", label: "Transfer logs", icon: ListOrdered },
    ],
  },
  {
    label: "Preferences",
    items: [
      { key: "bandwidth", label: "Bandwidth", icon: Gauge },
      { key: "settings", label: "Account & settings", icon: Settings2 },
    ],
  },
];

export function Sidebar() {
  const view = useStore((state) => state.view);
  const setView = useStore((state) => state.setView);
  const theme = useStore((state) => state.theme);
  const setTheme = useStore((state) => state.setTheme);
  const uploads = useStore((state) => state.uploads);
  const login = useStore((state) => state.session?.login ?? null);
  const history = useStore((state) => state.history);
  const datasets = useStore((state) => state.datasets);
  const site = useStore((state) => state.session?.site ?? state.settings.Site);

  const activeCount = uploads.filter((item) => ["hashing", "uploading"].includes(item.status)).length;
  const queuedCount = uploads.filter((item) => ["queued", "paused"].includes(item.status)).length;
  const completedCount = history.filter((entry) => entry.Status === 2).length;
  const uploadedBytes = history
    .filter((entry) => entry.Status === 2)
    .reduce((total, entry) => total + entry.FileSizeBytes, 0);

  const countFor = (key: ViewId) => {
    if (key === "uploader") return activeCount;
    if (key === "logs") return queuedCount;
    if (key === "datasets") return datasets.length || null;
    return null;
  };

  return (
    <aside className="flex w-[228px] shrink-0 flex-col border-r border-line bg-panel">
      <button
        type="button"
        className="mx-3 mt-3 flex items-center gap-2.5 rounded-lg border border-line bg-canvas px-2.5 py-2 text-left transition-colors hover:bg-raised"
      >
        <BrandMark className="h-6 w-6 rounded-md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold text-ink">Personal workspace</p>
          <p className="truncate text-[10px] text-faint">ModelScope account</p>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-faint" />
      </button>

      <nav className="mt-5 flex-1 overflow-y-auto px-3">
        {groups.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="mb-1.5 px-2.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-faint">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map(({ key, label, icon: Icon }) => {
                const selected = view === key;
                const count = countFor(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setView(key)}
                    className={cn(
                      "group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12px] font-medium transition-colors",
                      selected ? "bg-accent-soft/70 text-accent" : "text-muted hover:bg-raised hover:text-ink",
                    )}
                  >
                    {selected && (
                      <span className="absolute -left-3 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r bg-accent" />
                    )}
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                    <span className="flex-1 truncate text-left">{label}</span>
                    {count !== null && count > 0 && (
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-mono text-[9px] tabular",
                          selected ? "bg-accent/15 text-accent" : "bg-raised text-faint",
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-line px-3 py-3">
        <div className="rounded-xl border border-line bg-canvas p-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-faint">Uploaded</span>
            <span className="font-mono text-[10px] tabular text-muted">{formatSize(uploadedBytes)}</span>
          </div>
          <Progress value={Math.min(100, (uploadedBytes / (5 * 1024 ** 3)) * 100)} className="mt-2" />
          <p className="mt-2 text-[10px] text-faint">
            Across {completedCount} completed transfer{completedCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="mt-2 flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="flex h-8 flex-1 items-center gap-2 rounded-lg px-2.5 text-[11px] text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <button
            type="button"
            onClick={() => setView("settings")}
            title="Help & account settings"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2 flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-[10px] font-bold uppercase text-accent">
            {(login ?? "ms").slice(0, 2)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium text-ink">{login ?? "ModelScope user"}</p>
            <p className="truncate text-[10px] text-faint">{new URL(site).hostname.replace("www.", "")}</p>
          </div>
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
        </div>

        <div className="mt-2 flex items-center justify-between rounded-lg px-2 py-1.5">
          <span className="text-[10px] text-faint">Dark appearance</span>
          <Toggle on={theme === "dark"} onChange={() => setTheme(theme === "dark" ? "light" : "dark")} label="Dark appearance" />
        </div>
      </div>
    </aside>
  );
}
