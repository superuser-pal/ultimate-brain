import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { RULES_BLOCK_LINE } from "../src/commands/recall.ts";
import { serializeNewFile } from "../src/lib/frontmatter.ts";
import { myRules } from "../src/lib/my-rules.ts";
import { brain, initCopy } from "./helpers.ts";

const NOW = "2026-11-08T10:00:00Z";
const AREA = "area-2m7c4h8n";
const OTHER_AREA = "area-5h3k8p2r";
const PROJECT = "prj-9x4t1b7e";

async function put(dir: string, path: string, attributes: Record<string, unknown>, body = ""): Promise<void> {
  await mkdir(dirname(join(dir, path)), { recursive: true });
  await writeFile(join(dir, path), serializeNewFile(attributes, body));
}

async function world(context: TestContext) {
  const parent = await mkdtemp(join(tmpdir(), "brain-recall-list-"));
  context.after(() => rm(parent, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const dir = join(parent, "brain");
  const made = await initCopy(dir, { now: NOW });
  assert.equal(made.code, 0, made.stdout);
  await put(dir, "areas/consulting.md", { id: AREA, type: "area", title: "Consulting", summary: "Client work.", lifecycle: "reviewed", track: ["invoices", "renewals"], created: "2026-09-01", updated: "2026-09-01" });
  await put(dir, "areas/research.md", { id: OTHER_AREA, type: "area", title: "Research", summary: "Reading.", lifecycle: "reviewed", track: ["papers"], created: "2026-09-01", updated: "2026-09-01" });
  await put(dir, "projects/acme-api/project.md", { id: PROJECT, type: "project", title: "Acme API", summary: "The API.", lifecycle: "reviewed", area: AREA, created: "2026-09-01", updated: "2026-09-01" });
  const memory = (id: string, updated: string, reach: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    put(dir, `memories/2026/10/${updated}-${id}.md`, { id, type: "memory", title: `Memory ${id}`, summary: `About ${id}.`, lifecycle: "reviewed", ...reach, confidence: "verified", origin: "acme-api", sources: ["agent:claude-code/2026-10-01-session"], created: updated, updated, ...extra }, "Learned in a session.\n");
  await memory("mem-aaaaaaa1", "2026-10-01", { scope: "general" });
  await memory("mem-aaaaaaa2", "2026-10-03", { scope: "project", projects: [PROJECT] });
  await memory("mem-aaaaaaa3", "2026-10-02", { scope: "area", areas: [OTHER_AREA] });
  await memory("mem-aaaaaaa4", "2026-10-04", { scope: "general" }, { lifecycle: "draft" });
  const agents = await readFile(join(dir, "AGENTS.md"), "utf8");
  await writeFile(join(dir, "AGENTS.md"), `${agents.trimEnd()}\n- Drop folder: ~/Documents/drop/\n* Write minutes in three bullets.\n<!-- not a rule -->\n\n## Notes\n\n- not a rule either\n`);
  const repo = join(parent, "acme-api");
  await mkdir(repo, { recursive: true });
  await writeFile(join(repo, ".brain"), `${JSON.stringify({ area: AREA, project: PROJECT }, null, 2)}\n`);
  return { dir, repo };
}

async function list(dir: string, ...args: string[]) {
  return brain(["recall", "--list", ...args, "--brain", dir, "--now", NOW, "--json"]);
}

test("recall --list gives what the brain uses about the caller: rules, every eligible memory with its reach, and the track lists", async (context) => {
  const { dir, repo } = await world(context);
  const inBrain = await list(dir, "--repo", dir);
  assert.equal(inBrain.code, 0, inBrain.stdout);
  const data = inBrain.json.data;
  assert.deepEqual(Object.keys(data), ["caller", "style", "rules_block", "rules", "rules_apply_here", "memories", "track"]);
  assert.equal(data.caller.brain, true);
  assert.deepEqual(data.style, []);
  assert.equal(data.rules_block, RULES_BLOCK_LINE);
  assert.deepEqual(data.rules, ["Drop folder: ~/Documents/drop/", "Write minutes in three bullets."]);
  assert.equal(data.rules_apply_here, true);
  assert.deepEqual(data.track, [
    { area: AREA, title: "Consulting", track: ["invoices", "renewals"] },
    { area: OTHER_AREA, title: "Research", track: ["papers"] },
  ]);

  const linked = await list(dir, "--repo", repo);
  assert.equal(linked.code, 0, linked.stdout);
  const there = linked.json.data;
  assert.equal(there.caller.brain, false);
  assert.equal(there.rules_apply_here, false);
  assert.deepEqual(there.rules, data.rules, "the rules are given in every folder, for the contradiction check");
  assert.deepEqual(there.memories.map((memory: { id: string }) => memory.id), ["mem-aaaaaaa2", "mem-aaaaaaa1"], "newest first, eligible only, in reach only");
  assert.equal(there.memories[0].scope, "project");
  assert.deepEqual(there.memories[0].projects, [PROJECT]);
  assert.equal("projects" in there.memories[1], false);
  assert.deepEqual(there.track, [{ area: AREA, title: "Consulting", track: ["invoices", "renewals"] }]);
});

test("recall --list takes no budget, limit or query, and stands alone", async (context) => {
  const { dir } = await world(context);
  for (const extra of [["--budget", "400"], ["--limit", "3"], ["--pack"], ["--search", "x"]]) {
    const refused = await list(dir, ...extra);
    assert.equal(refused.json.error.code, "USAGE", extra.join(" "));
  }
});

test("the My rules reader keeps only the lines of the section after the rules block", () => {
  const text = [
    "## My rules", "- before the block, not a rule",
    "<!-- ultimate-brain:rules:end -->", "", "## My rules", "",
    "- one", "  * two  ", "<!-- a", "comment -->", "three <!-- hidden --> stays", "### A heading", "",
    "## Next", "- not mine",
  ].join("\r\n");
  assert.deepEqual(myRules(text), ["one", "two", "three  stays"]);
  assert.deepEqual(myRules("no markers\n## My rules\n- x\n"), []);
  assert.deepEqual(myRules(null), []);
});
