import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, ExternalLink, FileCheck2, Plus, X } from "lucide-react";

import { useStore } from "../store";
import { Button, IconButton } from "./ui";

export function SuccessOverlay() {
  const success = useStore((state) => state.success);
  const dismiss = useStore((state) => state.dismissSuccess);
  const uploadAnother = useStore((state) => state.uploadAnother);
  const copyLink = useStore((state) => state.copyLink);
  const openLink = useStore((state) => state.openLink);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!success) setCopied(false);
  }, [success]);

  useEffect(() => {
    if (!success) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [success, dismiss]);

  return (
    <AnimatePresence>
      {success && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/45 p-6 backdrop-blur-[3px]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Upload complete"
            initial={{ opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 12 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            className="relative w-[min(560px,calc(100vw-48px))] overflow-hidden rounded-2xl border border-line bg-panel px-7 py-8 text-center shadow-pop"
          >
            <div className="pointer-events-none absolute left-1/2 top-[-90px] h-56 w-56 -translate-x-1/2 rounded-full bg-success/10 blur-3xl" />
            <div className="relative flex justify-end">
              <IconButton title="Dismiss" onClick={dismiss} className="h-7 w-7">
                <X className="h-3.5 w-3.5" />
              </IconButton>
            </div>

            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.08 }}
              className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-success/25 bg-success/10 text-success"
            >
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 20, delay: 0.2 }}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-success text-white"
              >
                <Check className="h-5 w-5" strokeWidth={3} />
              </motion.span>
            </motion.div>

            <h2 className="relative mt-5 text-[20px] font-semibold tracking-[-0.02em] text-ink">
              Upload complete
            </h2>
            <p className="relative mt-1.5 text-[12px] leading-relaxed text-muted">
              <span className="font-medium text-ink">{success.fileName}</span> is now live in your public dataset
            </p>

            <div className="relative mt-4 flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2.5 text-left">
              <FileCheck2 className="h-4 w-4 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[11px] text-ink">
                  {success.namespace}/{success.datasetName}
                </p>
                <p className="truncate font-mono text-[10px] text-faint">{success.url}</p>
              </div>
            </div>

            <div className="relative mt-5 flex flex-wrap items-center justify-center gap-2">
              <Button
                variant={copied ? "secondary" : "primary"}
                onClick={() => {
                  void copyLink(success.url);
                  setCopied(true);
                }}
              >
                {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied!" : "Copy Dataset Link"}
              </Button>
              <Button variant="secondary" onClick={() => void openLink(success.url)}>
                <ExternalLink className="h-4 w-4" />
                Open in Browser
              </Button>
              <Button variant="ghost" onClick={uploadAnother}>
                <Plus className="h-4 w-4" />
                Upload Another File
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
