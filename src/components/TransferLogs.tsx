import { Copy, ExternalLink, FileText, Trash2 } from "lucide-react";

import { useStore } from "../store";
import { STATUS_LABEL, type UploadStatus } from "../types";
import { formatSize } from "../lib/format";
import { Card, IconButton, StatusBadge } from "./ui";

function statusOf(value: number): UploadStatus {
  const entries = Object.entries({ queued: 0, uploading: 1, completed: 2, canceled: 3, paused: 4, failed: 5 });
  const found = entries.find(([, number]) => number === value);
  return (found?.[0] as UploadStatus) ?? "failed";
}

export function TransferLogs() {
  const history = useStore((state) => state.history);
  const copyLink = useStore((state) => state.copyLink);
  const openLink = useStore((state) => state.openLink);
  const clearAll = useStore((state) => state.clearAll);
  const site = useStore((state) => state.session?.site ?? state.settings.Site);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-7 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">Transfer logs</h1>
          <p className="mt-1 text-[12px] text-muted">A local record of completed and failed uploads.</p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => void clearAll()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-[11px] text-muted transition-colors hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear history
          </button>
        )}
      </div>

      <div className="mt-4">
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-3.5">
            <h3 className="text-[13px] font-semibold text-ink">History</h3>
            <p className="mt-0.5 text-[11px] text-muted">{history.length} record{history.length === 1 ? "" : "s"}</p>
          </div>
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-raised text-faint">
                <FileText className="h-5 w-5" strokeWidth={1.7} />
              </div>
              <p className="mt-3 text-[12px] font-medium text-ink">Nothing logged yet</p>
              <p className="mt-1 max-w-[320px] text-[11px] text-muted">
                Completed and failed transfers will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-canvas/50">
                    {["File", "Dataset", "Size", "Status", "Finished", ""].map((heading) => (
                      <th
                        key={heading || "actions"}
                        className="whitespace-nowrap px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-faint"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...history].reverse().map((entry, index) => {
                    const status = statusOf(entry.Status);
                    const link = `${(entry.Site || site).replace(/\/$/, "")}/datasets/${entry.Namespace}/${entry.DatasetName}/files`;
                    return (
                      <tr
                        key={`${entry.FilePath}-${index}`}
                        className="border-b border-line/70 transition-colors last:border-0 hover:bg-canvas/60"
                      >
                        <td className="px-4 py-3">
                          <p className="max-w-[230px] truncate text-[12px] font-medium text-ink">{entry.FileName}</p>
                          {entry.ErrorMessage && (
                            <p className="mt-0.5 max-w-[230px] truncate text-[10px] text-danger" title={entry.ErrorMessage}>
                              {entry.ErrorMessage}
                            </p>
                          )}
                        </td>
                        <td className="max-w-[190px] truncate px-4 py-3 font-mono text-[10px] text-muted">
                          {entry.Namespace}/{entry.DatasetName}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] tabular text-muted">
                          {formatSize(entry.FileSizeBytes)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={status} />
                        </td>
                        <td className="px-4 py-3 font-mono text-[10px] tabular text-muted">
                          {new Date(entry.FinishedAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <IconButton title="Copy dataset link" onClick={() => void copyLink(link)}>
                              <Copy className="h-3.5 w-3.5" />
                            </IconButton>
                            <IconButton title="Open dataset" onClick={() => void openLink(link)}>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </IconButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
      <p className="mt-3 text-[10px] text-faint">Status values: {Object.values(STATUS_LABEL).join(" · ")}</p>
    </div>
  );
}
