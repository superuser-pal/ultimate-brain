import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { AGREED_PATH, fieldHashes, parseAgreed, serializeAgreed, type AgreedNotes } from "../src/lib/agreed.ts";
import { recordFailedPush } from "../src/lib/backup.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { parseNote, type Note } from "../src/lib/notes.ts";
import { decisionFingerprint } from "../src/lib/proposals.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { unmatchedLine } from "../src/lib/weekly-record.ts";
import { allowedPath, JOB_TABLE } from "../src/lib/job-table.ts";
import { area, meeting, note, project, snapshot, world, type NoteSpec } from "./assistant-world.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { agreeAllNotes, brainOnPath, fixtureCopy, withPassages } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";
import { bodies, configure, decide, plan, proposalFiles, readText, record, runWeek, tree } from "./weekly-world.ts";

const NOW = "2026-11-09T08:00:00Z";
const NEXT = "2026-11-16T08:00:00Z";
const DEC = "dec-2p9f6h1r";
const DEC_PATH = `knowledge/decisions/${DEC}.md`;
const PER = "per-3h8w2n6c";
const PER_PATH = `knowledge/people/${PER}.md`;
const DRAFT = "dec-4h7k2m9p";
const DRAFT_PATH = `knowledge/decisions/${DRAFT}.md`;
const MTG = "mtg-4k8m2q7t";
const REF = "ref-3k7m2q9t";
const REF_PATH = `knowledge/references/${REF}.md`;
const SECRET = "Zanzibar-427";

const git = (dir: string, ...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
function commitAll(dir: string, message = "state"): void {
  if (!existsSync(join(dir, ".git"))) {
    git(dir, "init", "-q");
    for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "T"], ["commit.gpgsign", "false"]]) git(dir, "config", key!, value!);
  }
  git(dir, "add", "-A");
  if (git(dir, "status", "--porcelain").trim() !== "") git(dir, "commit", "-q", "-m", message);
}

const decision = (id: string, title: string, extra: Record<string, unknown> = {}): NoteSpec => note({ id, type: "decision", title, date: "2026-10-01", created: "2026-10-01", ...extra });

async function reviewedWorld(context: TestContext, extra: NoteSpec[] = []): Promise<string> {
  const root = await world(context, [
    decision(DEC, "Launch in March"),
    note({ id: PER, type: "person", title: "Lena Hart", created: "2026-10-01", facts: { role: "Designer" }, timeline: [{ field: "role", value: "Designer", from: "2026-01", learned: "2026-01-05", source: "agent:test", assessment: "accepted" }] }),
    decision(DRAFT, "Pick the paint", { lifecycle: "draft" }),
    meeting(MTG, "Harbor sync", "2026-10-02"),
    ...extra,
  ]);
  await bodies(root, { [DEC_PATH]: "Because the venue is free.", [PER_PATH]: "Works on Harbor." });
  return root;
}

const run = (root: string, args: string[], now = NOW) => brain([...args, "--brain", root, "--now", now, "--json"], dirname(root));
const replace = async (root: string, path: string, from: string | RegExp, to: string) => {
  const before = await readText(root, path);
  const after = before.replace(from, to);
  assert.notEqual(after, before, `${path} holds ${String(from)}`);
  await writeFile(join(root, path), after);
};
const findings = async (root: string) => {
  const lint = await run(root, ["lint"]);
  return lint.json.data.issues.filter((issue: any) => issue.rule === "unmatched-edit" || issue.rule === "agreed-state");
};
const named = async (root: string): Promise<string[]> => (await findings(root)).map((issue: any) => `${issue.id}:${issue.message.split(" ")[0]}`);
const state = async (root: string): Promise<AgreedNotes> => {
  const file = parseAgreed(await readText(root, AGREED_PATH));
  assert.equal(file.kind, "ready");
  return (file as { notes: AgreedNotes }).notes;
};
let inputs = 0;
async function propose(root: string, proposal: Record<string, unknown>): Promise<string> {
  const path = join(dirname(root), `agreed-${inputs += 1}.json`);
  await writeFile(path, JSON.stringify(withPassages({ proposals: [{ title: "A change", why: "said so", source: MTG, ...proposal }] })));
  const created = await run(root, ["proposal", "new", "--input", path]);
  assert.equal(created.code, 0, created.stdout);
  return created.json.data.created[0].id;
}
async function applied(root: string, proposal: Record<string, unknown>): Promise<any> {
  const decided = await decide(root, await propose(root, proposal), "approve", NOW);
  assert.equal(decided.json.data.decisions[0].result, "applied", decided.stdout);
  return decided.json.data.decisions[0];
}
const proposalOf = async (root: string, id: string): Promise<Record<string, any>> => {
  for (const name of await proposalFiles(root)) {
    const attributes = parseFrontmatter(await readText(root, `_proposals/${name}`)).attributes as Record<string, any>;
    if (attributes.id === id) return attributes;
  }
  throw new Error(`no proposal ${id}`);
};

test("case 1 and 2: a hand edit to a reviewed decision's reason is one finding on body, the same committed or not, with no word of it", async (context) => {
  const root = await reviewedWorld(context);
  commitAll(root);
  assert.deepEqual(await findings(root), []);
  await replace(root, DEC_PATH, "the venue is free", SECRET);
  const before = await tree(root);
  const uncommitted = await findings(root);
  assert.deepEqual(uncommitted.map(({ rule, severity, path, id, message }: any) => ({ rule, severity, path, id, message })), [
    { rule: "unmatched-edit", severity: "warning", path: DEC_PATH, id: DEC, message: "body changed without your yes: say \"that change is mine\" if it is" },
  ]);
  assert.equal((await readText(root, DEC_PATH)).split("\n")[uncommitted[0].line - 1], `Because ${SECRET}.`);
  assert.equal(JSON.stringify(uncommitted).includes(SECRET), false);
  assert.deepEqual(await tree(root), before, "lint writes nothing");
  commitAll(root, "by hand");
  assert.deepEqual(await findings(root), uncommitted);
  await replace(root, DEC_PATH, SECRET, "the venue is free");
  assert.deepEqual(await findings(root), [], "the agreed value again ends it");
});

