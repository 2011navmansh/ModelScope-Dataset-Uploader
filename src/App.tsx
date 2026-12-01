import { useEffect } from "react";

import { useStore } from "./store";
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

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#09090b" : "#f7f8fa");
  }, [theme]);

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
