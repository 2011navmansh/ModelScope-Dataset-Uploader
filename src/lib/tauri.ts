/** True only inside the Tauri WebView; lets the UI render in a plain browser for demos. */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}
