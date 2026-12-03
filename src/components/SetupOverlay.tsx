import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  FileArchive,
  FileImage,
  FileText,
  Globe2,
  Loader2,
  Scale,
  Search,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";

import { useStore } from "../store";
import { LICENSES, LICENSE_SPDX } from "../lib/names";
import { Button, IconButton } from "./ui";

function iconFor(name: string) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (["zip", "rar", "7z", "tar", "gz", "msi", "exe"].includes(extension)) return FileArchive;
  if (["png", "jpg", "jpeg", "webp", "gif", "dmg"].includes(extension)) return FileImage;
  return FileText;
}

export function SetupOverlay() {
  const files = useStore((state) => state.setupFiles);
  const plan = useStore((state) => state.uploadPlan);
  const cooldown = useStore((state) => state.settings.CommitCooldownSeconds ?? 1);
  const name = useStore((state) => state.setupName);
  const license = useStore((state) => state.setupLicense);
  const creating = useStore((state) => state.creatingDataset);
  const namespace = useStore((state) => state.session?.login ?? "your-account");
  const site = useStore((state) => state.session?.site ?? "https://www.modelscope.ai");
  const setName = useStore((state) => state.setSetupName);
  const randomName = useStore((state) => state.randomName);
  const existingDataset = useStore((state) => state.existingDataset);
  const checkingDataset = useStore((state) => state.checkingDataset);
  const datasetLookupError = useStore((state) => state.datasetLookupError);
  const inspectDatasetName = useStore((state) => state.inspectDatasetName);
  const setLicense = useStore((state) => state.setSetupLicense);
  const cancel = useStore((state) => state.cancelSetup);
  const start = useStore((state) => state.startSetup);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const lookupTimer = useRef<number | undefined>(undefined);

  const changeName = (value: string) => {
    setName(value);
    window.clearTimeout(lookupTimer.current);
    lookupTimer.current = window.setTimeout(() => void inspectDatasetName(value), 450);
  };

  const filtered = useMemo(
    () => LICENSES.filter((item) => item.toLowerCase().includes(query.trim().toLowerCase())),
    [query],
  );

  useEffect(() => {
    if (!files?.length) return;
    setPickerOpen(false);
    setQuery("");
    lookupTimer.current = window.setTimeout(
      () => void inspectDatasetName(useStore.getState().setupName),
      300,
    );
  }, [files, inspectDatasetName]);

  useEffect(() => () => window.clearTimeout(lookupTimer.current), []);

  const closePicker = () => {
    setPickerOpen(false);
    setQuery("");
  };

  const choose = (item: (typeof LICENSES)[number]) => {
    setLicense(item);
    closePicker();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      if (!creating) cancel();
      return;
    }
    if (event.key === "Enter" && !pickerOpen) {
      event.preventDefault();
      event.stopPropagation();
      if (!creating) void start();
    }
  };

  const onPickerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closePicker();
      return;
    }
    if (
      event.key === "Enter" &&
      event.target instanceof HTMLInputElement &&
      filtered.length > 0
    ) {
      event.preventDefault();
      event.stopPropagation();
      choose(filtered[0]);
    }
  };

  const totalBytes = files?.reduce((sum, file) => sum + file.sizeBytes, 0) ?? 0;

  return (
    <>
      <AnimatePresence>
        {files && files.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 p-6 backdrop-blur-[3px]"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Create dataset and upload"
              onKeyDown={onKeyDown}
              initial={{ opacity: 0, scale: 0.97, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 10 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="flex max-h-[86vh] w-[min(760px,calc(100vw-48px))] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-pop"
            >
              <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-accent" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-accent">
                      New dataset
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-[18px] font-semibold tracking-[-0.02em] text-ink">
                    Create &amp; upload
                  </h2>
                  <p className="mt-1 truncate text-[11px] text-muted">
                    {namespace} · {files.length} file{files.length === 1 ? "" : "s"} · public on{" "}
                    {new URL(site).hostname.replace("www.", "")}
                  </p>
                </div>
                <IconButton title="Cancel setup" onClick={cancel} disabled={creating}>
                  <X className="h-4 w-4" />
                </IconButton>
              </div>

              <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto px-6 py-5 md:grid-cols-[0.95fr_1.05fr]">
                <section className="min-w-0">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                    Files in this dataset
                  </h3>
                  <div className="mt-3 max-h-[290px] space-y-1.5 overflow-y-auto pr-1">
                    {files.map((file) => {
                      const Icon = iconFor(file.name);
                      return (
                        <div
                          key={file.path}
                          className="flex items-center gap-2.5 rounded-lg border border-line bg-canvas px-2.5 py-2"
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-raised text-muted">
                            <Icon className="h-3.5 w-3.5" strokeWidth={1.7} />
                          </div>
                          <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink">{file.name}</p>
                          <span className="shrink-0 font-mono text-[10px] tabular text-muted">{file.sizeText}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-line bg-raised/60 px-3 py-2">
                    <span className="text-[11px] text-muted">Ready to upload</span>
                    <span className="font-mono text-[12px] font-semibold tabular text-ink">
                      {files.length} file{files.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-raised/60 px-3 py-2">
                    <span className="text-[11px] text-muted">Total size</span>
                    <span className="font-mono text-[12px] font-semibold tabular text-ink">
                      {(totalBytes / (1024 * 1024)).toFixed(1)} MB
                    </span>
                  </div>

                  <div className="mt-3 rounded-lg border border-accent/25 bg-accent-soft/40 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-accent">Upload plan</span>
                      <span className="font-mono text-[11px] font-semibold tabular text-accent">
                        {plan?.batchSize ?? 1} file{plan?.batchSize === 1 ? "" : "s"} / commit
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-muted">
                      {plan?.estimatedCommits ?? 1} commit
                      {plan?.estimatedCommits === 1 ? "" : "s"} · {cooldown}s cooldown between commits ·
                      automatic E1021 backoff with checkpoint resume.
                    </p>
                  </div>
                </section>

                <section className="min-w-0 space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <label className="text-[11px] font-medium text-ink">Dataset name</label>
                      <span className="font-mono text-[10px] text-faint">a-z · 0-9 · - _ .</span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        value={name}
                        onChange={(event) => changeName(event.target.value)}
                        spellCheck={false}
                        disabled={creating}
                        className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 font-mono text-[12px] text-ink focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/15"
                      />
                      <IconButton
                        title="Roll a new random name"
                        onClick={() => {
                          randomName();
                          window.setTimeout(
                            () => void inspectDatasetName(useStore.getState().setupName),
                            50,
                          );
                        }}
                        disabled={creating}
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                    <p className="mt-1.5 truncate font-mono text-[10px] text-faint">
                      {site.replace(/\/$/, "")}/datasets/{namespace}/{name || "—"}/files
                    </p>
                    <p
                      className={`mt-1.5 text-[10px] ${
                        existingDataset ? "font-medium text-success" : "text-faint"
                      }`}
                    >
                      {checkingDataset
                        ? "Checking ModelScope for this dataset…"
                        : existingDataset
                          ? `Existing dataset found · license ${existingDataset.license || license} · files will be added to it`
                          : datasetLookupError
                            ? `Could not check dataset: ${datasetLookupError}`
                            : "New public dataset will be created."}
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-ink">License</label>
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => setPickerOpen(true)}
                      className="flex h-10 w-full items-center justify-between rounded-lg border border-line bg-canvas px-3 text-left text-[12px] text-ink transition-colors hover:border-accent/40 focus:outline-none focus:ring-2 focus:ring-accent/15"
                    >
                      <span className="truncate font-mono">{license}</span>
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
                    </button>
                    <p className="mt-1.5 text-[10px] text-faint">
                      Click to open the full license picker · {LICENSES.length} allowed licenses
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium text-ink">Visibility</label>
                    <div className="flex h-10 items-center justify-between rounded-lg border border-accent/25 bg-accent-soft/40 px-3">
                      <div className="flex items-center gap-2 text-[12px] font-medium text-accent">
                        <Globe2 className="h-3.5 w-3.5" />
                        Public
                      </div>
                      <span className="font-mono text-[10px] text-accent/80">is_public = true</span>
                    </div>
                    <p className="mt-1.5 text-[10px] leading-relaxed text-faint">
                      Anyone on ModelScope can discover and download this dataset.
                    </p>
                  </div>
                </section>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-line bg-canvas/40 px-6 py-4">
                <p className="min-w-0 flex-1 truncate font-mono text-[10px] text-faint">
                  {namespace}/{name || "—"} · {license}
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={cancel} disabled={creating}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={() => void start()} disabled={creating}>
                    {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {creating
                      ? "Uploading…"
                      : existingDataset
                        ? "Upload to existing"
                        : "Create & Upload"}
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pickerOpen && files && files.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={closePicker}
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Choose a license"
              onKeyDown={onPickerKeyDown}
              onClick={(event) => event.stopPropagation()}
              initial={{ opacity: 0, scale: 0.96, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              transition={{ type: "spring", stiffness: 340, damping: 28 }}
              className="flex max-h-[80vh] w-[min(720px,calc(100vw-48px))] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-pop"
            >
              <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
                <div>
                  <div className="flex items-center gap-2">
                    <Scale className="h-4 w-4 text-accent" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-accent">
                      License library
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-[18px] font-semibold tracking-[-0.02em] text-ink">
                    Choose a license
                  </h2>
                  <p className="mt-1 text-[11px] text-muted">
                    {LICENSES.length} licenses allowed by ModelScope · select one for your new dataset
                  </p>
                </div>
                <IconButton title="Close license picker" onClick={closePicker}>
                  <X className="h-4 w-4" />
                </IconButton>
              </div>

              <div className="px-6 pt-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
                  <input
                    autoFocus
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search licenses by name or SPDX identifier…"
                    className="h-11 w-full rounded-lg border border-line bg-canvas pl-10 pr-3 text-[12px] text-ink placeholder:text-faint focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/15"
                  />
                </div>
                <p className="mt-2 text-[10px] text-faint">
                  Type to filter · press Enter to pick the first match
                </p>
              </div>

              <div className="scroll-thin mt-4 min-h-[220px] flex-1 overflow-y-auto px-6 pb-5">
                {filtered.length === 0 ? (
                  <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
                    <Search className="h-5 w-5 text-faint" />
                    <p className="mt-2 text-[12px] font-medium text-ink">No licenses found</p>
                    <p className="mt-1 text-[11px] text-muted">Try a shorter search term.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {filtered.map((item) => {
                      const selected = item === license;
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => choose(item)}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
                            selected
                              ? "border-accent/40 bg-accent-soft/70 shadow-sm"
                              : "border-line bg-canvas hover:border-accent/30 hover:bg-raised"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className={`truncate text-[12px] font-medium ${selected ? "text-accent" : "text-ink"}`}>
                              {item}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[10px] text-faint">
                              {LICENSE_SPDX[item]}
                            </p>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              selected ? "border-accent bg-accent text-white" : "border-line text-transparent"
                            }`}
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-line bg-canvas/40 px-6 py-4">
                <p className="min-w-0 flex-1 truncate text-[11px] text-muted">
                  Selected: <span className="font-mono text-ink">{license}</span>
                </p>
                <Button variant="primary" onClick={closePicker}>
                  Done
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
