import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";

import { serializeNewFile } from "../src/lib/frontmatter.ts";
import { passageHash } from "../src/lib/selection.ts";
import { brain, fixtureCopy } from "./helpers.ts";

export const PROJECT = "prj-9x4t1b7e";
export const AREA = "area-2m7c4h8n";
const OTHER_PROJECT = "prj-4w7c2n9x";
export const INPUT = "11111111-2222-4333-8444-555555555555";
const LIVE = "The vendor stays Acme.";
const EXCLUDED = "The quokka budget is 40k.";
export const LIVE_LINE = `${LIVE} ^[src-ex1a3b4c#¶1:${passageHash(LIVE)}]\n`;
export const EXCLUDED_LINE = `${EXCLUDED} ^[src-ex1a3b4c#¶2:${passageHash(EXCLUDED)}]\n`;
export const EXCLUDED_WORD = "quokka";
export const PARTLY_WITHHELD = "dec-bbbb0001";
export const PROPOSAL = "prp-1q5w8e3r";
export const MEMORY = { general: "mem-aaaaaaa1", project: "mem-aaaaaaa2", otherProject: "mem-aaaaaaa3", draft: "mem-aaaaaaa4", superseded: "mem-aaaaaaa5" };

export async function put(dir: string, path: string, attributes: Record<string, unknown>, body: string): Promise<void> {
  await mkdir(dirname(join(dir, path)), { recursive: true });
  await writeFile(join(dir, path), serializeNewFile(attributes, body));
}

async function memory(dir: string, id: string, summary: string, extra: Record<string, unknown>): Promise<void> {
  await put(dir, `memories/2026/12/2026-12-01-${id}.md`, {
    id, type: "memory", title: summary, summary, lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api",
    sources: ["agent:claude-code/2026-12-01-session"], created: "2026-12-01", updated: "2026-12-01", ...extra,
  }, "Learned in a session.\n");
}

async function extract(dir: string, id: string, version: number, paragraphs: readonly string[]): Promise<void> {
  await put(dir, `sources/notion/2026-12-01-vendor-extract-v${version}.md`, {
    id, type: "source", title: `Vendor extract v${version}`, source_key: `notion:${INPUT}`, kind: "minutes", extract: true, extract_of: INPUT, extract_version: version,
    ...(version === 1 ? {} : { replaces: "src-ex1a3b4c" }), transcript_hash: "a".repeat(64), selection: [{ id: "s1", effective: "use" }],
    passages: paragraphs.map((text, index) => ({ n: index + 1, hash: passageHash(text) })), captured: "2026-12-01T09:00:00Z", content_hash: "b".repeat(64),
  }, paragraphs.map((text, index) => `<!-- passage ¶${index + 1} item s1 -->\n${text}\n`).join("\n"));
}

export async function answersWorld(context: TestContext): Promise<{ dir: string; repo: string }> {
  const dir = await fixtureCopy(context);
  const parent = await mkdtemp(join(tmpdir(), "brain-answers-"));
  context.after(() => rm(parent, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const repo = join(parent, "acme-api");
  await mkdir(repo);
  await writeFile(join(repo, ".brain"), JSON.stringify({ project: PROJECT, area: AREA }));

  await memory(dir, MEMORY.general, "Ask before a database migration", {});
  await memory(dir, MEMORY.project, "The staging database resets nightly", { scope: "project", projects: [PROJECT], confidence: "inferred" });
  await memory(dir, MEMORY.otherProject, "The wombat database is shared", { scope: "project", projects: [OTHER_PROJECT] });
  await memory(dir, MEMORY.draft, "The draft database rule", { lifecycle: "draft" });
  await memory(dir, MEMORY.superseded, "Migrate the database on Fridays", { relations: [{ type: "superseded_by", target: MEMORY.general }] });
  await extract(dir, "src-ex1a3b4c", 1, [LIVE, EXCLUDED]);
  await extract(dir, "src-ex2a3b4c", 2, [LIVE]);
  await mkdir(join(dir, "_suppressions"), { recursive: true });
  await writeFile(join(dir, "_suppressions", `${INPUT}.json`), JSON.stringify({ input: INPUT, records: [{ version: 2, passages: [{ extract_of: INPUT, transcript_hash: "a".repeat(64), n: 2 }], full_copies: [], status: "active" }] }));
  await put(dir, "knowledge/decisions/2026-12-01-quokka-budget.md", {
    id: PARTLY_WITHHELD, type: "decision", title: "The quokka budget", summary: "The quokka budget is 40k.", lifecycle: "reviewed", assessment: "accepted", date: "2026-12-01",
    sources: ["src-ex1a3b4c"], lineage_cleared: [INPUT], created: "2026-12-01", updated: "2026-12-01",
  }, `## Decision\n${LIVE_LINE}${EXCLUDED_LINE}`);
  return { dir, repo };
}

export const ANSWERS: readonly (readonly string[])[] = [
  ["query", "--candidates", "what did we decide about auth with Acme", "--limit", "3"],
  ["query", "--candidates", "vendor database", "--types", "decision,view,memory,source", "--limit", "8"],
  ["query", "--read", ["dec-7k2m9q4x", PARTLY_WITHHELD, PROPOSAL, "dec-zzzzzzzz", ...Object.values(MEMORY)].join(",")],
  ["query", "--read", `${MEMORY.superseded},${MEMORY.draft},dec-2p9f6h1r`, "--historical"],
  ["recall", "--pack", "--task", "migrate the database"],
  ["recall", "--pack", "--budget", "200"],
  ["recall", "--search", "database"],
  ["recall", "--search", "database", "--include-superseded", "--limit", "5"],
  ["recall", "--list"],
];

export async function recordedAnswer(args: readonly string[], dir: string, repo: string) {
  const all = [...args, "--repo", repo, "--brain", dir];
  const human = await brain(all);
  const json = await brain([...all, "--json"]);
  return { args, code: json.code, stdout: human.stdout, stderr: human.stderr, data: json.json.data, warnings: json.json.warnings };
}
