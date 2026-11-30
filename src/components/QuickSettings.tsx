import { ArrowUpRight, FolderOpen, Link2, Plus, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

import { useStore } from "../store";
import { cn } from "../lib/cn";
import { Card, Toggle } from "./ui";

interface Tile {
  key: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
  on: boolean;
  action: () => void;
}

export function QuickSettings() {
  const privacy = useStore((state) => state.privacyMode);
  const togglePrivacy = useStore((state) => state.togglePrivacy);
  const openFilePicker = useStore((state) => state.openFilePicker);
  const openFolderPicker = useStore((state) => state.openFolderPicker);
  const datasets = useStore((state) => state.datasets);
  const copyLink = useStore((state) => state.copyLink);

  const tiles: Tile[] = [
    {
      key: "privacy",
      title: "Privacy mode",
      subtitle: "Hide tokens in the UI",
      icon: <ShieldCheck size={17} />,
      on: privacy,
      action: togglePrivacy,
    },
    {
      key: "new",
      title: "New dataset",
      subtitle: "Pick files and create",
      icon: <Plus size={17} />,
      on: false,
      action: () => void openFilePicker(),
    },
    {
      key: "folder",
      title: "Add a folder",
      subtitle: "Upload a whole directory",
      icon: <FolderOpen size={17} />,
      on: false,
      action: () => void openFolderPicker(),
    },
    {
      key: "copy",
      title: "Copy last link",
      subtitle: datasets[0] ? datasets[0].Url : "No dataset yet",
      icon: <Link2 size={17} />,
      on: false,
      action: () => {
        if (datasets[0]) void copyLink(datasets[0].Url);
      },
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <Card
          key={tile.key}
          role="button"
          tabIndex={0}
          onClick={tile.action}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") tile.action();
          }}
          className="flex min-h-[88px] cursor-pointer flex-col justify-between p-4 transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between">
            <div
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg border",
                tile.on
                  ? "border-accent/30 bg-accent-soft/70 text-accent"
                  : "border-line bg-raised text-muted",
              )}
            >
              {tile.icon}
            </div>
            {tile.key === "privacy" ? (
              <Toggle on={tile.on} onChange={tile.action} label={tile.title} />
            ) : (
              <ArrowUpRight className="h-3.5 w-3.5 text-faint" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold text-ink">{tile.title}</p>
            <p className="mt-0.5 truncate text-[10px] text-muted">{tile.subtitle}</p>
          </div>
        </Card>
      ))}
    </div>
  );
}
