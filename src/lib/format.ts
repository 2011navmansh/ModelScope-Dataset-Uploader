const UNITS = ["B", "KB", "MB", "GB", "TB"];
const BIT_UNITS = ["bps", "Kbps", "Mbps", "Gbps", "Tbps"];
export type SpeedUnit = "bytes" | "bits";

function formatNumber(value: number): string {
  return Number.isInteger(value) || value >= 100
    ? Math.round(value).toString()
    : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${formatNumber(value)} ${UNITS[unit]}`;
}

/** Account storage is always shown in GB or TB, never in local transfer units. */
export function formatStorage(bytes: number): string {
  const value = Number.isFinite(bytes) ? Math.max(0, bytes) : 0;
  if (value >= 1024 ** 4) return `${(value / 1024 ** 4).toFixed(2)} TB`;
  return `${(value / 1024 ** 3).toFixed(2)} GB`;
}

export interface AccountTotals {
  datasetCount: number;
  fileCount: number;
  totalBytes: number;
}

/** Totals for every dataset on the account, independent of local upload history. */
export function accountTotals(
  datasets: readonly { FileCount: number; TotalBytes: number }[],
): AccountTotals {
  return datasets.reduce<AccountTotals>(
    (totals, dataset) => {
      totals.datasetCount += 1;
      totals.fileCount += dataset.FileCount || 0;
      totals.totalBytes += dataset.TotalBytes || 0;
      return totals;
    },
    { datasetCount: 0, fileCount: 0, totalBytes: 0 },
  );
}

export function formatSpeed(bytesPerSecond: number, unit: SpeedUnit = "bytes"): string {
  if (bytesPerSecond <= 0) return unit === "bits" ? "0 Mbps" : "0 B/s";
  if (unit === "bits") {
    let value = bytesPerSecond * 8;
    let index = 0;
    while (value >= 1000 && index < BIT_UNITS.length - 1) {
      value /= 1000;
      index += 1;
    }
    return `${formatNumber(value)} ${BIT_UNITS[index]}`;
  }
  return `${formatSize(bytesPerSecond)}/s`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const total = Math.ceil(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  return [hours, minutes, rest].map((n) => n.toString().padStart(2, "0")).join(":");
}

export function formatDate(iso: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function basename(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

export function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Something went wrong.";
}

export function datasetLink(owner: string, name: string, site: string): string {
  const base = site.replace(/\/$/, "");
  return `${base}/datasets/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/files`;
}

export function maskedToken(token: string): string {
  if (token.length <= 8) return "••••";
  return `${token.slice(0, 4)}••••${token.slice(-4)}`;
}

export const HIDDEN_VALUE = "••••••••••••";

export function secureValue(value: string, privacy: boolean): string {
  return privacy && value ? HIDDEN_VALUE : value;
}

export function secureToken(token: string, privacy: boolean): string {
  if (!token) return "—";
  return privacy ? HIDDEN_VALUE : maskedToken(token);
}
