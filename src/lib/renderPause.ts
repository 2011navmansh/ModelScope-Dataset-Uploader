type FrameRequest = { id: number; callback: FrameRequestCallback };

let paused = false;
let nextPausedId = 2_147_483_647;
const pendingFrames = new Map<number, FrameRequestCallback>();
const nativeRequestAnimationFrame = window.requestAnimationFrame.bind(window);
const nativeCancelAnimationFrame = window.cancelAnimationFrame.bind(window);

function resumeFrames(): void {
  if (!pendingFrames.size) return;
  const frames: FrameRequest[] = Array.from(pendingFrames, ([id, callback]) => ({ id, callback }));
  pendingFrames.clear();
  const now = performance.now();
  for (const frame of frames) frame.callback(now);
}

window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
  if (!paused) return nativeRequestAnimationFrame(callback);
  const id = nextPausedId--;
  pendingFrames.set(id, callback);
  return id;
};

window.cancelAnimationFrame = (handle: number): void => {
  if (pendingFrames.delete(handle)) return;
  nativeCancelAnimationFrame(handle);
};

/** Stops all animation frames and CSS animation work while the window is minimized. */
export function setRenderPaused(value: boolean): void {
  if (paused === value) return;
  paused = value;
  document.documentElement.classList.toggle("render-paused", paused);
  if (!paused) resumeFrames();
}

export function isRenderPaused(): boolean {
  return paused;
}
