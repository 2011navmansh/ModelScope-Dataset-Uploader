/** Strictly the allowed license list from the product brief. */
export const LICENSES = [
  "Apache License 2.0",
  "MIT License",
  "GPL-2.0",
  "GPL-3.0",
  "LGPL-2.1",
  "LGPL-3.0",
  "AFL-3.0",
  "ECL-2.0",
  "CC-BY-4.0",
  "creativeml-openrail-m",
  "CC-BY-NC-ND",
  "agpl-3.0",
  "CC-BY-NC-4.0",
  "CC-BY-NC-SA-4.0",
  "ODC-BY-1.0",
] as const;

export type LicenseName = (typeof LICENSES)[number];

/** Display names are translated to the SPDX identifiers the ModelScope Hub API expects. */
export const LICENSE_SPDX: Record<LicenseName, string> = {
  "Apache License 2.0": "apache-2.0",
  "MIT License": "mit",
  "GPL-2.0": "gpl-2.0",
  "GPL-3.0": "gpl-3.0",
  "LGPL-2.1": "lgpl-2.1",
  "LGPL-3.0": "lgpl-3.0",
  "AFL-3.0": "afl-3.0",
  "ECL-2.0": "ecl-2.0",
  "CC-BY-4.0": "cc-by-4.0",
  "creativeml-openrail-m": "creativeml-openrail-m",
  "CC-BY-NC-ND": "cc-by-nc-nd",
  "agpl-3.0": "agpl-3.0",
  "CC-BY-NC-4.0": "cc-by-nc-4.0",
  "CC-BY-NC-SA-4.0": "cc-by-nc-sa-4.0",
  "ODC-BY-1.0": "odc-by-1.0",
};

const PREFIXES = [
  "dataset-stream",
  "nova-vault",
  "hyper-data",
  "orbit-set",
  "pixel-forge",
  "signal-lake",
  "tensor-bay",
  "quartz-grid",
  "atlas-cache",
  "vector-hub",
  "lumen-archive",
  "echo-field",
];

const SUFFIXES = [
  "x92",
  "8472",
  "192",
  "flux",
  "prime",
  "edge",
  "core",
  "lab",
  "zero",
  "one",
];

export function randomDatasetName(): string {
  const prefix = PREFIXES[Math.floor(Math.random() * PREFIXES.length)];
  const suffix = SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)];
  const digits = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${suffix}-${digits}`;
}

export function randomLicense(): LicenseName {
  return LICENSES[Math.floor(Math.random() * LICENSES.length)];
}

/** ModelScope repo names allow letters, digits, dot, dash and underscore. */
export function normalizeDatasetName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 128);
}
