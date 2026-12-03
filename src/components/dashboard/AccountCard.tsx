import { openUrl } from "@tauri-apps/plugin-opener";
import { ArrowUpRight, CircleCheck, KeyRound, LogOut } from "lucide-react";

import { useStore } from "../../store";
import { secureToken } from "../../lib/format";
import { Button, Card } from "../ui";

export function AccountCard() {
  const session = useStore((state) => state.session);
  const logout = useStore((state) => state.logout);
  const privacyMode = useStore((state) => state.privacyMode);
  const site = session?.site ?? "https://www.modelscope.ai";

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-[11px] font-bold uppercase text-accent">
          {(session?.login ?? "ms").slice(0, 2)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-ink">{session?.login ?? "ModelScope user"}</p>
          <p className="mt-0.5 text-[11px] text-muted">
            Connected with SDK token · {new URL(site).hostname.replace("www.", "")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void openUrl(`${site.replace(/\/$/, "")}/my/settings/token`).catch(() => undefined)}
          className="rounded p-1 text-faint transition-colors hover:text-accent"
          aria-label="Open ModelScope token settings"
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-3.5 w-3.5 text-muted" />
          <span className="font-mono text-[11px] text-ink">{secureToken(session?.token ?? "", privacyMode)}</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-success">
          <CircleCheck className="h-3.5 w-3.5" /> Active
        </span>
      </div>

      <div className="mt-3 flex justify-end">
        <Button variant="secondary" size="sm" onClick={logout}>
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </Button>
      </div>
    </Card>
  );
}