test("case 3: a commit that holds an applied proposal and another change gives a finding for the other change only", async (context) => {
  const root = await reviewedWorld(context);
  const item = await applied(root, { kind: "add_to_note", target: PER, content: "Leads the launch." });
  assert.ok(item.changed.includes(AGREED_PATH), "the state goes in the same commit");
  await replace(root, PER_PATH, /^summary: .*$/m, `summary: ${SECRET}`);
  commitAll(root, "both");
  assert.deepEqual(await named(root), [`${PER}:summary`]);
});

test("case 4: a renamed file is no change; a changed title is a change of title", async (context) => {
  const root = await reviewedWorld(context);
  commitAll(root);
  await rename(join(root, DEC_PATH), join(root, "knowledge/decisions/2026-10-01-launch.md"));
  assert.deepEqual(await findings(root), []);
  await replace(root, "knowledge/decisions/2026-10-01-launch.md", "Launch in March", "Launch in May");
  assert.deepEqual(await named(root), [`${DEC}:title`]);
});

test("case 5: an upgraded brain reports nothing for its history, and an uncommitted edit on that day is accepted whether kept or discarded", async (context) => {
  const root = await reviewedWorld(context);
  const committedPerson = await readText(root, PER_PATH);
  const newNote = DEC_PATH.replace(DEC, "dec-6r2w8k4m");
  await rm(join(root, dirname(AGREED_PATH)), { recursive: true });
  commitAll(root, "before 0.20.0");
  await replace(root, DEC_PATH, "the venue is free", "the old hand edit");
  commitAll(root, "an old hand edit");
  await replace(root, PER_PATH, "Works on Harbor", "An uncommitted edit");
  await replace(root, DRAFT_PATH, "lifecycle: draft", "lifecycle: reviewed");
  await writeFile(join(root, newNote), (await readText(root, DEC_PATH)).replace(DEC, "dec-6r2w8k4m"));
  const upgraded = await run(root, ["upgrade"]);
  assert.equal(upgraded.code, 0, upgraded.stdout);
  assert.deepEqual(upgraded.json.data.files.filter((file: any) => file.path === AGREED_PATH), [{ path: AGREED_PATH, action: "created" }]);
  assert.deepEqual(await findings(root), []);
  const stored = await state(root);
  assert.deepEqual(Object.keys(stored), [DEC, DRAFT, "dec-6r2w8k4m", MTG, PER].sort());
  assert.equal(stored[PER]!.reported!.body!.week, null);
  assert.equal(stored[DEC]!.reported, undefined);
  assert.deepEqual((await plan(root, snapshot({ as_of: NOW }), NOW)).json.data.unmatched ?? [], [], "no row names the baseline's edits");

  const other = join(dirname(root), "other");
  git(dirname(root), "clone", "-q", root, other);
  assert.deepEqual(await findings(other), [], "a computer without the uncommitted edit");
  await replace(root, PER_PATH, "An uncommitted edit", "A later edit");
  assert.deepEqual(await named(root), [`${PER}:body`]);
  await writeFile(join(root, PER_PATH), committedPerson);
  assert.deepEqual(await findings(root), [], "the edit discarded");

  const again = await run(root, ["upgrade"]);
  assert.deepEqual(again.json.data.files, []);
});

test("case 6: a proposal the clean-up applied alone is agreed, its undo gives back the earlier state, and a mark made since stays", async (context) => {
  const root = await reviewedWorld(context);
  await replace(root, PER_PATH, /^title: .*$/m, "title: Lena Hart\naliases: [Lena, Lena]");
  await agreeAllNotes(root);
  await replace(root, PER_PATH, "Works on Harbor", "Works on Quarry");
  commitAll(root);
  const before = await state(root);
  const cleaned = await run(root, ["cleanup", "apply"]);
  assert.equal(cleaned.json.data.applied.length, 1, cleaned.stdout);
  const id = cleaned.json.data.applied[0].proposal;
  assert.deepEqual(await named(root), [`${PER}:body`], "the alias is agreed, the hand edit is not");
  const { decision: kept } = await proposalOf(root, id);
  assert.deepEqual(Object.keys(kept).sort(), ["action", "decided_at", "decided_by", "proposed_hash"]);
  assert.equal(kept.decided_by, "cleanup");
  assert.equal(git(root, "status", "--porcelain"), "", "the state is in the item's commit");

  assert.equal((await run(root, ["mine", PER])).code, 0);
  commitAll(root, "marked");
  const undone = await run(root, ["cleanup", "undo", id]);
  assert.equal(undone.code, 0, undone.stdout);
  assert.deepEqual(undone.json.data.restored, [PER_PATH]);
  assert.deepEqual(await findings(root), []);
  assert.equal((await state(root))[PER]!.agreed!.aliases, before[PER]!.agreed!.aliases);
  assert.deepEqual((await proposalOf(root, id)).decision, kept, "an undo leaves the record");
});

