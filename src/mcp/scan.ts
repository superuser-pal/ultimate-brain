import { homedir } from "node:os";

import type { Brain } from "../lib/brain.ts";
import { configTerms, scanText, type ScanKind } from "../lib/private-scan.ts";

export type Scan = (value: unknown) => ScanKind[];

export function scanFor(brain: Brain): Scan {
  const terms = configTerms(brain.config, homedir());
  return (value) => {
    const found = new Set(stringsOf(value).flatMap((text) => scanText(text, terms, []).map(({ kind }) => kind)));
    return [...found].sort();
  };
}

function stringsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value !== "object" || value === null) return [];
  return Object.values(value).flatMap(stringsOf);
}
