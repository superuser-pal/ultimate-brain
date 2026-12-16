import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parseFrontmatter } from "./frontmatter.ts";
import { byteOrder, TREES } from "./skills-snapshot.ts";
import { folderNames } from "./tree-files.ts";

export interface Competing { kind: "duplicate" | "global" | "plugin"; name: string; path: string }

const GLOBAL_FOLDERS = [".claude/skills", ".agents/skills", ".codex/skills"];
const PLUGIN = "ultimate-brain@ultimate-brain";

export interface CompetingOptions {
  treeRoot: string;
  names: readonly string[];
  home: string | undefined;
  brainRoot: string;
  brainSettings?: string | null;
}

export function competingCopies(options: CompetingOptions): Competing[] {
  const names = new Set(options.names);
  const out: Competing[] = [];
  if (names.size > 0) {
    for (const tree of TREES) {
      const folders = folderNames(join(options.treeRoot, tree));
      for (const folder of folders) {
        const name = pinnedName(names, frontmatterName(join(options.treeRoot, tree, folder, "SKILL.md"))) ?? pinnedName(names, folder);
        if (name === undefined || name === folder) continue;
        const itself = name.toLowerCase() === folder.toLowerCase() && !folders.includes(name);
        if (!itself) out.push({ kind: "duplicate", name, path: `${tree}/${folder}` });
      }
    }
  }
  const home = options.home === undefined || options.home === "" ? undefined : options.home;
  if (home !== undefined) {
    for (const name of names) {
      for (const folder of GLOBAL_FOLDERS) {
        try { lstatSync(join(home, folder, name)); } catch { continue; }
        out.push({ kind: "global", name, path: `~/${folder}/${name}` });
      }
    }
    if (pluginEnabled(readOptional(join(home, ".claude", "settings.json")))) out.push({ kind: "plugin", name: "ultimate-brain", path: "~/.claude/settings.json" });
  }
  const brainSettings = options.brainSettings === undefined ? readOptional(join(options.brainRoot, ".claude", "settings.json")) : options.brainSettings;
  if (pluginEnabled(brainSettings)) out.push({ kind: "plugin", name: "ultimate-brain", path: ".claude/settings.json" });
  return out.sort((a, b) => byteOrder(a.path, b.path) || byteOrder(a.kind, b.kind) || byteOrder(a.name, b.name));
}

function pinnedName(names: ReadonlySet<string>, found: string | undefined): string | undefined {
  return found === undefined ? undefined : [...names].find((name) => name.toLowerCase() === found.toLowerCase());
}

function frontmatterName(path: string): string | undefined {
  try {
    const name = parseFrontmatter(readFileSync(path, "utf8")).attributes.name;
    return typeof name === "string" ? name : undefined;
  } catch {
    return undefined;
  }
}

function readOptional(path: string): string | null {
  try { return lstatSync(path).isFile() ? readFileSync(path, "utf8") : null; } catch { return null; }
}

function pluginEnabled(text: string | null): boolean {
  if (text === null) return false;
  try {
    const value = JSON.parse(text) as unknown;
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    const plugins = (value as Record<string, unknown>).enabledPlugins;
    return typeof plugins === "object" && plugins !== null && !Array.isArray(plugins) && (plugins as Record<string, unknown>)[PLUGIN] === true;
  } catch {
    return false;
  }
}

export function competingMessage(copy: Competing): string {
  if (copy.kind === "plugin") return `the retired ultimate-brain plugin is enabled in ${copy.path}; disable it`;
  if (copy.kind === "global") return `${copy.path} competes with the pinned skill ${copy.name}; remove it`;
  return `${copy.path} and ${copy.path.slice(0, copy.path.lastIndexOf("/"))}/${copy.name} both define the skill ${copy.name}, and neither is your version of the other: rename one, or remove it`;
}