test("an undo puts back the whole entry of a note the clean-up archived, its unmatched edit with it", async (context) => {
  const twin = "dec-5w9h2k7d";
  const root = await reviewedWorld(context, [decision(twin, "Launch in March", { created: "2026-10-02" })]);
  await bodies(root, { [`knowledge/decisions/${twin}.md`]: "Another reason." });
  await replace(root, `knowledge/decisions/${twin}.md`, "Another reason", "Because the venue is free");
  commitAll(root);
  const before = await state(root);
  const cleaned = await run(root, ["cleanup", "apply"]);
  assert.deepEqual(cleaned.json.data.applied.map((item: any) => item.tidy), ["exact_duplicate"], cleaned.stdout);
  assert.equal((await state(root))[twin], undefined, "an archived note leaves the state");
  assert.equal((await run(root, ["cleanup", "undo", cleaned.json.data.applied[0].proposal])).code, 0);
  assert.deepEqual(await state(root), before);
  assert.deepEqual(await named(root), [`${twin}:body`]);
});

test("the fields: each key, each fact, the body; system fields are left out, undeclared and odd keys are one field, other", async (context) => {
  const root = await reviewedWorld(context);
  await replace(root, PER_PATH, "role: Designer", `role: ${SECRET}`);
  await replace(root, PER_PATH, /^title: /m, `last_synced: 2026-11-01T00:00:00Z\nnotion_fields: { email: a@example.com }\n${SECRET}: hidden\ntitle: `);
  await replace(root, PER_PATH, /^updated: .*$/m, "updated: 2026-11-08");
  const found = await findings(root);
  assert.deepEqual(found.map((issue: any) => issue.message.split(" ")[0]).sort(), ["facts.role", "other"]);
  assert.equal(JSON.stringify(found).includes(SECRET), false);
  const lines = (await readText(root, PER_PATH)).split("\n");
  assert.match(lines[found.find((issue: any) => issue.message.startsWith("facts.role")).line - 1]!, /role: /);
  assert.equal((await run(root, ["mine", PER])).code, 0);
  await replace(root, PER_PATH, /^summary: .*\n/m, "");
  const removed = await findings(root);
  assert.deepEqual(removed.map((issue: any) => [issue.message.split(" ")[0], issue.line]), [["summary", 1]]);

  const odd = parseNote("knowledge/people/x.md", `---\nid: ${PER}\ntype: person\nfacts:\n  ${SECRET}: 1\n  role: PM\n---\nText\n`) as Note;
  assert.deepEqual(Object.keys(fieldHashes(odd)).sort(), ["body", "facts.role", "other", "type"]);
  const meetingNote = parseNote("knowledge/meetings/x.md", "---\nid: mtg-4k8m2q7t\ntype: meeting\nsource: src-1a2b3c4d\ntasks: [a]\ndate: 2026-10-02\n---\n") as Note;
  assert.deepEqual(Object.keys(fieldHashes(meetingNote)).sort(), ["body", "date", "type"]);
});

test("the hash ignores YAML's layout, CRLF and blank lines around the body", () => {
  const parsed = (text: string) => parseNote("knowledge/people/x.md", text) as Note;
  const one = parsed(`---\nid: ${PER}\ntype: person\naliases: [A, B]\nfacts: { b: 1, a: x }\n---\n\nText\nMore\n`);
  const two = parsed(`---\r\nid: ${PER}\r\ntype: "person"\r\nfacts:\r\n  a: x\r\n  b: 1\r\naliases:\r\n  - A\r\n  - B\r\n---\r\nText\r\nMore\r\n\r\n`);
  assert.deepEqual(fieldHashes(one), fieldHashes(two));
  assert.match(fieldHashes(one).body!, /^[0-9a-f]{16}$/);
});

test("lifecycle: a note nobody agreed to review is one finding on lifecycle, a hand-archived one too; a draft and a deleted file are none", async (context) => {
  const root = await reviewedWorld(context);
  await replace(root, DRAFT_PATH, "2026-10-01", "2026-10-03");
  assert.deepEqual(await findings(root), []);
  await replace(root, DRAFT_PATH, "lifecycle: draft", "lifecycle: reviewed");
  await replace(root, DEC_PATH, "lifecycle: reviewed", "lifecycle: archived");
  assert.deepEqual((await named(root)).sort(), [`${DEC}:lifecycle`, `${DRAFT}:lifecycle`].sort());
  const text = await readText(root, DEC_PATH);
  await rm(join(root, DEC_PATH));
  assert.deepEqual(await named(root), [`${DRAFT}:lifecycle`]);
  await writeFile(join(root, DEC_PATH), text);
  const marked = await run(root, ["mine", DEC, DRAFT]);
  assert.deepEqual(marked.json.data.marked, [{ id: DEC, fields: ["lifecycle"] }, { id: DRAFT, fields: ["lifecycle"] }]);
  const stored = await state(root);
  assert.equal(stored[DEC], undefined);
  assert.ok(stored[DRAFT]!.agreed!.body);
  assert.deepEqual(await findings(root), []);
});

test("a command's write: becoming reviewed agrees the whole note, adding keeps a hand edit unmatched, a whole value decided is agreed", async (context) => {
  const root = await reviewedWorld(context, [note({ id: REF, path: REF_PATH, type: "reference", title: "Tiers", created: "2026-10-01" })]);
  await bodies(root, { [REF_PATH]: "Three tiers." });
  await replace(root, PER_PATH, "Works on Harbor", "Works on Quarry");
  await applied(root, { kind: "add_to_note", target: PER, content: "Leads the launch." });
  assert.deepEqual(await named(root), [`${PER}:body`], "adding to a text doesn't agree the rest of it");
  assert.equal((await run(root, ["mine", PER])).code, 0);
  await replace(root, REF_PATH, "Three tiers", "Four tiers");
  assert.deepEqual(await named(root), [`${REF}:body`]);
  await applied(root, { kind: "update_body", target: REF, content: "Five tiers." });
  assert.deepEqual(await findings(root), [], "a whole text decided is agreed");

  await replace(root, PER_PATH, "role: Designer", "role: Painter");
  assert.deepEqual(await named(root), [`${PER}:facts.role`]);
  await applied(root, { kind: "update_fact", target: PER, field: "role", after: "Lead designer", from: "2026-11" });
  assert.deepEqual(await findings(root), []);

  await replace(root, DRAFT_PATH, "Pick the paint", "Pick the blue paint");
  await applied(root, { kind: "review_notes", notes: [DRAFT], source: MTG });
  assert.deepEqual((await state(root))[DRAFT]!.agreed, fieldHashes(parseNote(DRAFT_PATH, await readText(root, DRAFT_PATH)) as Note));
  assert.deepEqual(await findings(root), []);
});

