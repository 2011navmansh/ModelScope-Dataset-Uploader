import { ArrowUpRight, CircleCheck, Database, Globe2, KeyRound, Loader2, RefreshCw } from "lucide-react";

import { useStore } from "../../store";
import { openUrl } from "@tauri-apps/plugin-opener";
import { secureToken } from "../../lib/format";
import { Card } from "../ui";

export function NamespaceCard() {
  const session = useStore((state) => state.session);
  const datasets = useStore((state) => state.datasets);
  const privacy = useStore((state) => state.privacyMode);
  const syncCloudDatasets = useStore((state) => state.syncCloudDatasets);
  const syncing = useStore((state) => state.syncingDatasets);
  const site = session?.site ?? "https://www.modelscope.ai";

  return (
    <Card className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-[11px] font-bold uppercase text-accent">
          {(session?.login ?? "ms").slice(0, 2)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-[12px] font-semibold text-ink">{session?.login ?? "ModelScope user"}</p>
            <span className="inline-flex items-center gap-1 rounded-full border border-success/25 bg-success/10 px-1.5 py-0.5 text-[9px] font-medium text-success">
              <CircleCheck className="h-2.5 w-2.5" /> Connected
            </span>
          </div>
          <p className="mt-0.5 truncate font-mono text-[10px] text-faint">
            {new URL(site).hostname.replace("www.", "")} · {secureToken(session?.token ?? "", privacy)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex h-8 items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 text-[10px] text-muted">
            <Database className="h-3.5 w-3.5" />
            <span className="font-mono tabular">{datasets.length} datasets</span>
          </div>
          <div className="flex h-8 items-center gap-2 rounded-lg border border-accent/25 bg-accent-soft/40 px-2.5 text-[10px] font-medium text-accent">
            <Globe2 className="h-3.5 w-3.5" />
            Public by default
          </div>
          <button
            type="button"
            onClick={() => void syncCloudDatasets(true)}
            disabled={syncing}
            title="Fetch every dataset and its size from your ModelScope account"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 text-[10px] text-muted transition-colors hover:text-accent disabled:opacity-60"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {syncing ? "Syncing…" : "Sync"}
          </button>
          <button
            type="button"
            title="Open ModelScope profile"
            onClick={() => void openUrl(`${site.replace(/\/$/, "")}/profile/${session?.login ?? ""}`).catch(() => undefined)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-ink"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="hidden items-center gap-1.5 text-[10px] text-faint xl:flex">
          <KeyRound className="h-3 w-3" /> SDK token
        </div>
      </div>
      {syncing && (
        <p className="mt-2 text-[10px] text-faint">Reading account datasets… progress is shown under the stats.</p>
      )}
    </Card>
  );
}
