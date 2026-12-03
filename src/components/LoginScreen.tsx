import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CircleCheck,
  CloudUpload,
  Database,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";

import { useStore } from "../store";
import { secureToken } from "../lib/format";
import { SITES, type SavedAccount } from "../types";
import { BrandMark } from "./layout/Brand";
import { Button, Input } from "./ui";

export function LoginScreen() {
  const session = useStore((state) => state.session);
  const signingIn = useStore((state) => state.signingIn);
  const status = useStore((state) => state.loginStatus);
  const accounts = useStore((state) => state.accounts);
  const savedSite = useStore((state) => state.settings.Site);
  const privacyMode = useStore((state) => state.privacyMode);
  const loginWithToken = useStore((state) => state.loginWithToken);
  const switchAccount = useStore((state) => state.switchAccount);
  const appVersion = useStore((state) => state.appVersion);

  const [token, setToken] = useState("");
  const [site, setSite] = useState(savedSite);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (savedSite) setSite(savedSite);
  }, [savedSite]);

  if (session) return null;

  const submit = () => void loginWithToken(token, site);
  const tokenPage = `${site.replace(/\/$/, "")}/my/settings/token`;

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-canvas px-8 py-8">
      <div className="grid w-full max-w-[960px] overflow-hidden rounded-2xl border border-line bg-panel shadow-pop md:grid-cols-[0.9fr_1.1fr]">
        <div className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-raised/60 p-8 md:flex">
          <div className="pointer-events-none absolute -left-20 top-10 h-64 w-64 rounded-full bg-accent/[0.07] blur-3xl" />
          <div className="relative">
            <BrandMark className="h-9 w-9 rounded-[10px]" />
            <h2 className="mt-8 max-w-[260px] text-[24px] font-semibold leading-[1.2] tracking-[-0.03em] text-ink">
              Publish datasets without the busywork.
            </h2>
            <p className="mt-3 max-w-[270px] text-[12px] leading-relaxed text-muted">
              Connect once. Drop files, name the dataset, and let the upload engine handle the rest.
            </p>
          </div>
          <div className="relative mt-10 space-y-4">
            {[
              { icon: KeyRound, text: "Authenticate with your SDK token" },
              { icon: Database, text: "Create public datasets in one click" },
              { icon: Gauge, text: "Watch live speed, progress and ETA" },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-panel text-accent">
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                </div>
                <span className="text-[11px] text-muted">{text}</span>
              </div>
            ))}
          </div>
          <p className="relative mt-10 font-mono text-[10px] text-faint">
            MODELSCOPE DATASET UPLOADER · NAVMANSH SEN · v{appVersion}
          </p>
        </div>

        <div className="p-8">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="flex items-center gap-2 text-[11px] font-medium text-accent">
              <ShieldCheck className="h-3.5 w-3.5" />
              First-time setup
            </div>
            <h1 className="mt-2 text-[20px] font-semibold tracking-[-0.02em] text-ink">
              Connect your ModelScope account
            </h1>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Paste an SDK token with write permission. The token is validated against{" "}
              <span className="font-mono text-ink">/openapi/v1/users/me</span> and stored on this device only.
            </p>

            <div className="mt-5">
              <label className="mb-2 block text-[12px] font-medium text-ink">ModelScope site</label>
              <div className="grid grid-cols-1 gap-2">
                {SITES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    disabled={signingIn}
                    onClick={() => setSite(item.value)}
                    className={`flex h-10 items-center justify-center gap-2 rounded-lg border text-[12px] font-medium transition-colors ${
                      site === item.value
                        ? "border-accent/40 bg-accent-soft/70 text-accent"
                        : "border-line bg-canvas text-muted hover:border-accent/25 hover:text-ink"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${site === item.value ? "bg-accent" : "bg-faint"}`}
                    />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-baseline justify-between">
                <label className="text-[12px] font-medium text-ink">ModelScope Access Token</label>
                <span className="font-mono text-[10px] text-faint">SDK token · ms-…</span>
              </div>
              <div className="relative">
                <Input
                  type={revealed ? "text" : "password"}
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") submit();
                  }}
                  placeholder="ms-xxxxxxxxxxxxxxxx"
                  disabled={signingIn}
                  spellCheck={false}
                  className="pr-10 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setRevealed((value) => !value)}
                  title={revealed ? "Hide token" : "Reveal token"}
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-faint transition-colors hover:bg-raised hover:text-ink"
                >
                  {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
              <div className="flex items-center gap-2">
                <CloudUpload className="h-3.5 w-3.5 text-muted" />
                <div>
                  <p className="text-[11px] font-medium text-ink">Test connection before entering</p>
                  <p className="font-mono text-[10px] text-faint">GET /openapi/v1/users/me</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-success">
                <CircleCheck className="h-3.5 w-3.5" /> Always on
              </span>
            </div>

            <p className="mt-3 min-h-[32px] text-[11px] leading-relaxed text-muted">{status}</p>

            <div className="mt-3 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void openUrl(tokenPage)}
                className="text-[11px] text-accent hover:underline"
              >
                Get your ModelScope Access Token here
              </button>
              <Button variant="primary" size="lg" onClick={submit} disabled={signingIn} className="min-w-[150px]">
                {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {signingIn ? "Validating…" : "Validate & continue"}
                {!signingIn && <ArrowRight className="h-4 w-4" />}
              </Button>
            </div>

            {accounts.length > 0 && (
              <div className="mt-6 border-t border-line pt-4">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-ink">
                  <KeyRound className="h-3.5 w-3.5 text-muted" />
                  Saved accounts
                </div>
                <div className="scroll-thin max-h-[150px] space-y-1.5 overflow-y-auto">
                  {accounts.map((account: SavedAccount) => (
                    <div key={`${account.Token}-${account.Site}`} className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={() => void switchAccount(account)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-line bg-canvas px-3 py-2 text-left transition-colors hover:bg-raised"
                      >
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-[10px] font-bold uppercase text-accent">
                          {account.Login.slice(0, 2)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-medium text-ink">{account.Login}</p>
                          <p className="truncate font-mono text-[9px] text-faint">
                            {new URL(account.Site || savedSite).hostname.replace("www.", "")} ·{" "}
                            {secureToken(account.Token, privacyMode)}
                          </p>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-faint" />
                      </button>
                      <button
                        type="button"
                        title="Remove saved account"
                        onClick={() => void useStore.getState().removeSavedAccount(account.Token)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-danger/10 hover:text-danger"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
