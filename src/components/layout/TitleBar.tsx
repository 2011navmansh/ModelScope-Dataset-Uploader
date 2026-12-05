import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Eye, EyeOff, Globe2, Minus, Search, Square, X } from "lucide-react";

import { useStore } from "../../store";
import { api } from "../../lib/api";
import { isTauri } from "../../lib/tauri";
import { BrandMark } from "./Brand";

const VIEW_LABEL: Record<string, string> = {
  uploader: "Dashboard",
  datasets: "Datasets",
  logs: "Transfer logs",
  bandwidth: "Bandwidth",
  settings: "Account & settings",
};

export function TitleBar() {
  const view = useStore((state) => state.view);
  const searchQuery = useStore((state) => state.searchQuery);
  const setSearchQuery = useStore((state) => state.setSearchQuery);
  const privacyMode = useStore((state) => state.privacyMode);
  const togglePrivacy = useStore((state) => state.togglePrivacy);
  const site = useStore((state) => state.session?.site ?? state.settings.Site);
  const appVersion = useStore((state) => state.appVersion);
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    const handle = getCurrentWindow();
    void handle.isMaximized().then(setMaximized);
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("global-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const windowAction = (action: "minimize" | "maximize" | "close") => {
    if (!isTauri()) return;
    const handle = getCurrentWindow();
    if (action === "minimize") void handle.minimize();
    if (action === "close") {
      void api.forceExit().catch(() => {
        void handle.destroy();
      });
    }
    if (action === "maximize") {
      void handle.toggleMaximize().then(() => handle.isMaximized().then(setMaximized));
    }
  };

  return (
    <header
      data-tauri-drag-region
      className="flex h-11 shrink-0 select-none items-center border-b border-line bg-panel/90 px-3 backdrop-blur-xl"
    >
      <div data-tauri-drag-region className="flex w-[228px] shrink-0 items-center gap-2.5 pl-1">
        <BrandMark />
        <span data-tauri-drag-region className="truncate text-[13px] font-semibold tracking-tight text-ink">
          Dataset Uploader
        </span>
        <span data-tauri-drag-region className="ml-1 rounded border border-line px-1.5 py-0.5 font-mono text-[9px] text-faint">
          v{appVersion}
        </span>
      </div>

      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-2 text-[11px] text-faint">
        <span data-tauri-drag-region>Workspace</span>
        <span data-tauri-drag-region className="text-line">/</span>
        <span data-tauri-drag-region className="font-medium text-muted">
          {VIEW_LABEL[view] ?? view}
        </span>
      </div>

      <div className="relative mr-3 w-[240px]">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
        <input
          id="global-search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search uploads…"
          className="h-7 w-full rounded-md border border-line bg-canvas pl-8 pr-12 text-[11px] text-ink placeholder:text-faint focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/10"
        />
        <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-panel px-1 font-mono text-[9px] text-faint">
          Ctrl K
        </kbd>
      </div>

      <button
        type="button"
        onClick={togglePrivacy}
        title={privacyMode ? "Privacy mode ON — sensitive values hidden" : "Privacy mode OFF — reveal sensitive values"}
        className={`mr-2 flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[10px] font-medium transition-colors ${
          privacyMode ? "border-accent/30 bg-accent-soft/60 text-accent" : "border-line bg-canvas text-muted hover:text-ink"
        }`}
      >
        {privacyMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        {privacyMode ? "Private" : "Revealed"}
      </button>

      <div
        title={`Connected to ${site}`}
        className="mr-2 flex h-7 items-center gap-1.5 rounded-md border border-line bg-canvas px-2.5 font-mono text-[10px] tabular text-muted"
      >
        <Globe2 className="h-3.5 w-3.5" />
        {new URL(site).hostname.replace("www.", "")}
      </div>

      <div className="titlebar-controls flex items-center">
        {[
          {
            label: "Minimize",
            title: "Minimize",
            icon: <Minus className="h-3.5 w-3.5" />,
            action: () => windowAction("minimize"),
            danger: false,
          },
          {
            label: maximized ? "Restore" : "Maximize",
            title: maximized ? "Restore" : "Maximize",
            icon: maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />,
            action: () => windowAction("maximize"),
            danger: false,
          },
          {
            label: "Close",
            title: "Close",
            icon: <X className="h-3.5 w-3.5" />,
            action: () => windowAction("close"),
            danger: true,
          },
        ].map((control) => (
          <button
            key={control.label}
            type="button"
            title={control.title}
            aria-label={control.label}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={control.action}
            className={`titlebar-controls flex h-8 w-10 items-center justify-center text-muted transition-colors ${
              control.danger ? "hover:bg-danger hover:text-white" : "hover:bg-raised hover:text-ink"
            }`}
          >
            {control.icon}
          </button>
        ))}
      </div>
    </header>
  );
}