test("a write by the program keeps the state through the workspace: reviewed, left, a Notion lifecycle, and an already named value", async (context) => {
  const root = await reviewedWorld(context);
  const open = async () => Workspace.open({ root, config: JSON.parse(await readText(root, "brain.json")) });
  const edit = async (id: string, change: (document: ReturnType<Workspace["edit"]>) => void, decided: string[] = []) => {
    const workspace = await open();
    const target = workspace.get(id)!;
    const document = workspace.edit(target);
    change(document);
    workspace.save(target.path, document, decided);
    return workspace.commit([], new Date(NOW));
  };
  const draft = await edit(DRAFT, (document) => { document.attributes.tags = ["paint"]; });
  assert.deepEqual(draft.changed, [DRAFT_PATH], "a draft's write leaves the state alone");
  const reviewed = await edit(DRAFT, (document) => { document.attributes.lifecycle = "reviewed"; });
  assert.deepEqual(reviewed.changed, [DRAFT_PATH, AGREED_PATH], "the note first, the state last");
  assert.deepEqual(await findings(root), []);
  const left = await edit(DRAFT, (document) => { document.attributes.lifecycle = "archived"; });
  assert.ok(left.changed.includes(AGREED_PATH));
  assert.equal((await state(root))[DRAFT], undefined);

  await replace(root, DRAFT_PATH, "lifecycle: archived", "lifecycle: reviewed");
  assert.deepEqual(await named(root), [`${DRAFT}:lifecycle`]);
  await edit(DRAFT, (document) => { document.attributes.tags = ["blue"]; });
  assert.deepEqual(await named(root), [`${DRAFT}:lifecycle`]);
  await edit(DRAFT, (document) => { document.attributes.notion_fields = {}; }, ["lifecycle"]);
  assert.deepEqual(await findings(root), []);

  await replace(root, DEC_PATH, "lifecycle: reviewed", "lifecycle: archived");
  await edit(DEC, (document) => { document.attributes.last_synced = NOW; });
  assert.deepEqual(await named(root), [`${DEC}:lifecycle`], "a system write never hides a hand edit");

  await replace(root, PER_PATH, "Works on Harbor", "Works on Quarry");
  const week = await runWeek(root, snapshot({ as_of: NOW }), NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.deepEqual(await findings(root), []);
  await edit(PER, (document) => { document.body += "One more line.\n"; });
  assert.deepEqual(await findings(root), [], "a named value the program added to isn't named again");
  await replace(root, PER_PATH, "Works on Quarry", "Works on Pinecrest");
  assert.deepEqual(await named(root), [`${PER}:body`], "a later hand edit is a new finding");
});

test("a crash between the note and the state leaves a finding you can mark; a failed write restores both", async (context) => {
  const root = await reviewedWorld(context);
  const before = await readText(root, AGREED_PATH);
  const proposal = await propose(root, { kind: "add_to_note", target: PER, content: "Leads the launch." });
  const person = await readText(root, PER_PATH);
  assert.equal((await decide(root, proposal, "approve", NOW)).code, 0);
  await writeFile(join(root, AGREED_PATH), before);
  assert.deepEqual((await named(root)).sort(), [`${PER}:body`, `${PER}:sources`]);
  assert.equal((await run(root, ["mine", PER])).code, 0);
  assert.deepEqual(await findings(root), []);

  await writeFile(join(root, PER_PATH), person);
  await writeFile(join(root, AGREED_PATH), before);
  const workspace = await Workspace.open({ root, config: {} });
  const document = workspace.edit(workspace.get(PER)!);
  document.body += "Never kept.\n";
  workspace.save(PER_PATH, document);
  await rm(join(root, "log"), { recursive: true, force: true });
  await writeFile(join(root, "log"), "a file where the folder goes");
  await assert.rejects(workspace.commit([{ op: "x", id: "-", title: "" }], new Date(NOW)));
  assert.equal(await readText(root, PER_PATH), person);
  assert.equal(await readText(root, AGREED_PATH), before);
});

test("mine: marks every unmatched field or the ones named, logs ids and fields only, and never writes the note", async (context) => {
  const root = await reviewedWorld(context);
  await replace(root, PER_PATH, "Works on Harbor", SECRET);
  await replace(root, PER_PATH, /^summary: .*$/m, `summary: ${SECRET}`);
  const person = await readText(root, PER_PATH);
  const one = await run(root, ["mine", PER, "--field", "body", "--field", "title"]);
  assert.deepEqual(one.json.data, { marked: [{ id: PER, fields: ["body"] }], changed: [AGREED_PATH, "log/2026-11.md"] });
  assert.deepEqual(await named(root), [`${PER}:summary`]);
  assert.match((await readText(root, "log/2026-11.md")).trimEnd().split("\n").at(-1)!, new RegExp(` mine - "" note=${PER} fields=body$`));
  const rest = await run(root, ["mine", PER, DEC]);
  assert.deepEqual(rest.json.data.marked, [{ id: PER, fields: ["summary"] }]);
  assert.equal(await readText(root, PER_PATH), person);
  for (const path of [AGREED_PATH, "log/2026-11.md"]) assert.equal((await readText(root, path)).includes(SECRET), false);
  const settled = await tree(root);
  const nothing = await run(root, ["mine", PER]);
  assert.deepEqual([nothing.code, nothing.json.data], [0, { marked: [], changed: [] }]);
  assert.deepEqual(await tree(root), settled);

  await replace(root, PER_PATH, /^summary: .*$/m, "summary: Again");
  const unknown = await run(root, ["mine", PER, "per-9z9z9z9z"]);
  assert.equal(unknown.json.error.code, "UNKNOWN_ID");
  assert.deepEqual(await named(root), [`${PER}:summary`], "nothing is marked");
  assert.equal((await run(root, ["mine", PER, DEC, "--field", "body"])).json.error.code, "USAGE");
  assert.equal((await run(root, ["mine"])).json.error.code, "USAGE");
  await rm(join(root, AGREED_PATH));
  const missing = await run(root, ["mine", PER]);
  assert.equal(missing.json.error.code, "USAGE");
  assert.match(missing.json.error.message, /brain upgrade/);
});

test("a missing state is named once the brain was upgraded with 0.20.0, and no other command creates it", async (context) => {
  const root = await reviewedWorld(context);
  await rm(join(root, AGREED_PATH));
  await replace(root, PER_PATH, "Works on Harbor", "Works on Quarry");
  const lockPath = join(root, "skills.lock.json");
  const lock = JSON.parse(await readFile(lockPath, "utf8"));
  const installedBy = async (version: string) => writeFile(lockPath, `${JSON.stringify({ ...lock, installed_by: version }, null, 2)}\n`);
  await installedBy("0.19.0");
  assert.deepEqual(await findings(root), []);
  for (const version of ["0.20.0-rc.1", "0.20.0", "0.21.0"]) {
    await installedBy(version);
    const [issue, ...more] = await findings(root);
    assert.deepEqual([issue.rule, issue.severity, issue.path, issue.line, more.length], ["agreed-state", "warning", AGREED_PATH, 1, 0]);
    assert.match(issue.message, /put it back from Git, or run brain upgrade/);
  }
  await applied(root, { kind: "add_to_note", target: PER, content: "Leads the launch." });
  assert.equal(existsSync(join(root, AGREED_PATH)), false);
});

test("an unreadable state: lint names it, and every command that would write a knowledge note refuses and writes nothing", async (context) => {
  const root = await reviewedWorld(context);
  await replace(root, PER_PATH, /^title: .*$/m, "title: Lena Hart\naliases: [Lena, Lena]");
  const proposal = await propose(root, { kind: "add_to_note", target: PER, content: "Leads the launch." });
  const good = await readText(root, AGREED_PATH);
  const line = good.split("\n").find((entry) => entry.startsWith(`"${PER}"`))!.replace(/,$/, "");
  for (const [broken, reason] of [
    [`<<<<<<< HEAD\n${good}=======\n`, /not readable JSON/],
    [good.replace('"version": 1', '"version": 2'), /version/],
    [good.replace('"notes": {\n', `"notes": {\n${line},\n`), /repeats the note per-3h8w2n6c/],
  ] as const) {
    await writeFile(join(root, AGREED_PATH), broken);
    commitAll(root, "broken");
    const issues = await findings(root);
    assert.deepEqual(issues.map((issue: any) => [issue.rule, issue.severity, issue.path, issue.line]), [["agreed-state", "error", AGREED_PATH, 1]]);
    assert.match(issues[0].message, reason);
    const before = await tree(root);
    const input = join(dirname(root), "unreadable.json");
    await writeFile(input, JSON.stringify({ decisions: [{ proposal, action: "approve", decided_at: NOW, decided_by: "chat" }] }));
    const snap = join(dirname(root), "snap.json");
    await writeFile(snap, JSON.stringify(snapshot({ as_of: NOW })));
    for (const args of [["apply", "--input", input], ["apply", "--input", input, "--dry-run"], ["mine", PER], ["cleanup", "apply"], ["weekly", "plan", "--snapshot", snap]]) {
      const refused = await run(root, args);
      assert.equal(refused.json.error?.code, "AGREED_UNREADABLE", `${args.join(" ")}: ${refused.stdout}`);
      assert.equal(refused.code, 5);
      assert.match(refused.json.error.message, /Finish the merge.*brain upgrade/s);
    }
    assert.deepEqual(await tree(root), before);
  }
});

test("upgrade with an unreadable state leaves it alone with a warning, and refuses before converting a concept", async (context) => {
  const root = await reviewedWorld(context);
  const savedPath = process.env.PATH;
  context.after(() => { process.env.PATH = savedPath; });
  process.env.PATH = (await brainOnPath(dirname(root))).PATH;
  await writeFile(join(root, AGREED_PATH), "<<<<<<<\n");
  commitAll(root);
  const left = await run(root, ["upgrade"]);
  assert.equal(left.code, 0, left.stdout);
  assert.deepEqual(left.json.data.files.filter((file: any) => file.path === AGREED_PATH), [{ path: AGREED_PATH, action: "skipped" }]);
  assert.ok(left.json.warnings.some((warning: any) => warning.code === "AGREED_UNREADABLE"));
  assert.equal(await readText(root, AGREED_PATH), "<<<<<<<\n");

  await mkdir(join(root, "knowledge/concepts"), { recursive: true });
  await writeFile(join(root, "knowledge/concepts/tiers.md"), "---\nid: con-3k7m2q9t\ntype: concept\ntitle: Tiers\nsummary: Three.\nlifecycle: reviewed\ncreated: 2026-01-01\nupdated: 2026-01-01\n---\nThree tiers.\n");
  commitAll(root, "a concept");
  const before = await tree(root);
  const dry = await run(root, ["upgrade", "--dry-run"]);
  assert.deepEqual([dry.code, dry.json.data.would_refuse], [1, "AGREED_UNREADABLE"]);
  const refused = await run(root, ["upgrade"]);
  assert.equal(refused.json.error.code, "AGREED_UNREADABLE");
  assert.deepEqual(await tree(root), before);

  await agreeAllNotes(root);
  commitAll(root, "readable");
  const converted = await run(root, ["upgrade"]);
  assert.equal(converted.code, 0, converted.stdout);
  assert.ok(existsSync(join(root, "knowledge/references/tiers.md")));
  assert.deepEqual(await findings(root), [], "what the upgrade converts is agreed");
});

test("the weekly row names a change once: the line, the state, a quiet rerun, and nothing the week after", async (context) => {
  const root = await reviewedWorld(context);
  await replace(root, PER_PATH, "Works on Harbor", SECRET);
  await replace(root, DEC_PATH, "Launch in March", `Launch ${SECRET}`);
  const week = await runWeek(root, snapshot({ as_of: NOW }), NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.deepEqual(week.plan.json.data.unmatched.map((entry: any) => [entry.note, entry.fields.map((field: any) => [field.field, field.week])]), [[DEC, [["title", null]]], [PER, [["body", null]]]]);
  assert.ok(week.record!.json.data.changed.includes(AGREED_PATH));
  const report = await readText(root, week.record!.json.data.path);
  const line = report.split("\n").find((entry) => entry.startsWith("**Changed without your yes:**"));
  assert.equal(line, `**Changed without your yes:** [decision ${DEC}](../${DEC_PATH}) (title); [Lena Hart](../${PER_PATH}) (body). If a change is yours, say *that change is mine* in Claude Code or Codex.`);
  assert.ok(report.indexOf("**Waiting for you:**") < report.indexOf(line!) && report.indexOf(line!) < report.indexOf("## Clean-up"));
  assert.equal(line!.includes(SECRET), false);
  assert.equal((await readText(root, AGREED_PATH)).includes(SECRET), false);
  assert.equal((await state(root))[PER]!.reported!.body!.week, week.plan.json.data.week);
  assert.deepEqual(await findings(root), []);

  assert.equal((await plan(root, snapshot({ as_of: NOW }), NOW)).json.data.quiet, true, "a rerun with nothing new is quiet");
  assert.deepEqual((await run(root, ["mine", DEC])).json.data.marked, [{ id: DEC, fields: ["title"] }], "a named field can still be marked");
  await replace(root, DEC_PATH, /^summary: .*$/m, "summary: By hand");
  const rerun = await runWeek(root, snapshot({ as_of: NOW }), "2026-11-10T08:00:00Z");
  const again = (await readText(root, rerun.record!.json.data.path)).split("\n").find((entry) => entry.startsWith("**Changed without your yes:**"))!;
  assert.match(again, /Lena Hart\]\([^)]*\) \(body\)/);
  assert.match(again, /\(summary\)/);
  assert.equal(again.includes("title"), false, "the line keeps only what still stands");
  const next = await plan(root, snapshot({ as_of: NEXT }), NEXT);
  assert.equal(next.json.data.quiet, true, "a later week never names it again");
});

