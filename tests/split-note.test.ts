import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { passageHash } from "../src/lib/selection.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const NOW = "2026-12-14T09:00:00Z";
const LATER = "2026-12-15T10:00:00Z";
const CARLOS = "knowledge/people/carlos-ruiz.md";
const PLAN = "ref-6w2m8k4q";
const HANDOVER = "ref-8p3r7t2v";

async function run(dir: string, args: string[], input?: unknown, now = NOW) {
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(dir, "..", `in-${Math.random().toString(36).slice(2)}.json`);
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  return brain([...args, ...extra, "--brain", dir, "--now", now, "--json"]);
}

const split = (extra: Record<string, unknown> = {}) => ({
  kind: "split_note",
  title: "Split Carlos Ruiz: the auth migration plan and its handover",
  target: "per-9t2c6m4a",
  hub_body: "Developer at Acme on the website rebuild.",
  split_into: [
    { id: PLAN, type: "reference", title: "Auth migration plan", frontmatter: { summary: "The plan to move Acme's auth.", origin: "learned", sources: ["mtg-8c4n2p7w"], projects: ["prj-9x4t1b7e"] }, body: "Carlos owns the auth migration plan, due 2026-12-10 ([Carlos Ruiz](../people/carlos-ruiz.md))." },
    { id: HANDOVER, type: "reference", title: "Auth handover", frontmatter: { summary: "Who takes the auth work over.", origin: "learned", sources: ["mtg-8c4n2p7w"] }, body: "The handover follows the plan ([plan](auth-migration-plan.md))." },
  ],
  why: "The note covers a person and a plan.",
  source: "agent:brain-reflect/20261214T090000Z",
  passages: ["mtg-8c4n2p7w"],
  ...extra,
});

async function propose(dir: string, item: Record<string, unknown> = split()) {
  const result = await run(dir, ["proposal", "new"], { proposals: [item] });
  assert.equal(result.code, 0, result.stdout + result.stderr);
  return result.json.data;
}

async function decide(dir: string, proposal: string, action: string, extra: Record<string, unknown> = {}, now = NOW) {
  return run(dir, ["apply"], { decisions: [{ proposal, action, note: "yes", decided_at: now, decided_by: "chat", ...extra }] }, now);
}

async function fingerprint(folder: string): Promise<Record<string, string>> {
  const files = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return Object.fromEntries(await Promise.all(files.map(async (entry) => {
    const path = join(entry.parentPath, entry.name);
    return [path.slice(folder.length + 1).split("\\").join("/"), createHash("sha256").update(await readFile(path)).digest("hex")] as const;
  })));
}

const changedFiles = (before: Record<string, string>, after: Record<string, string>) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((path) => before[path] !== after[path] && !path.startsWith("log/")).sort();

async function frontmatterOf(dir: string, path: string) {
  return parseFrontmatter(await readFile(join(dir, path), "utf8"));
}

test("proposal new writes the split with each draft's path, the hub's Split into list and the old note's file hash, and writes no draft yet (upkeep §1.1)", async (context) => {
  const dir = await fixtureCopy(context);
  const before = await fingerprint(dir);
  const data = await propose(dir);
  assert.equal(data.created.length, 1);
  const proposal = await frontmatterOf(dir, data.created[0].path);
  const a = proposal.attributes as Record<string, any>;
  assert.equal(a.kind, "split_note");
  assert.equal(a.status, "pending");
  assert.equal(a.hub_body, "Developer at Acme on the website rebuild.\n\n## Split into\n\n- [Auth migration plan](../references/auth-migration-plan.md)\n- [Auth handover](../references/auth-handover.md)\n");
  assert.deepEqual(a.split_into.map((entry: any) => [entry.id, entry.path, entry.file_date]), [[PLAN, "knowledge/references/auth-migration-plan.md", "2026-12-14"], [HANDOVER, "knowledge/references/auth-handover.md", "2026-12-14"]]);
  assert.equal(a.file_hash, `sha256:${createHash("sha256").update(await readFile(join(dir, CARLOS), "utf8"), "utf8").digest("hex")}`);
  assert.deepEqual(changedFiles(before, await fingerprint(dir)), [data.created[0].path]);
  const waiting = await run(dir, ["proposal", "list", "--waiting"]);
  assert.ok(JSON.stringify(waiting.json.data).includes(data.created[0].id));
  assert.equal((await run(dir, ["proposal", "new"], { proposals: [split({ title: "Again" })] })).json.data.skipped[0].reason, "DUPLICATE_PENDING");
});

