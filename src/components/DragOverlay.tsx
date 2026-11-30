import { AnimatePresence, motion } from "framer-motion";
import { CloudUpload, FileStack } from "lucide-react";

import { useStore } from "../store";

export function DragOverlay() {
  const dragging = useStore((state) => state.dragging);
  const signedIn = Boolean(useStore((state) => state.session));

  return (
    <AnimatePresence>
      {dragging && signedIn && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-canvas/55 backdrop-blur-md"
        >
          <div className="absolute inset-4 rounded-[20px] border-2 border-dashed border-accent/45" />
          <motion.div
            initial={{ scale: 0.88, y: 22, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 24 }}
            className="relative flex w-[380px] flex-col items-center rounded-2xl border border-accent/25 bg-panel/95 px-8 py-9 text-center shadow-glow"
          >
            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ repeat: Infinity, duration: 2.1, ease: "easeInOut" }}
              className="flex h-16 w-16 items-center justify-center rounded-2xl border border-accent/25 bg-accent-soft/70 text-accent shadow-sm"
            >
              <CloudUpload className="h-8 w-8" strokeWidth={1.6} />
            </motion.div>
            <p className="mt-5 text-[17px] font-semibold tracking-tight text-ink">
              Drop files to create dataset
            </p>
            <p className="mt-2 max-w-[270px] text-[12px] leading-relaxed text-muted">
              Release to configure the name, license and files for your public ModelScope dataset.
            </p>
            <div className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-3 py-1 text-[10px] text-muted">
              <FileStack className="h-3 w-3" /> Files, folders or multiple selections
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