test("the weekly row names at most three notes, counts the rest, and they come next week", async (context) => {
  const ids = ["dec-5a5a5a5a", "dec-6b6b6b6b", "dec-7c7c7c7c", "dec-8d8d8d8d"];
  const root = await reviewedWorld(context, ids.map((id, index) => decision(id, `Choice ${index + 1}`)));
  for (const id of ids) await replace(root, `knowledge/decisions/${id}.md`, /^summary: .*$/m, "summary: By hand");
  const week = await runWeek(root, snapshot({ as_of: NOW }), NOW);
  const body = await readText(root, week.record!.json.data.path);
  assert.match(body, /Choice 3\]\([^)]*\) \(summary\)\. 1 more note waits for the next review\. If a change/);
  assert.deepEqual(await named(root), [`${ids[3]}:summary`]);
  assert.equal((await plan(root, snapshot({ as_of: NOW }), NOW)).json.data.quiet, true);
  const next = await runWeek(root, snapshot({ as_of: NEXT }), NEXT);
  assert.match(await readText(root, next.record!.json.data.path), /yes:\*\* \[Choice 4\]\([^)]*\) \(summary\)\. If a change/);
  assert.deepEqual(await findings(root), []);
});

test("the line counts toward Your week's 450 words, and record refuses an unreadable state", async (context) => {
  const root = await reviewedWorld(context);
  const long = (words: number) => (planData: any) => ({ in_short: `${Array.from({ length: words }, () => "word").join(" ")}.`, highlights: ["- Nothing new this week."], focus_first: ["- No overdue, stalled or blocked work."], planData: undefined });
  await replace(root, PER_PATH, "Works on Harbor", "Works on Quarry");
  const refused = await runWeek(root, snapshot({ as_of: NOW }), NOW, { prose: long(415) } as any);
  assert.equal(refused.record!.json.error.code, "WEEKLY_TOO_LONG", refused.record!.stdout);
  assert.deepEqual(await named(root), [`${PER}:body`], "a refused row names nothing");
  await writeFile(join(root, AGREED_PATH), "{");
  const before = await tree(root);
  assert.equal((await record(root, refused.input, NOW)).json.error.code, "AGREED_UNREADABLE");
  assert.deepEqual(await tree(root), before);
});

