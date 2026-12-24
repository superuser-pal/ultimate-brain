import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { isRecord } from "./input.ts";

export type FolderTrust = "trusted" | "not-trusted" | "unknown";

export function claudeConfigFile(env: NodeJS.ProcessEnv, home: string): string {
  const dir = env.CLAUDE_CONFIG_DIR;
  return dir !== undefined && dir !== "" ? join(dir, ".claude.json") : join(home, ".claude.json");
}

export async function folderTrust(root: string, env: NodeJS.ProcessEnv, home: string, windows: boolean): Promise<FolderTrust> {
  let projects: unknown;
  try {
    const parsed: unknown = JSON.parse(await readFile(claudeConfigFile(env, home), "utf8"));
    projects = isRecord(parsed) ? parsed.projects : undefined;
  } catch {
    return "unknown";
  }
  if (!isRecord(projects)) return "unknown";
  const key = (path: string) => {
    const slashed = path.replaceAll("\\", "/").replace(/\/+$/, "");
    return windows ? slashed.toLowerCase() : slashed;
  };
  const trusted = new Set(Object.entries(projects).filter(([, value]) => isRecord(value) && value.hasTrustDialogAccepted === true).map(([path]) => key(path)));
  for (let folder = resolve(root); ; folder = dirname(folder)) {
    if (trusted.has(key(folder)) || (key(folder) === "" && trusted.has("/"))) return "trusted";
    if (dirname(folder) === folder) return "not-trusted";
  }
}
