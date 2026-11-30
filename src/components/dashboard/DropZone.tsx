import { motion } from "framer-motion";
import { CloudUpload, FileStack, FolderOpen } from "lucide-react";

import { useStore } from "../../store";
import { Card } from "../ui";

export function DropZone() {
  const dragging = useStore((state) => state.dragging);
  const openFilePicker = useStore((state) => state.openFilePicker);
  const openFolderPicker = useStore((state) => state.openFolderPicker);
  const setupFiles = useStore((state) => state.setupFiles);

  return (
    <Card className="relative flex min-h-[248px] flex-col overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/[0.045] blur-2xl dark:bg-accent/[0.09]" />
      <div className="relative flex items-center justify-between">
        <div>
          <h3 className="text-[13px] font-semibold text-ink">Create a new dataset</h3>
          <p className="mt-0.5 text-[11px] text-muted">Drag files anywhere into the window</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2 py-0.5 text-[10px] text-faint">
          <FileStack className="h-3 w-3" />
          Multi-file
        </span>
      </div>

      <motion.button
        type="button"
        whileHover={{ y: -2 }}
        transition={{ type: "spring", stiffness: 380, damping: 26 }}
        onClick={() => void openFilePicker()}
        className={`group relative mt-4 flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-6 text-center transition-colors ${
          dragging
            ? "border-accent bg-accent-soft/50"
            : "border-line bg-canvas/60 hover:border-accent/45 hover:bg-accent-soft/25"
        }`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/20 bg-accent-soft/60 text-accent shadow-sm transition-transform group-hover:scale-105">
          <CloudUpload className="h-5 w-5" strokeWidth={1.8} />
        </div>
        <p className="mt-3 text-[13px] font-semibold text-ink">
          {dragging ? "Release to add files" : "Drop files to create a dataset"}
        </p>
        <p className="mt-1 max-w-[300px] text-[11px] leading-relaxed text-muted">
          Single files, multiple files or whole folders — any file type. We&apos;ll generate the name and license.
        </p>
        <span className="mt-4 inline-flex h-8 items-center gap-2 rounded-lg bg-accent px-3 text-[12px] font-medium text-white shadow-sm">
          <FolderOpen className="h-3.5 w-3.5" />
          Browse files
        </span>
      </motion.button>

      <div className="relative mt-3 flex items-center justify-between text-[10px] text-faint">
        <button
          type="button"
          onClick={() => void openFolderPicker()}
          className="inline-flex items-center gap-1 transition-colors hover:text-accent"
        >
          <FolderOpen className="h-3 w-3" />
          Choose a folder instead
        </button>
        <span className="font-mono">{setupFiles?.length ? `${setupFiles.length} file(s) staged` : "All file types"}</span>
      </div>
    </Card>
  );
}