test("the record of a decision: the proposal's fingerprint, the same before and after; a later decision replaces it; a given one is refused", async (context) => {
  const root = await reviewedWorld(context);
  const id = await propose(root, { kind: "add_to_note", target: PER, content: "Leads the launch." });
  const fingerprint = decisionFingerprint(await proposalOf(root, id));
  const input = join(dirname(root), "decision.json");
  const give = async (action: string, at: string, extra: Record<string, unknown> = {}, flags: string[] = []) => {
    await writeFile(input, JSON.stringify({ decisions: [{ proposal: id, action, decided_at: at, decided_by: "chat", ...extra }] }));
    return run(root, ["apply", "--input", input, ...flags]);
  };
  assert.equal((await give("approve", NOW, { proposed_hash: fingerprint })).json.error.code, "INPUT_INVALID");
  assert.equal((await give("approve", NOW, {}, ["--record-only"])).json.data.decisions[0].result, "recorded");
  assert.deepEqual((await proposalOf(root, id)).decision, { action: "approve", decided_at: NOW, decided_by: "chat", proposed_hash: fingerprint });
  assert.equal((await give("reject", "2026-11-09T09:00:00Z")).json.data.decisions[0].result, "closed");
  const closed = await proposalOf(root, id);
  assert.deepEqual(closed.decision, { action: "reject", decided_at: "2026-11-09T09:00:00Z", decided_by: "chat", proposed_hash: fingerprint });
  assert.equal(decisionFingerprint(closed), fingerprint);
});

