import { useEffect, useMemo } from "react";
import {
  Copy,
  Database,
  ExternalLink,
  FolderOpen,
  Globe2,
  HardDrive,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";

import { useStore } from "../store";
import { accountTotals, formatStorage } from "../lib/format";
import { Button, Card, IconButton, MiniPill } from "./ui";

export function DatasetsView() {
  const datasets = useStore((state) => state.datasets);
  const copyLink = useStore((state) => state.copyLink);
  const openLink = useStore((state) => state.openLink);
  const openFilePicker = useStore((state) => state.openFilePicker);
  const session = useStore((state) => state.session);
  const syncCloudDatasets = useStore((state) => state.syncCloudDatasets);
  const syncing = useStore((state) => state.syncingDatasets);
  const syncError = useStore((state) => state.syncError);

  // Fetch every dataset on the account, with real file counts/sizes.
  useEffect(() => {
    if (session) void syncCloudDatasets();
  }, [session?.token, syncCloudDatasets]);

  const rows = useMemo(() => [...datasets].reverse(), [datasets]);
  const totals = useMemo(() => accountTotals(datasets), [datasets]);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-7 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">Datasets</h1>
          <p className="mt-1 text-[12px] text-muted">
            Account-wide dataset stats, read directly from ModelScope (not just this app's transfers).
          </p>
        </div>
        <Button variant="primary" onClick={() => void openFilePicker()}>
          <Plus className="h-4 w-4" />
          New dataset
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MiniPill
          label="Datasets on account"
          value={totals.datasetCount.toLocaleString()}
          icon={<Database className="h-3.5 w-3.5" />}
        />
        <MiniPill
          label="Total data (GB / TB)"
          value={formatStorage(totals.totalBytes)}
          icon={<HardDrive className="h-3.5 w-3.5" />}
        />
        <MiniPill
          label="Files (where available)"
          value={totals.fileCount ? totals.fileCount.toLocaleString() : "—"}
          icon={<FolderOpen className="h-3.5 w-3.5" />}
        />
      </div>

      <div className="mt-3">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-accent" />
              <h3 className="text-[13px] font-semibold text-ink">Created datasets</h3>
              <span className="rounded-full bg-raised px-1.5 py-0.5 font-mono text-[9px] text-muted">{rows.length}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void syncCloudDatasets(true)}
                disabled={syncing}
                title="Fetch all datasets from your ModelScope account"
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 text-[10px] text-muted transition-colors hover:text-accent disabled:opacity-60"
              >
                {syncing ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                {syncing ? "Syncing…" : "Sync"}
              </button>
              <span className="inline-flex items-center gap-1 rounded-full border border-accent/25 bg-accent-soft/40 px-2 py-0.5 text-[10px] text-accent">
                <Globe2 className="h-3 w-3" /> Public
              </span>
            </div>
          </div>

          {syncError && (
            <p className="border-b border-line px-5 py-2 text-[10px] text-danger">
              Sync failed: {syncError}
            </p>
          )}

          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-raised text-faint">
                <Database className="h-5 w-5" strokeWidth={1.7} />
              </div>
              <p className="mt-3 text-[12px] font-medium text-ink">No datasets yet</p>
              <p className="mt-1 max-w-[320px] text-[11px] leading-relaxed text-muted">
                Drop a file or folder on the dashboard to create your first public ModelScope dataset.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line/70">
              {rows.map((dataset) => (
                <div key={dataset.Id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-raised text-accent">
                    <Database className="h-4 w-4" strokeWidth={1.7} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[12px] font-medium text-ink">
                      {dataset.Owner}/{dataset.Name}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-faint">
                      {dataset.License}
                      {dataset.FileCount > 0 &&
                        ` · ${dataset.FileCount} file${dataset.FileCount === 1 ? "" : "s"}`}
                      {" · "}
                      {new URL(dataset.Site).hostname.replace("www.", "")}
                    </p>
                  </div>
                  <span
                    title="Uploaded data in this dataset, read from your ModelScope account"
                    className="inline-flex h-8 items-center rounded-lg border border-line bg-canvas px-2.5 font-mono text-[11px] tabular text-ink"
                  >
                    {formatStorage(dataset.TotalBytes ?? 0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyLink(dataset.Url)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 text-[11px] text-muted transition-colors hover:text-ink"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy link
                  </button>
                  <IconButton title="Open dataset" onClick={() => void openLink(dataset.Url)}>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
