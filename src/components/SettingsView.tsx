import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Globe2,
  KeyRound,
  Loader2,
  LogOut,
  Palette,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

import { BrandMark } from "./layout/Brand";

import { useStore } from "../store";
import { cn } from "../lib/cn";
import { formatDate, secureToken } from "../lib/format";
import { normalizeHex, THEME_PRESETS } from "../lib/theme";
import { speedLimitUnit } from "../lib/speed";
import { SITES } from "../types";
import { Button, Card, Toggle } from "./ui";
import { CustomSpeedInput } from "./CustomSpeedInput";

function AccentColorSettings() {
  const accentColor = useStore((state) => state.accentColor);
  const setAccentColor = useStore((state) => state.setAccentColor);
  const [draft, setDraft] = useState(accentColor);

  useEffect(() => setDraft(accentColor), [accentColor]);

  const pickerValue = normalizeHex(draft) ?? "#3B82F6";

  return (
    <Card className="p-5 lg:col-span-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold text-ink">Theme color</h3>
          <p className="mt-0.5 text-[11px] text-muted">Pick a preset or set any custom accent color</p>
        </div>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-muted">
          <Palette className="h-4 w-4" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {THEME_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setAccentColor(preset.value)}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
              accentColor === preset.value
                ? "border-accent/50 bg-accent-soft/70 text-accent"
                : "border-line bg-canvas text-muted hover:text-ink",
            )}
          >
            <span
              className="h-3 w-3 rounded-full border border-black/10"
              style={{ background: preset.value || "linear-gradient(135deg, #60a5fa, #2563eb)" }}
            />
            {preset.label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2.5">
        <span className="text-[11px] font-medium text-ink">Custom color</span>
        <input
          type="color"
          value={pickerValue}
          onChange={(event) => setAccentColor(event.target.value.toUpperCase())}
          className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent p-0.5"
          aria-label="Custom accent color"
        />
        <input
          value={draft}
          onChange={(event) => {
            const value = event.target.value;
            setDraft(value);
            const hex = normalizeHex(value);
            if (hex) setAccentColor(hex);
          }}
          onBlur={() => setDraft(accentColor)}
          placeholder="#3B82F6"
          className="h-8 w-24 rounded-lg border border-line bg-panel px-2 font-mono text-[11px] text-ink focus:border-accent/60 focus:outline-none"
          aria-label="Accent color hex"
        />
        <span className="text-[10px] text-muted">Applied instantly across the app</span>
      </div>
    </Card>
  );
}