test("a decision from before 0.20.0 stays without a fingerprint when it is applied later", async (context) => {
  const root = await reviewedWorld(context);
  const id = await propose(root, { kind: "add_to_note", target: PER, content: "Leads the launch." });
  const path = `_proposals/${(await proposalFiles(root))[0]}`;
  await replace(root, path, "status: pending", "status: approved\ndecision:\n  action: approve\n  decided_at: 2026-10-01T00:00:00Z\n  decided_by: chat");
  const late = await run(root, ["apply"]);
  assert.equal(late.json.data.decisions[0].result, "applied", late.stdout);
  assert.deepEqual((await proposalOf(root, id)).decision, { action: "approve", decided_at: "2026-10-01T00:00:00Z", decided_by: "chat" });
});

test("both scheduled jobs may write the state, and an empty state is the file init writes", async (context) => {
  for (const job of ["catch-up", "weekly-review"] as const) {
    assert.equal(allowedPath(JOB_TABLE[job].writeList, AGREED_PATH), true);
    assert.ok(JOB_TABLE[job].words.writes.includes(AGREED_PATH));
  }
  const root = await world(context, []);
  assert.equal(await readText(root, AGREED_PATH), serializeAgreed({}));
  assert.equal(parseAgreed(serializeAgreed({})).kind, "ready");
});

const INBOX = "a1000000-0000-4000-8000-00000000000c";

test("the row's line goes to Notion with the rest of Your week, the title linked or the id, never the changed words", async (context) => {
  const root = await reviewedWorld(context);
  await configure(root, (config) => {
    config.notion.databases = { ...config.notion.databases, inbox: INBOX };
    config.settings = { ...config.settings, publish: "auto" };
  });
  await replace(root, PER_PATH, "Works on Harbor", SECRET);
  const week = await runWeek(root, snapshot({ as_of: NOW }), NOW, { publish: true });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const rendered = (await run(root, ["sync", "render", "--ids", week.record!.json.data.id])).json.data;
  assert.deepEqual([rendered.errors, rendered.items.length], [[], 1]);
  assert.match(rendered.items[0].body, /\*\*Changed without your yes:\*\* .*Lena Hart.* \(body\)\. If a change is yours, say \*that change is mine\*/);
  assert.equal(JSON.stringify(rendered).includes(SECRET), false);
});

test("the line names a withheld note by type and id, with no link, its title changed or not", () => {
  const withheld = parseNote(DEC_PATH, `---\nid: ${DEC}\ntype: decision\ntitle: ${SECRET}\n---\n`) as Note;
  assert.equal(unmatchedLine([{ note: withheld, fields: ["body", "title"], nameless: "withheld" }], 2), `**Changed without your yes:** decision ${DEC} (body, title). 2 more notes wait for the next review. If a change is yours, say *that change is mine* in Claude Code or Codex.`);
  assert.equal(unmatchedLine([], 0), null);
});

test("a note a command creates reviewed and a Lifecycle set in Notion are agreed; note new refuses an unreadable state, on a dry run too", async (context) => {
  const root = await reviewedWorld(context);
  const input = join(dirname(root), "new.json");
  await writeFile(input, JSON.stringify({ as_of: NOW, create: [{ type: "org", id: "org-1a2b3c4d", title: "Globex", lifecycle: "reviewed", frontmatter: { summary: "Globex", sources: ["notion:10000000-0000-4000-8000-000000000001"], notion: "10000000-0000-4000-8000-000000000001" }, body: "" }], updates: [{ id: DRAFT, lifecycle: "reviewed" }, { id: DEC, lifecycle: "archived" }], corrections: [], decisions: [], conflicts: [], ignored: [] }));
  const synced = await run(root, ["sync", "apply", "--input", input]);
  assert.equal(synced.code, 0, synced.stdout);
  assert.deepEqual(synced.json.data.updates.map((item: any) => item.result), ["applied", "applied"]);
  const stored = await state(root);
  assert.deepEqual([stored["org-1a2b3c4d"] !== undefined, stored[DRAFT] !== undefined, stored[DEC]], [true, true, undefined]);
  assert.deepEqual(await findings(root), []);

  await writeFile(join(root, AGREED_PATH), "{");
  const before = await tree(root);
  await writeFile(input, JSON.stringify({ notes: [{ type: "person", id: "per-5g7h9j3k", title: "Dee Ortiz", frontmatter: { summary: "A designer." }, body: "" }] }));
  for (const flags of [[], ["--dry-run"]]) assert.equal((await run(root, ["note", "new", "--input", input, ...flags])).json.error?.code, "AGREED_UNREADABLE");
  assert.deepEqual(await tree(root), before);
});

