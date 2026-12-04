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

export function speedLimitUnit(unit: SpeedUnit): string {
  return unit === "bits" ? "Mbps" : "MB/s";
}

/** The cap as entered in the UI: MB/s for bytes mode, Mbps for bits mode. */
export function speedLimitValue(kbps: number, unit: SpeedUnit): number {
  if (unit === "bits") return Math.round((kbps * 1024 * 8) / 1_000_000 * 100) / 100;
  return Math.round((kbps / 1024) * 100) / 100;
}

export function speedLimitValueToKBps(value: number, unit: SpeedUnit): number {
  const kbps = unit === "bits" ? (value * 1_000_000) / 8 / 1024 : value * 1024;
  return Math.round(kbps * 10) / 10;
}

export function formatSpeedLimitValue(kbps: number, unit: SpeedUnit): string {
  return speedLimitValue(kbps, unit).toString();
}

export function speedLimitRange(unit: SpeedUnit): [number, number] {
  return [
    speedLimitValue(mbpsToKBps(MIN_SPEED_MBPS), unit),
    speedLimitValue(mbpsToKBps(MAX_SPEED_MBPS), unit),
  ];
}
