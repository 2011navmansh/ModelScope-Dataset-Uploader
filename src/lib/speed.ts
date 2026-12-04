import type { SpeedUnit } from "./format";

export const SPEED_PRESETS_MBPS = [5, 10];
export const MIN_SPEED_MBPS = 0.1;
export const MAX_SPEED_MBPS = 1000;

export function mbpsToKBps(mbps: number): number {
  return Math.round(mbps * 1024 * 10) / 10;
}

export function kbpsToMbps(kbps: number): number {
  return Math.round((kbps / 1024) * 100) / 100;
}

export function formatSpeedLimitMbps(kbps: number): string {
  return kbpsToMbps(kbps).toString();
}

export function isPresetSpeed(kbps: number): boolean {
  return SPEED_PRESETS_MBPS.some((mbps) => Math.abs(kbps - mbpsToKBps(mbps)) < 0.01);
}