test("an approved split writes the hub and one draft per subject, keeps the old id, path and structured values, and every link resolves; applying it again writes nothing", async (context) => {
  const dir = await fixtureCopy(context);
  const old = await frontmatterOf(dir, CARLOS);
  const { created } = await propose(dir);
  const before = await fingerprint(dir);
  const applied = await decide(dir, created[0].id, "approve");
  assert.equal(applied.code, 0, applied.stdout);
  assert.equal(applied.json.data.decisions[0].result, "applied");
  assert.deepEqual(changedFiles(before, await fingerprint(dir)), [created[0].path, "knowledge/references/auth-handover.md", "knowledge/references/auth-migration-plan.md", CARLOS].sort());
  const hub = await frontmatterOf(dir, CARLOS);
  assert.equal(hub.attributes.id, "per-9t2c6m4a");
  assert.deepEqual(hub.attributes.facts, old.attributes.facts);
  assert.deepEqual(hub.attributes.timeline, old.attributes.timeline);
  assert.match(hub.body, /## Split into\n\n- \[Auth migration plan\]\(\.\.\/references\/auth-migration-plan\.md\)/);
  for (const [path, id] of [["knowledge/references/auth-migration-plan.md", PLAN], ["knowledge/references/auth-handover.md", HANDOVER]]) {
    const draft = await frontmatterOf(dir, path!);
    assert.equal(draft.attributes.id, id);
    assert.equal(draft.attributes.lifecycle, "draft");
    assert.equal(draft.attributes.facts, undefined);
  }
  const lint = await run(dir, ["lint"]);
  assert.deepEqual(lint.json.data.issues.filter((issue: any) => issue.severity === "error"), []);
  const again = await decide(dir, created[0].id, "approve");
  assert.equal(again.json.data.decisions[0].reason, "ALREADY_TERMINAL");
  assert.equal((await readdir(join(dir, "knowledge/references"))).length, 3, "no draft is written twice");
});

test("a rejected split writes nothing but the proposal; fix and edit are refused and leave it pending", async (context) => {
  const dir = await fixtureCopy(context);
  const { created } = await propose(dir);
  for (const [action, extra, code] of [["fix", { fixes: [{ value: "x" }] }, "INPUT_INVALID"], ["edit", { value: "x" }, "INPUT_INVALID"]] as const) {
    const refused = await decide(dir, created[0].id, action, extra);
    assert.equal(refused.json.data.decisions[0].result, "failed");
    assert.equal(refused.json.data.decisions[0].reason, code);
  }
  assert.equal((await frontmatterOf(dir, created[0].path)).attributes.status, "pending");
  const before = await fingerprint(dir);
  const rejected = await decide(dir, created[0].id, "reject");
  assert.equal(rejected.json.data.decisions[0].result, "closed");
  assert.deepEqual(changedFiles(before, await fingerprint(dir)), [created[0].path]);
});

test("a split goes stale when the old note changed, when its decision was given on another version, or when a draft's path is taken: the old note stays whole and no draft is made", async (context) => {
  const dir = await fixtureCopy(context);
  const first = (await propose(dir)).created[0];
  await writeFile(join(dir, CARLOS), (await readFile(join(dir, CARLOS), "utf8")).replace("Owns the auth migration plan", "Owns the plan"));
  let before = await fingerprint(dir);
  let stale = await decide(dir, first.id, "approve");
  assert.deepEqual([stale.json.data.decisions[0].result, stale.json.data.decisions[0].reason], ["closed", "STALE_PROPOSAL"]);
  assert.deepEqual(changedFiles(before, await fingerprint(dir)), [first.path]);

  const dir2 = await fixtureCopy(context);
  const third = (await propose(dir2)).created[0];
  await run(dir2, ["apply", "--record-only"], { decisions: [{ proposal: third.id, action: "approve", note: "yes", decided_at: NOW, decided_by: "chat" }] });
  const file = join(dir2, third.path);
  await writeFile(file, (await readFile(file, "utf8")).replace("Developer at Acme on the website rebuild.", "Developer at Acme, and more."));
  before = await fingerprint(dir2);
  stale = await run(dir2, ["apply"], undefined, LATER);
  assert.deepEqual([stale.json.data.decisions[0].result, stale.json.data.decisions[0].reason], ["closed", "STALE_PROPOSAL"]);
  assert.deepEqual(changedFiles(before, await fingerprint(dir2)), [third.path]);

  const dir3 = await fixtureCopy(context);
  const fourth = (await propose(dir3)).created[0];
  await mkdir(join(dir3, "knowledge/references"), { recursive: true });
  await writeFile(join(dir3, "knowledge/references/auth-handover.md"), "---\nid: ref-5t9v3c7m\ntype: reference\ntitle: Auth handover\nsummary: Someone else wrote this.\nlifecycle: draft\norigin: learned\ncreated: 2026-12-14\nupdated: 2026-12-14\n---\n\nTaken.\n");
  before = await fingerprint(dir3);
  stale = await decide(dir3, fourth.id, "approve");
  assert.deepEqual([stale.json.data.decisions[0].result, stale.json.data.decisions[0].reason], ["closed", "STALE_PROPOSAL"]);
  assert.deepEqual(changedFiles(before, await fingerprint(dir3)), [fourth.path]);
});

test("a split resting on a passage you exclude before it is applied is closed SOURCE_EXCLUDED, and nothing of it is written", async (context) => {
  const dir = await fixtureCopy(context);
  const { note, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e", true);
  const live = `src-ex1a3b4c#¶1:${passageHash("A live paragraph.")}`;
  const kept = `src-ex1a3b4c#¶2:${passageHash("Pricing was 95,000.")}`;
  const { created } = await propose(dir, split({
    target: note.id, title: "Split the pricing call", hub_body: `Kept statement. ^[${live}]`,
    split_into: [{ id: PLAN, type: "reference", title: "Pricing", frontmatter: { summary: "The price.", origin: "learned", sources: ["src-ex1a3b4c"] }, body: `SECRET Pricing was 95,000. ^[${kept}]` }],
    passages: [live, kept],
  }));
  await exclude();
  const before = await fingerprint(dir);
  const closed = await decide(dir, created[0].id, "approve");
  assert.deepEqual([closed.json.data.decisions[0].result, closed.json.data.decisions[0].reason], ["closed", "SOURCE_EXCLUDED"]);
  assert.deepEqual(changedFiles(before, await fingerprint(dir)), [created[0].path]);
  const listed = await run(dir, ["proposal", "list"]);
  assert.ok(!JSON.stringify(listed.json.data).includes("95,000"), "a withheld split shows none of its wording");
});

test("proposal new refuses a split of a source, a Document that is someone's text, a draft with facts, a broken link, a taken id and a Split into heading of its own", async (context) => {
  const dir = await fixtureCopy(context);
  const refused = async (item: Record<string, unknown>) => (await run(dir, ["proposal", "new"], { proposals: [item] })).json.error;
  assert.equal((await refused(split({ target: "src-7w3c9k5m" }))).code, "INPUT_INVALID");
  const rls = join(dir, "knowledge/references/row-level-security.md");
  const text = await readFile(rls, "utf8");
  await writeFile(rls, text.replace("origin: learned", "origin: promoted"));
  assert.equal((await refused(split({ target: "con-1s6t8e2b" }))).details[0].pointer, "/proposals/0/target");
  await writeFile(rls, text);
  const [plan, handover] = split().split_into as Array<Record<string, any>>;
  const withFacts = await refused(split({ split_into: [{ ...plan, frontmatter: { ...plan!.frontmatter, facts: { due: "2026-12-10" } } }, handover] }));
  assert.equal(withFacts.details[0].pointer, "/proposals/0/split_into/0/frontmatter/facts");
  const broken = await refused(split({ split_into: [plan, { ...handover, body: "See [the plan](no-such-note.md)." }] }));
  assert.equal(broken.code, "INPUT_INVALID");
  assert.match(JSON.stringify(broken.details), /broken-link/);
  const taken = await refused(split({ split_into: [{ ...plan, id: "per-3h8w2n6c", type: "person" }, handover] }));
  assert.equal(taken.code, "ID_IN_USE");
  const heading = await refused(split({ hub_body: "Developer.\n\n## Split into\n\n- nothing" }));
  assert.equal(heading.details[0].pointer, "/proposals/0/hub_body");
  assert.equal((await readdir(join(dir, "_proposals"))).length, 4, "nothing was written");
});
