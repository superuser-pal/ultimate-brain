import assert from "node:assert/strict";
import { cpSync, rmSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TestContext } from "node:test";

import { openBrain } from "../src/lib/brain.ts";
import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import type { Pull } from "../src/lib/sync-pull.ts";
import { brain, fixtureCopy, type CliRun } from "./helpers.ts";
import { pull } from "./pull-fixture.ts";

export const NOW = "2026-12-10T09:00:00Z";
export const EDITED = "2026-12-10T08:00:00Z";
export const PROJECT = "prj-9x4t1b7e";
export const PROJECT_PATH = "projects/acme-website/project.md";
export const PROJECT_PAGE = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
export const MARIA = "per-3h8w2n6c";
export const MARIA_PATH = "knowledge/people/maria-lopez.md";
export const MARIA_PAGE = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
export const SUMMARY = "Rebuild of Acme's marketing website, launching February 2027.";

export const at = (minutes: number): string => new Date(Date.parse(NOW) + minutes * 60_000).toISOString().replace(".000Z", "Z");

export const projectRow = (properties: Record<string, unknown> = {}) => ({ database: "projects", page_id: PROJECT_PAGE, last_edited: EDITED, properties: { "Brain ID": PROJECT, Name: "Acme website", Summary: SUMMARY, ...properties } });
export const mariaRow = (properties: Record<string, unknown> = {}) => ({ database: "people", page_id: MARIA_PAGE, last_edited: EDITED, properties: { "Brain ID": MARIA, Name: "Maria López", ...properties } });

export async function bench(context: TestContext) {
  const dir = await fixtureCopy(context);
  let counter = 0;
  const file = async (value: unknown): Promise<string> => {
    const path = join(dir, "..", `file-${counter += 1}.json`);
    await writeFile(path, JSON.stringify(value));
    return path;
  };
  const run = (args: string[], now = NOW): Promise<CliRun> => brain([...args, "--brain", dir, "--now", now, "--json"]);
  const ok = async (args: string[], now = NOW): Promise<any> => {
    const result = await run(args, now);
    assert.equal(result.code, 0, `${args.join(" ")}: ${result.stdout}`);
    return result.json.data;
  };
  const edit = async (path: string, change: (attributes: Record<string, any>) => void): Promise<void> => {
    const document = parseFrontmatter(await readFile(join(dir, path), "utf8"));
    change(document.attributes);
    await writeFile(join(dir, path), serializeFrontmatter(document));
  };
  const snapshot = async (rows: unknown[], readAt = NOW): Promise<string> => {
    const output = join(dir, "..", `snapshot-${counter += 1}.json`);
    const read = await pull(dir, readAt, rows, output);
    assert.equal(read.code, 0, read.stdout);
    return output;
  };
  const planned = async (rows: unknown[], readAt = NOW): Promise<{ path: string; plan: any; snapshot: string }> => {
    const taken = await snapshot(rows, readAt);
    const plan = await ok(["sync", "plan", "--input", taken], readAt);
    return { path: await file(plan), plan, snapshot: taken };
  };
  const refused = async (args: string[], now = NOW): Promise<[string, string | undefined]> => {
    const result = await run(args, now);
    assert.equal(result.json.ok, false, result.stdout);
    return [result.json.error.code, result.json.error.details?.reason];
  };
  const configure = async (change: (config: Record<string, any>) => void): Promise<void> => {
    const path = join(dir, "brain.json");
    const config = JSON.parse(await readFile(path, "utf8"));
    change(config);
    await writeFile(path, JSON.stringify(config, null, 2));
  };
  const kept = join(dir, "..", "kept");
  return {
    dir, file, run, ok, edit, snapshot, planned, refused, configure,
    root: (await openBrain({ brainFlag: dir, env: {} })).root,
    attributes: async (path: string) => parseFrontmatter(await readFile(join(dir, path), "utf8")).attributes as Record<string, any>,
    record: async (): Promise<Pull> => JSON.parse(await readFile(join(dir, "_runs", "sync.json"), "utf8")),
    log: () => readFile(join(dir, "log", "2026-12.md"), "utf8").catch(() => ""),
    publishedSummary: () => edit(PROJECT_PATH, (a) => { a.notion_published = { Name: "Acme website", Summary: SUMMARY, "Brain ID": PROJECT }; }),
    keep: () => cpSync(dir, kept, { recursive: true }),
    restore: () => { rmSync(dir, { recursive: true, force: true }); cpSync(kept, dir, { recursive: true }); },
  };
}

export type Bench = Awaited<ReturnType<typeof bench>>;
