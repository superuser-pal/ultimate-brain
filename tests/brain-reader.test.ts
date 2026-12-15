import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { brain, fixtureCopy, initCopy } from "./helpers.ts";

const REPO = join(import.meta.dirname, "..");
const READER = ".claude/agents/brain-reader.md";
const TEMPLATE = join(REPO, "templates/brain", READER);
const NOW = "2026-12-07T09:30:00Z";
const TOOLS = "Read, mcp__claude_ai_Gmail__get_message";

async function readersOfTheContract(): Promise<string[]> {
  const spec = await readFile(join(REPO, "spec/capture-and-review.md"), "utf8");
  const section = spec.slice(spec.indexOf("### 16.1 Which sub-agents"), spec.indexOf("### 16.2"));
  return section.split("\n").filter((line) => line.startsWith("|")).map((line) => line.split("|"))
    .filter((cells) => /^\s*yes\b/.test(cells[2] ?? ""))
    .map((cells) => /`([a-z-]+)`/.exec(cells[1]!)![1]!);
}

function limitProblems(name: string, text: string): string[] {
  const { attributes } = parseFrontmatter(text);
  return [
    ...(attributes.name === name ? [] : ["name"]),
    ...(typeof attributes.description === "string" && attributes.description !== "" ? [] : ["description"]),
    ...(attributes.tools === TOOLS ? [] : ["tools"]),
    ...Object.keys(attributes).filter((key) => !["name", "description", "tools"].includes(key)),
  ];
}

test("every sub-agent the contract names as a reader of source text has reading tools only", async () => {
  const readers = await readersOfTheContract();
  assert.deepEqual(readers, ["brain-reader"]);
  for (const name of readers) assert.deepEqual(limitProblems(name, await readFile(join(REPO, `templates/brain/.claude/agents/${name}.md`), "utf8")), [], name);
});

test("the tool limit fails on a reader with a shell, a writing, a network or another MCP tool, with no tools key, or with a key that adds tools", async () => {
  const shipped = await readFile(TEMPLATE, "utf8");
  for (const tool of ["Bash", "Write", "Edit", "WebFetch", "WebSearch", "mcp__notion", "mcp__claude_ai_Gmail__get_thread", "mcp__claude_ai_Gmail__search_threads", "mcp__claude_ai_Gmail__send_message", "mcp__claude_ai_Gmail"]) {
    assert.deepEqual(limitProblems("brain-reader", shipped.replace(`tools: ${TOOLS}`, `tools: ${TOOLS}, ${tool}`)), ["tools"], tool);
  }
  assert.deepEqual(limitProblems("brain-reader", shipped.replace(`tools: ${TOOLS}\n`, "")), ["tools"]);
  assert.deepEqual(limitProblems("brain-reader", shipped.replace(`tools: ${TOOLS}`, "tools: Read")), ["tools"]);
  for (const key of ["memory: project", "mcpServers: [notion]", "skills: [brain-ingest]", "hooks: {}", "permissionMode: bypassPermissions"]) {
    assert.deepEqual(limitProblems("brain-reader", shipped.replace(`tools: ${TOOLS}\n`, `tools: ${TOOLS}\n${key}\n`)), [key.split(":")[0]], key);
  }
});

test("init gives a brain the reader; lint flags it edited or missing; upgrade asks about the edit, and writes back a missing one and nothing else", async (context) => {
  const root = await mkdtemp(join(tmpdir(), "brain-reader-"));
  context.after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const dir = join(root, "brain");
  assert.equal((await initCopy(dir, { now: NOW })).code, 0);
  const path = join(dir, READER);
  const shipped = await readFile(TEMPLATE, "utf8");
  const issues = async () => (await brain(["lint", "--brain", dir, "--json"])).json.data.issues.filter((issue: any) => issue.path === READER).map((issue: any) => [issue.severity, issue.rule]);
  const upgrade = async () => (await brain(["upgrade", "--brain", dir, "--now", NOW, "--json"])).json;
  assert.equal(await readFile(path, "utf8"), shipped);
  assert.deepEqual(await issues(), []);

  await writeFile(path, shipped.replace("tools: Read", "tools: Read, Bash"));
  assert.deepEqual(await issues(), [["error", "product-file"]]);
  assert.deepEqual((await upgrade()).error.details.items.map((item: any) => [item.kind, item.paths]), [["sub_agent_edited", [READER]]]);

  await rm(path);
  assert.deepEqual(await issues(), [["error", "product-file"]]);
  assert.deepEqual((await upgrade()).data.files, [{ path: READER, action: "created" }]);
  assert.deepEqual((await upgrade()).data.files, []);
});

test("upgrade refuses a reader's path that is a link or a folder", async (context) => {
  const dir = await fixtureCopy(context);
  const outside = join(dir, "..", "outside.md");
  await writeFile(outside, "keep me\n");
  await rm(join(dir, READER));
  await symlink(outside, join(dir, READER));
  assert.equal((await brain(["upgrade", "--brain", dir, "--now", NOW, "--json"])).json.error.code, "OUTSIDE_ROOT");
  assert.equal(await readFile(outside, "utf8"), "keep me\n");
  await rm(join(dir, READER));
  await mkdir(join(dir, READER));
  assert.equal((await brain(["upgrade", "--brain", dir, "--now", NOW, "--json"])).json.error.code, "OUTSIDE_ROOT");
});
