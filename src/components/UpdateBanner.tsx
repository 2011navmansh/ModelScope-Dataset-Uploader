import { AnimatePresence, motion } from "framer-motion";
import { Download, ExternalLink, Loader2, X } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";

import { useStore } from "../store";
import { formatDate } from "../lib/format";

/** Small top popup shown when GitHub reports a newer release. */
export function UpdateBanner() {
  const update = useStore((state) => state.update);
  const dismissed = useStore((state) => state.updateDismissed);
  const updating = useStore((state) => state.updating);
  const error = useStore((state) => state.updateError);
  const install = useStore((state) => state.installUpdate);
  const dismiss = useStore((state) => state.dismissUpdate);

  const visible = Boolean(update?.available) && !dismissed;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[140] flex justify-center px-4">
      <AnimatePresence>
        {visible && update && (
          <motion.div
            initial={{ opacity: 0, y: -18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="pointer-events-auto w-[min(560px,100%)] overflow-hidden rounded-xl border border-accent/30 bg-panel/95 shadow-pop backdrop-blur"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-ink">New update available</p>
                <p className="mt-0.5 font-mono text-[10px] text-muted">
                  v{update.currentVersion} → v{update.version} · released {formatDate(update.releasedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void openUrl(
                    `https://github.com/2011navmansh/ModelScope-Dataset-Uploader/releases/tag/v${update.version.replace(/^v/i, "")}`,
                  ).catch(() => undefined)
                }
                title="Open this release's changelog on GitHub"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[11px] font-medium text-muted transition-colors hover:border-accent/40 hover:text-ink"
              >
                <ExternalLink className="h-3 w-3" /> What is new
              </button>
              <button
                type="button"
                onClick={() => void install()}
                disabled={updating}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {updating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {updating ? "Installing…" : "Update now"}
              </button>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss update"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {error && (
              <p className="border-t border-line px-4 py-1.5 text-[10px] text-danger">{error}</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
