// Adapted from claude-obsidian scripts/retrieve.py (`chunk_is_current`) at commit 2e545563172f97f02ecaaaab376ceea1246a0583, MIT License, Copyright (c) 2026 AgriciDaniel.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

export function isCurrent(root: string, path: string, indexedHash: string): boolean {
  let text: string;
  try {
    text = readFileSync(join(root, path), "utf8");
  } catch {
    return false;
  }
  return sha256(text.startsWith("﻿") ? text.slice(1) : text) === indexedHash;
}
