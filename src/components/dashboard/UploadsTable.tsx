import { useMemo } from "react";
import {
  Copy,
  FileArchive,
  FileImage,
  FileText,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

import { useStore } from "../../store";
import { formatEta, formatSize, formatSpeed } from "../../lib/format";
import { cn } from "../../lib/cn";
import type { UploadFilter, UploadItem } from "../../types";
import { Card, IconButton, Progress, StatusBadge } from "../ui";

const FILTERS: Array<{ key: UploadFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "finished", label: "Finished" },
];

function fileIcon(name: string) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (["zip", "rar", "7z", "tar", "gz", "msi", "exe"].includes(extension)) return FileArchive;
  if (["png", "jpg", "jpeg", "webp", "gif", "dmg"].includes(extension)) return FileImage;
  return FileText;
}

function RowActions({ upload }: { upload: UploadItem }) {
  const copyLink = useStore((state) => state.copyLink);
  const pauseUpload = useStore((state) => state.pauseUpload);
  const resumeUpload = useStore((state) => state.resumeUpload);
  const retryUpload = useStore((state) => state.retryUpload);
  const cancelUploadById = useStore((state) => state.cancelUploadById);
  const removeUpload = useStore((state) => state.removeUpload);

  const active = ["hashing", "uploading", "queued"].includes(upload.status);
  const terminal = ["completed", "canceled", "failed"].includes(upload.status);

  return (
    <div className="flex items-center justify-end gap-1.5">
      <IconButton title="Copy dataset link" onClick={() => void copyLink(upload.datasetUrl)}>
        <Copy className="h-3.5 w-3.5" />
      </IconButton>
      {active && (
        <IconButton title="Pause upload" onClick={() => pauseUpload(upload.id)}>
          <Pause className="h-3.5 w-3.5" />
        </IconButton>
      )}
      {(upload.status === "paused" || upload.status === "canceled") && (
        <IconButton title="Resume upload" onClick={() => resumeUpload(upload.id)}>
          <Play className="h-3.5 w-3.5" />
        </IconButton>
      )}
      {upload.status === "failed" && (
        <IconButton title="Retry upload" onClick={() => retryUpload(upload.id)}>
          <RotateCcw className="h-3.5 w-3.5" />
        </IconButton>
      )}
      {!terminal && (
        <IconButton title="Cancel upload" onClick={() => cancelUploadById(upload.id)}>
          <X className="h-3.5 w-3.5" />
        </IconButton>
      )}
      {terminal && (
        <IconButton title="Remove from list" onClick={() => removeUpload(upload.id)}>
          <Trash2 className="h-3.5 w-3.5" />
        </IconButton>
      )}
    </div>
  );
}