export function SettingsView() {
  const session = useStore((state) => state.session);
  const settings = useStore((state) => state.settings);
  const saveSettings = useStore((state) => state.saveSettings);
  const privacyMode = useStore((state) => state.privacyMode);
  const togglePrivacy = useStore((state) => state.togglePrivacy);
  const logout = useStore((state) => state.logout);
  const update = useStore((state) => state.update);
  const checkingUpdate = useStore((state) => state.checkingUpdate);
  const updating = useStore((state) => state.updating);
  const updateError = useStore((state) => state.updateError);
  const checkForUpdate = useStore((state) => state.checkForUpdate);
  const installUpdate = useStore((state) => state.installUpdate);
  const appVersion = useStore((state) => state.appVersion);
  const site = session?.site ?? settings.Site;

  return (
    <div className="mx-auto w-full max-w-[1440px] px-7 py-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">Account &amp; settings</h1>
        <p className="mt-1 text-[12px] text-muted">Connection, token and local preferences.</p>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[13px] font-semibold text-ink">ModelScope connection</h3>
              <p className="mt-0.5 text-[11px] text-muted">Tokens are site-specific</p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Globe2 className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2">
            {SITES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => void saveSettings({ Site: item.value })}
                className={`flex h-10 items-center justify-center gap-2 rounded-lg border text-[12px] font-medium transition-colors ${
                  site === item.value
                    ? "border-accent/40 bg-accent-soft/70 text-accent"
                    : "border-line bg-canvas text-muted hover:border-accent/25 hover:text-ink"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${site === item.value ? "bg-accent" : "bg-faint"}`} />
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div className="flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-muted" />
              <span className="font-mono text-[11px] text-ink">{secureToken(session?.token ?? "", privacyMode)}</span>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-success">
              <CheckCircle2 className="h-3.5 w-3.5" /> Validated
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void openUrl(`${site.replace(/\/$/, "")}/my/settings/token`).catch(() => undefined)}
              className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
            >
              <ExternalLink className="h-3 w-3" /> Manage SDK tokens
            </button>
            <Button variant="secondary" size="sm" onClick={logout}>
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </Button>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[13px] font-semibold text-ink">Privacy &amp; preferences</h3>
              <p className="mt-0.5 text-[11px] text-muted">Stored locally on this device</p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-muted">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[11px] font-medium text-ink">Privacy mode</p>
              <p className="mt-0.5 text-[10px] text-muted">Hide tokens in the interface</p>
            </div>
            <Toggle on={privacyMode} onChange={togglePrivacy} label="Privacy mode" />
          </div>

          <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[11px] font-medium text-ink">Speed limit</p>
              <p className="mt-0.5 text-[10px] text-muted">Cap throughput per worker</p>
            </div>
            <Toggle
              on={settings.SpeedLimitEnabled}
              onChange={() => void saveSettings({ SpeedLimitEnabled: !settings.SpeedLimitEnabled })}
              label="Speed limit"
            />
          </div>

          <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[11px] font-medium text-ink">Custom speed limit</p>
              <p className="mt-0.5 text-[10px] text-muted">
                Any {speedLimitUnit(settings.SpeedUnit ?? "bytes")} value, decimals supported
              </p>
            </div>
            <CustomSpeedInput className="h-8 w-24" />
          </div>

          <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[11px] font-medium text-ink">Close to tray</p>
              <p className="mt-0.5 text-[10px] text-muted">Keep uploads running when the window is closed</p>
            </div>
            <Toggle
              on={settings.CloseToTray}
              onChange={() => void saveSettings({ CloseToTray: !settings.CloseToTray })}
              label="Close to tray"
            />
          </div>

          <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[11px] font-medium text-ink">Commit cooldown</p>
              <p className="mt-0.5 text-[10px] text-muted">Pause between batch commits · protects against E1021</p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={60}
                value={settings.CommitCooldownSeconds ?? 1}
                onChange={(event) =>
                  void saveSettings({
                    CommitCooldownSeconds: Math.max(0, Math.min(60, Number(event.target.value) || 0)),
                  })
                }
                className="h-8 w-16 rounded-lg border border-line bg-panel px-2 text-right font-mono text-[11px] text-ink focus:border-accent/60 focus:outline-none"
              />
              <span className="text-[10px] text-muted">sec</span>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[11px] font-medium text-ink">Windows privilege mode</p>
              <p className="mt-0.5 text-[10px] text-muted">
                Runs at your normal level so drag &amp; drop from Explorer keeps working. Elevated apps cannot receive file drops.
              </p>
            </div>
            <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[9px] text-faint">STANDARD</span>
          </div>

          <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[11px] font-medium text-ink">Speed units</p>
              <p className="mt-0.5 text-[10px] text-muted">Show measured speeds in bytes or bits</p>
            </div>
            <div className="flex items-center rounded-lg border border-line bg-panel p-0.5">
              {(["bytes", "bits"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => void saveSettings({ SpeedUnit: value })}
                  className={cn(
                    "rounded-md px-2 py-1 text-[10px] font-medium transition-colors",
                    (settings.SpeedUnit ?? "bytes") === value
                      ? "bg-accent-soft/70 text-accent"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {value === "bytes" ? "MB/s" : "Mbps"}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-line bg-raised/60 px-3 py-2.5">
            <p className="text-[10px] leading-relaxed text-muted">
              Session tokens live in the app data directory and are never sent anywhere except the ModelScope
              endpoint selected above. UI preferences use browser localStorage.
            </p>
          </div>
        </Card>

        <AccentColorSettings />

        <Card className="flex flex-wrap items-center gap-4 px-5 py-4 lg:col-span-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-accent/25 bg-accent-soft/60 text-accent">
            <Download className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-ink">Software updates</p>
            <p className="mt-0.5 font-mono text-[10px] text-muted">
              {update?.available
                ? `v${update.currentVersion} → v${update.version} available on GitHub`
                 : `v${update?.currentVersion ?? appVersion} · up to date`}
            </p>
            {update && (
              <p className="mt-1 font-mono text-[10px] text-faint">
                Released {formatDate(update.releasedAt)}
              </p>
            )}
            {updateError && <p className="mt-1 text-[10px] text-danger">{updateError}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void checkForUpdate()}
              disabled={checkingUpdate || updating}
            >
              <RefreshCw className={checkingUpdate ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
              Check now
            </Button>
            {update?.available && (
              <Button variant="primary" size="sm" onClick={() => void installUpdate()} disabled={updating}>
                {updating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {updating ? "Installing…" : "Download & install"}
              </Button>
            )}
          </div>
        </Card>

        <Card className="flex flex-wrap items-center gap-4 px-5 py-4 lg:col-span-2">
          <BrandMark className="h-9 w-9 rounded-[10px]" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-ink">ModelScope Dataset Uploader</p>
            <p className="mt-0.5 text-[11px] text-muted">
              Developed by <span className="font-medium text-accent">Navmansh sen</span> · v{appVersion} · Tauri 2 + React
            </p>
          </div>
          <span className="rounded-full border border-line bg-canvas px-2.5 py-1 font-mono text-[10px] text-faint">
            CREDIT · NAVMANSH SEN
          </span>
        </Card>
      </div>
    </div>
  );
}