test("a withheld note whose title was changed by hand is in the row by type and id, with no link", async (context) => {
  const root = await reviewedWorld(context, [area("area-2m7c4h8n", "Studio"), project("prj-9x4t1b7e", "Harbor", "area-2m7c4h8n")]);
  await mkdir(join(root, "sources/notion"), { recursive: true });
  const { note: target, exclude } = await excludableDecision(root, MTG, "prj-9x4t1b7e");
  await replace(root, target.path, "lifecycle: draft", "lifecycle: reviewed");
  await agreeAllNotes(root);
  await replace(root, target.path, "title: Pricing call", `title: ${SECRET}`);
  await exclude();
  const week = await runWeek(root, snapshot({ as_of: NOW }), NOW);
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.ok((await readText(root, week.record!.json.data.path)).includes(`**Changed without your yes:** decision ${target.id} (title). If`));
});

test("recover undoes the note and the state together when a journaled write can't be committed", async (context) => {
  const root = await reviewedWorld(context);
  await replace(root, PER_PATH, /^title: .*$/m, "title: Lena Hart\naliases: [Lena, Lena]");
  await agreeAllNotes(root);
  commitAll(root);
  const before = [await readText(root, PER_PATH), await readText(root, AGREED_PATH)];
  await mkdir(join(root, ".git/hooks"), { recursive: true });
  git(root, "config", "core.hooksPath", ".git/hooks");
  await writeFile(join(root, ".git/hooks/pre-commit"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const cleaned = await run(root, ["cleanup", "apply"]);
  assert.notEqual(cleaned.json.data?.applied?.length, 1, cleaned.stdout);
  assert.deepEqual([await readText(root, PER_PATH), await readText(root, AGREED_PATH)], before);
  assert.equal(git(root, "status", "--porcelain"), "");
  await rm(join(root, ".git/hooks/pre-commit"));
  assert.equal((await run(root, ["cleanup", "apply"])).json.data.applied.length, 1);
});

test("source rules, databases, pulled items, a file attached to a capture and a failed push are no edit to a reviewed note; a settled contested fact is agreed, a hand edit beside them is not", async (context) => {
  const root = await fixtureCopy(context);
  const [harbor, studio, sync] = ["prj-9x4t1b7e", "area-2m7c4h8n", "mtg-8c4n2p7w"];
  const projectPath = "projects/acme-website/project.md";
  const contested = (value: string, source: string) => `  - field: quote_total\n    value: ${value}\n    from: 2026-11-01\n    learned: 2026-11-01\n    source: ${source}\n    assessment: contested\n`;
  await replace(root, projectPath, /^created: /m, `${contested("12800 EUR", "mtg-5r2k8v3a")}${contested("13900 EUR", sync!)}created: `);
  await agreeAllNotes(root);
  const before = await readText(root, AGREED_PATH);
  const ok = async (args: string[], input?: unknown) => {
    const path = join(dirname(root), "writer.json");
    if (input !== undefined) await writeFile(path, JSON.stringify(input));
    const result = await run(root, input === undefined ? args : [...args, "--input", path]);
    assert.equal(result.json.ok, true, result.stdout);
    return result.json.data;
  };

  await ok(["pull", "rule", "gmail"], { take: "Client emails", tag: "For the brain", tag_name: "For the brain", area: studio, when: "asked" });
  await ok(["switch", "on", "gmail"]);
  const pulled = await ok(["pull", "plan", "gmail"], { items: [{ id: "thread001", tags: ["For the brain"], changed: "2026-11-01T00:01:00Z" }] });
  const capture = "src-4h7k2m9p";
  await ok(["note", "new"], { notes: [
    { type: "source", title: "A mail", frontmatter: { source_key: "app:gmail/thread001", kind: "email", pulled_by: "gmail" }, body: "Hello\n" },
    { type: "source", id: capture, title: "Scan", frontmatter: { source_key: "notion:5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", kind: "capture" }, body: "" },
    { type: "source", title: "scan.pdf", frontmatter: { source_key: `file:sha256:${"c".repeat(64)}`, kind: "document", file_name: "scan.pdf", converter: "markitdown 0.1.8", attached_to: capture }, body: "The scanned text.\n" },
  ] });
  await ok(["pull", "record", "gmail"], { plan: pulled });
  await ok(["database", "add", "clients", "--title", "Clients", "--app", "notion", "--area", studio!, "--purpose", "Our clients", "--write", "no", "--id", "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3"]);
  await ok(["database", "connect", "clients", "--mode", "source"], { map: { title: { name: "Name", id: "title" }, tag: { name: "For the brain", id: "t" } } });
  await recordFailedPush(root, new Date(NOW), new Error("rejected"));
  assert.equal(await readText(root, AGREED_PATH), before, "none of them writes a knowledge note");
  assert.deepEqual(await findings(root), []);

  await replace(root, projectPath, /^summary: .*$/m, "summary: By hand");
  await applied(root, { kind: "update_fact", target: harbor, field: "quote_total", after: "14500 EUR", from: "2026-11-05", source: sync, subject: harbor });
  assert.notEqual(await readText(root, AGREED_PATH), before);
  assert.deepEqual(await named(root), [`${harbor}:summary`]);
});