export function UploadsTable() {
  const uploads = useStore((state) => state.uploads);
  const speedUnit = useStore((state) => state.settings.SpeedUnit ?? "bytes");
  const filter = useStore((state) => state.filter);
  const setFilter = useStore((state) => state.setFilter);
  const searchQuery = useStore((state) => state.searchQuery);
  const clearFinished = useStore((state) => state.clearFinished);
  const checkpoints = useStore((state) => state.checkpoints);
  const resumeCheckpoint = useStore((state) => state.resumeCheckpoint);
  const forgetCheckpoint = useStore((state) => state.forgetCheckpoint);

  const resumable = checkpoints.filter((checkpoint) =>
    checkpoint.batches.some((_, index) => !checkpoint.committedBatches.includes(index)),
  );

  const visible = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return uploads.filter((upload) => {
      const matchesQuery =
        !query ||
        upload.fileName.toLowerCase().includes(query) ||
        upload.datasetName.toLowerCase().includes(query) ||
        upload.namespace.toLowerCase().includes(query);
      const matchesFilter =
        filter === "all" ||
        (filter === "active" && ["queued", "hashing", "uploading", "paused"].includes(upload.status)) ||
        (filter === "finished" && ["completed", "failed", "canceled"].includes(upload.status));
      return matchesQuery && matchesFilter;
    });
  }, [uploads, filter, searchQuery]);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-[13px] font-semibold text-ink">Uploads activity</h3>
            <span className="rounded-full bg-raised px-1.5 py-0.5 font-mono text-[9px] tabular text-muted">
              {visible.length}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted">
            {uploads.length} item{uploads.length === 1 ? "" : "s"} in your workspace
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-line bg-canvas p-0.5">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  filter === item.key ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          {resumable.length > 0 && (
            <button
              type="button"
              onClick={() => resumable.forEach((checkpoint) => resumeCheckpoint(checkpoint.key))}
              className="rounded-md border border-accent/30 bg-accent-soft/50 px-2 py-1 text-[11px] font-medium text-accent transition-colors hover:bg-accent-soft"
              title="Continue uncommitted batches from the local checkpoint"
            >
              Resume {resumable.reduce((sum, item) => sum + item.batches.length - item.committedBatches.length, 0)} batch(es)
            </button>
          )}
          {resumable.length > 0 && (
            <button
              type="button"
              onClick={() => resumable.forEach((checkpoint) => void forgetCheckpoint(checkpoint.key))}
              className="rounded-md px-2 py-1 text-[11px] text-faint transition-colors hover:text-danger"
              title="Forget local batch checkpoints"
            >
              Forget
            </button>
          )}
          {uploads.some((item) => ["completed", "failed", "canceled"].includes(item.status)) && (
            <button
              type="button"
              onClick={clearFinished}
              className="rounded-md px-2 py-1 text-[11px] text-faint transition-colors hover:text-danger"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-raised text-faint">
            <FileText className="h-5 w-5" strokeWidth={1.7} />
          </div>
          <p className="mt-3 text-[12px] font-medium text-ink">No uploads yet</p>
          <p className="mt-1 max-w-[300px] text-[11px] leading-relaxed text-muted">
            Drop files into the window to attach them to a new public ModelScope dataset.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-canvas/50">
                {["File", "Dataset", "Size", "Status", "Progress", "Speed", "ETA", ""].map((heading) => (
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
              {visible.map((upload) => {
                const Icon = fileIcon(upload.fileName);
                const tone: "accent" | "success" | "danger" | "warning" =
                  upload.status === "failed"
                    ? "danger"
                    : upload.status === "paused" || upload.status === "hashing"
                      ? "warning"
                      : upload.status === "completed"
                        ? "success"
                        : "accent";
                return (
                  <tr
                    key={upload.id}
                    className="border-b border-line/70 transition-colors last:border-0 hover:bg-canvas/60"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-raised text-muted">
                          <Icon className="h-4 w-4" strokeWidth={1.7} />
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-[210px] truncate text-[12px] font-medium text-ink">
                            {upload.fileName}
                          </p>
                          {upload.batchIndex !== undefined && upload.batchCount !== undefined ? (
                            <p className="mt-0.5 font-mono text-[10px] text-accent">
                              Batch {upload.batchIndex + 1}/{upload.batchCount} ·{" "}
                              {upload.batchFiles?.length ?? 1} file(s)
                            </p>
                          ) : (
                            <p className="mt-0.5 truncate font-mono text-[10px] text-faint">{upload.license}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3 font-mono text-[10px] text-muted">
                      {upload.namespace}/{upload.datasetName}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] tabular text-muted">
                      {formatSize(upload.fileSizeBytes)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={upload.status} />
                      {upload.status === "uploading" && upload.activePhase === "committing" && (
                        <p className="mt-1 max-w-[180px] truncate font-mono text-[9px] text-warning">
                          Uploaded — committing to ModelScope…
                        </p>
                      )}
                      {upload.activeFileName && ["hashing", "uploading"].includes(upload.status) && (
                        <p
                          className="mt-1 max-w-[180px] truncate font-mono text-[9px] text-muted"
                          title={upload.activeFileName}
                        >
                          {upload.status === "hashing" ? "Hashing" : "Uploading"}: {upload.activeFileName}
                        </p>
                      )}
                      {upload.errorMessage && (
                        <p className="mt-1 max-w-[180px] truncate text-[10px] text-danger" title={upload.errorMessage}>
                          {upload.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex w-[168px] flex-col gap-1.5">
                        {upload.hashProgress > 0 && (
                          <div className="flex items-center gap-2">
                            <span className="w-7 shrink-0 font-mono text-[9px] uppercase text-warning">hash</span>
                            <Progress value={upload.hashProgress} tone="warning" className="flex-1" />
                            <span className="w-8 text-right font-mono text-[10px] tabular text-warning">
                              {Math.round(upload.hashProgress)}%
                            </span>
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <span className="w-7 shrink-0 font-mono text-[9px] uppercase text-faint">up</span>
                          <Progress value={upload.progress} tone={tone} className="flex-1" />
                          <span className="w-8 text-right font-mono text-[10px] tabular text-muted">
                            {Math.round(upload.progress)}%
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] tabular text-muted">
                      {upload.status === "hashing" ? (
                        <span className="text-warning">{formatSpeed(upload.hashBytesPerSecond, speedUnit)}</span>
                      ) : (
                        formatSpeed(upload.bytesPerSecond, speedUnit)
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] tabular text-muted">
                      {upload.status === "hashing"
                        ? formatEta(upload.hashEtaSeconds)
                        : formatEta(upload.etaSeconds)}
                    </td>
                    <td className="px-4 py-3">
                      <RowActions upload={upload} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-line px-5 py-2.5 text-[10px] text-faint">
        <span>Updates stream live from the upload engine</span>
        <span className="font-mono tabular">{visible.length} shown</span>
      </div>
    </Card>
  );
}
