import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Command, Warning } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { assertPlainPath } from "../lib/skills.ts";
import { styleLines, withStyleBlock } from "../lib/style.ts";
import { storedSwitches } from "../lib/switches.ts";

export const configGetCommand: Command = {
  name: "config get",
  usage: "brain config get [<dot.path>] [--json]",
  summary: "Read brain.json, or one value selected by a dot path.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain }) {
    const [path] = args.positionals;
    const value = path === undefined ? brain!.config : readPath(brain!.config, path);
    return { data: path === undefined ? value : { path, value }, human: `${JSON.stringify(value, null, 2)}\n` };
  },
};

export const configSetCommand: Command = {
  name: "config set",
  usage: "brain config set <dot.path> <json-value> [--json]",
  summary: "Set one brain.json value after validating the complete configuration.",
  options: {},
  maxPositionals: 2,
  needsBrain: true,
  async run({ args, brain }) {
    const [path, rawValue] = args.positionals;
    if (path === undefined || rawValue === undefined) {
      throw new BrainError("USAGE", "brain config set needs <dot.path> and <json-value>");
    }
    const segments = parsePath(path);
    refuseRegistryPath(segments);
    if (segments.length === 1 && segments[0] === "schema_version") {
      throw new BrainError("INPUT_INVALID", "schema_version cannot be changed");
    }

    let value: unknown;
    try {
      value = JSON.parse(rawValue);
    } catch (error) {
      throw new BrainError("INPUT_INVALID", `Config value is not JSON: ${error instanceof Error ? error.message : String(error)}`);
    }

    const next = structuredClone(brain!.config);
    const previous = setPath(next, segments, value);
    refuseSwitchChange(brain!.config, next);
    refuseConnectedSpaceLanguage(brain!.config, next);
    const schemas = loadSchemas();
    if (!schemas.brain(next)) {
      throw new BrainError("INPUT_INVALID", `brain.json would be invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
    }
    const style = reachesStyleBlock(segments);
    if (style) await assertPlainPath(brain!.root, "AGENTS.md");
    await atomicWriteFile(brain!.root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
    const warnings: Warning[] = [];
    const files = style ? [{ path: "AGENTS.md", action: await writeStyleBlock(brain!.root, next, warnings) }] : undefined;
    return {
      data: { path, previous: previous ?? null, value, ...(files === undefined ? {} : { files }) },
      warnings,
      human: `${path}: ${JSON.stringify(previous)} → ${JSON.stringify(value)}\n${files === undefined ? "" : `AGENTS.md: ${files[0]!.action}\n`}`,
    };
  },
};

function refuseRegistryPath(segments: readonly string[]): void {
  if (segments[0] !== "databases") return;
  throw new BrainError("INPUT_INVALID", "databases is written only by brain database: the registry holds the user's answers and each database's tag check");
}

function refuseSwitchChange(before: Record<string, unknown>, after: Record<string, unknown>): void {
  const sorted = (config: Record<string, unknown>) => JSON.stringify(Object.entries(storedSwitches(config)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  if (sorted(before) === sorted(after)) return;
  throw new BrainError("INPUT_INVALID", "settings.switches is written only by brain switch on and off: a switch is turned on only by the user's yes");
}

function reachesStyleBlock([first, second]: readonly string[]): boolean {
  return first === "settings" && (second === undefined || second === "style" || second === "language");
}

function refuseConnectedSpaceLanguage(before: Record<string, unknown>, after: Record<string, unknown>): void {
  const notionOf = (config: Record<string, unknown>) => (isRecord(config.notion) ? config.notion : {});
  const spanish = (config: Record<string, unknown>) => notionOf(config).language === "es";
  if (spanish(before) === spanish(after)) return;
  const { databases } = notionOf(before);
  if (!isRecord(databases) || !Object.values(databases).some((id) => typeof id === "string" && id !== "")) return;
  throw new BrainError("INPUT_INVALID", "notion.language can't change while the space is connected: a Notion space keeps the language it was made in");
}

async function writeStyleBlock(root: string, config: Record<string, unknown>, warnings: Warning[]): Promise<string> {
  let text: string;
  try {
    text = await readFile(join(root, "AGENTS.md"), "utf8");
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
    warnings.push({ code: "AGENTS_BLOCK_NOT_FOUND", message: "AGENTS.md is missing; brain.json was written. Run brain upgrade to restore it." });
    return "skipped";
  }
  const written = withStyleBlock(text, styleLines(config));
  if (written === undefined) {
    warnings.push({ code: "AGENTS_BLOCK_NOT_FOUND", message: "AGENTS.md's rules or style markers are missing, out of order or duplicated; brain.json was written, AGENTS.md left unchanged." });
    return "skipped";
  }
  if (written.action !== "unchanged") await atomicWriteFile(root, "AGENTS.md", written.text);
  return written.action;
}

export const configUnsetCommand: Command = {
  name: "config unset",
  usage: "brain config unset <dot.path> [--json]",
  summary: "Remove one brain.json key; a key already absent is success with nothing written.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain }) {
    const [path] = args.positionals;
    if (path === undefined) throw new BrainError("USAGE", "brain config unset needs <dot.path>");
    const segments = parsePath(path);
    refuseRegistryPath(segments);
    if (segments.length === 1 && segments[0] === "schema_version") {
      throw new BrainError("INPUT_INVALID", "schema_version cannot be unset");
    }
    const next = structuredClone(brain!.config);
    let parent: unknown = next;
    for (const segment of segments.slice(0, -1)) parent = isRecord(parent) ? parent[segment] : undefined;
    const final = segments[segments.length - 1]!;
    if (!isRecord(parent) || !Object.hasOwn(parent, final)) return { data: { path, previous: null }, human: `${path}: already absent\n` };
    const previous = parent[final];
    delete parent[final];
    refuseSwitchChange(brain!.config, next);
    refuseConnectedSpaceLanguage(brain!.config, next);
    const schemas = loadSchemas();
    if (!schemas.brain(next)) {
      throw new BrainError("INPUT_INVALID", `brain.json would be invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
    }
    const style = reachesStyleBlock(segments);
    if (style) await assertPlainPath(brain!.root, "AGENTS.md");
    await atomicWriteFile(brain!.root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
    const warnings: Warning[] = [];
    const files = style ? [{ path: "AGENTS.md", action: await writeStyleBlock(brain!.root, next, warnings) }] : undefined;
    return {
      data: { path, previous: previous ?? null, ...(files === undefined ? {} : { files }) },
      warnings,
      human: `${path}: ${JSON.stringify(previous)} → removed\n${files === undefined ? "" : `AGENTS.md: ${files[0]!.action}\n`}`,
    };
  },
};

function readPath(config: Record<string, unknown>, path: string): unknown {
  const segments = parsePath(path);
  let current: unknown = config;
  for (const segment of segments) {
    if (!isRecord(current) || !(segment in current)) {
      throw new BrainError("USAGE", `No configuration value at ${path}`);
    }
    current = current[segment];
  }
  return current;
}

function setPath(config: Record<string, unknown>, segments: readonly string[], value: unknown): unknown {
  let current = config;
  for (const segment of segments.slice(0, -1)) {
    const next = current[segment];
    if (next === undefined) {
      const created: Record<string, unknown> = {};
      current[segment] = created;
      current = created;
    } else if (isRecord(next)) {
      current = next;
    } else {
      throw new BrainError("INPUT_INVALID", `Cannot create ${segments.join(".")}: ${segment} is not an object`);
    }
  }
  const final = segments[segments.length - 1]!;
  const previous = current[final];
  current[final] = value;
  return previous;
}

function parsePath(path: string): string[] {
  const segments = path.split(".");
  if (path === "" || segments.some((segment) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(segment))) {
    throw new BrainError("USAGE", `Invalid configuration path: ${path}`);
  }
  return segments;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
