import { useEffect, useMemo } from "react";
import { Copy, Database, ExternalLink, Globe2, Plus, RefreshCw } from "lucide-react";

import { useStore } from "../store";
import { formatSize } from "../lib/format";
import { Button, Card, IconButton } from "./ui";

export function DatasetsView() {
  const datasets = useStore((state) => state.datasets);
  const copyLink = useStore((state) => state.copyLink);
  const openLink = useStore((state) => state.openLink);
  const openFilePicker = useStore((state) => state.openFilePicker);
  const session = useStore((state) => state.session);
  const refreshDatasetCounts = useStore((state) => state.refreshDatasetCounts);

  // Sync with the signed-in ModelScope account whenever this view is opened.
  useEffect(() => {
    if (session) void refreshDatasetCounts();
  }, [session?.token, refreshDatasetCounts]);

  const rows = useMemo(() => [...datasets].reverse(), [datasets]);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-7 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">Datasets</h1>
          <p className="mt-1 text-[12px] text-muted">Public datasets created from this device.</p>
        </div>
        <Button variant="primary" onClick={() => void openFilePicker()}>
          <Plus className="h-4 w-4" />
          New dataset
        </Button>
      </div>

      <div className="mt-4">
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
                onClick={() => void refreshDatasetCounts()}
                title="Sync file counts from ModelScope"
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 text-[10px] text-muted transition-colors hover:text-accent"
              >
                <RefreshCw className="h-3 w-3" /> Sync
              </button>
              <span className="inline-flex items-center gap-1 rounded-full border border-accent/25 bg-accent-soft/40 px-2 py-0.5 text-[10px] text-accent">
                <Globe2 className="h-3 w-3" /> Public
              </span>
            </div>
          </div>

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
                      {dataset.License} · {dataset.FileCount} file{dataset.FileCount === 1 ? "" : "s"} ·{" "}
                      {formatSize(dataset.TotalBytes ?? 0)} ·{" "}
                      {new URL(dataset.Site).hostname.replace("www.", "")}
                    </p>
                  </div>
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
