import { useEffect } from "react";

import { useStore } from "./store";
import { isTauri } from "./lib/tauri";
import { applyAccentColor } from "./lib/theme";
import { TitleBar } from "./components/layout/TitleBar";
import { AppShell } from "./components/layout/AppShell";
import { LoginScreen } from "./components/LoginScreen";
import { SetupOverlay } from "./components/SetupOverlay";
import { SuccessOverlay } from "./components/SuccessOverlay";
import { DragOverlay } from "./components/DragOverlay";
import { ToastStack } from "./components/ToastStack";
import { UpdateBanner } from "./components/UpdateBanner";

export default function App() {
  const initialize = useStore((state) => state.initialize);
  const session = useStore((state) => state.session);
  const theme = useStore((state) => state.theme);
  const accentColor = useStore((state) => state.accentColor);
  const uploads = useStore((state) => state.uploads);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#09090b" : "#f7f8fa");
    applyAccentColor(accentColor, theme);
  }, [theme, accentColor]);

  useEffect(() => {
    const blockRefresh = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === "f5" || ((event.ctrlKey || event.metaKey) && key === "r")) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", blockRefresh, true);
    return () => window.removeEventListener("keydown", blockRefresh, true);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (isTauri()) {
        void useStore.getState().syncWindowMinimized();
        return;
      }
      useStore.getState().setWindowMinimized(document.visibilityState === "hidden");
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    const busy = uploads.some((item) => ["hashing", "uploading", "queued", "paused"].includes(item.status));
    const warnOnUnload = (event: BeforeUnloadEvent) => {
      if (!busy) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnOnUnload);
    return () => window.removeEventListener("beforeunload", warnOnUnload);
  }, [uploads]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-canvas text-ink">
      <TitleBar />
      {session ? <AppShell /> : <LoginScreen />}
      <SetupOverlay />
      <SuccessOverlay />
      <DragOverlay />
      <ToastStack />
      <UpdateBanner />
    </div>
  );
}
