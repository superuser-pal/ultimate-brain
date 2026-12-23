import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { passageHash } from "../src/lib/selection.ts";
import { put } from "./answers-world.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const LATER = "2026-12-10T11:00:00Z";
const INPUT = "71111111-2222-4333-8444-555555555555";
const PROJECT = "prj-wdrk0001";
const PROJECT_FILE = `projects/${PROJECT}/project.md`;
const ORIGIN = "Quokka kickoff";
const LIVE = "The launch stays in March.";
const WITHDRAWN = "The quokka budget is 40k.";
const WORD = /40k/i;
const mark = (n: number, text: string) => `^[src-wdrk0001#¶${n}:${passageHash(text)}]`;
const FORWARD = "app:gmail/18c2f0a1b2c3d4f9";

const git = (dir: string, ...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });

async function run(dir: string, args: string[], input?: unknown, now = NOW) {
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(dir, "..", `in-${Math.random().toString(36).slice(2)}.json`);
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  return brain([...args, ...extra, "--brain", dir, "--now", now, "--json"]);
}

function save(dir: string, message: string): void {
  git(dir, "add", "-A");
  if (git(dir, "status", "--porcelain").trim() !== "") git(dir, "commit", "-q", "-m", message);
}

async function extract(dir: string, id: string, version: number, paragraphs: readonly string[]): Promise<void> {
  await put(dir, `sources/notion/2026-12-01-quokka-kickoff-v${version}.md`, {
    id, type: "source", title: `${ORIGIN} v${version}`, source_key: `notion:${INPUT}`, kind: "minutes", extract: true, extract_of: INPUT, extract_version: version,
    ...(version === 1 ? {} : { replaces: "src-wdrk0001" }), transcript_hash: "c".repeat(64), selection: [{ id: "s1", effective: "use" }],
    passages: paragraphs.map((text, index) => ({ n: index + 1, hash: passageHash(text) })), captured: version === 1 ? "2026-12-01T09:00:00Z" : "2026-12-10T10:00:00Z", content_hash: "d".repeat(64),
  }, paragraphs.map((text, index) => `<!-- passage ¶${index + 1} item s1 -->\n${text}\n`).join("\n"));
}

async function excludeTheParagraph(dir: string): Promise<void> {
  await extract(dir, "src-wdrk0002", 2, [LIVE]);
  await mkdir(join(dir, "_suppressions"), { recursive: true });
  await writeFile(join(dir, "_suppressions", `${INPUT}.json`), JSON.stringify({ input: INPUT, records: [{ version: 2, passages: [{ extract_of: INPUT, transcript_hash: "c".repeat(64), n: 2 }], full_copies: [], status: "active" }] }));
}

const LINKED = `[Quokka launch](../${PROJECT_FILE})`;
const reportBody = (first: string, project = LINKED) => `## Where it stands\n\n${first}\n\n## Timeline\n\n- 2026-12-01 · Kickoff (${project})\n\n## Decisions in force\n\n- None\n\n## Open questions and risks\n\n- None\n\n## People involved\n\n- None\n\n## Gaps\n\n- None\n`;

async function world(context: TestContext): Promise<{ dir: string; report: string }> {
  const dir = await fixtureCopy(context);
  for (const args of [["init", "-q", "-b", "main"], ["config", "user.name", "Test Owner"], ["config", "user.email", "owner@example.com"], ["config", "commit.gpgsign", "false"]]) git(dir, ...args);
  await extract(dir, "src-wdrk0001", 1, [LIVE, WITHDRAWN]);
  await put(dir, PROJECT_FILE, {
    id: PROJECT, type: "project", title: "Quokka launch", summary: "The quokka launch, with its 40k budget.", lifecycle: "reviewed", created: "2026-12-01", updated: "2026-12-01",
    notion_fields: { status: "Active" }, sources: ["src-wdrk0001"],
  }, `${LIVE} ${mark(1, LIVE)}\n\n${WITHDRAWN} ${mark(2, WITHDRAWN)}\n`);
  for (const name of ["slack", "gmail"]) assert.equal((await run(dir, ["switch", "on", name])).code, 0);
  const report = await run(dir, ["report", "new"], { title: "Quokka launch: where we stand", question: "Where does the quokka launch stand?", body: reportBody("Launch in March, on the quokka budget of 40k.") });
  assert.equal(report.code, 0, report.stdout);
  save(dir, "the brain before the withdrawal");
  return { dir, report: report.json.data.id as string };
}

async function pack(dir: string, now = NOW): Promise<{ text: string; withheld: number }> {
  const made = await run(dir, ["pack", "chatgpt"], undefined, now);
  assert.equal(made.code, 0, made.stdout);
  return { text: await readFile(join(dir, "packs", "chatgpt.md"), "utf8") + await readFile(join(dir, "packs", "chatgpt-short.md"), "utf8"), withheld: made.json.data.withheld as number };
}

const said = async (dir: string, now = NOW) => {
  const candidates = await run(dir, ["query", "--candidates", "quokka budget 40k launch"], undefined, now);
  const read = await run(dir, ["query", "--read", PROJECT], undefined, now);
  const recall = await run(dir, ["recall", "--search", "quokka budget"], undefined, now);
  return JSON.stringify([candidates.json.data.candidates, read.json.data.notes, recall.json.data.results]);
};

test("withdrawal drill: the withdrawn text leaves answers, a refreshed report and a new pack, a forwarded summary can't bring it back, and the old copies and Git history are what remain (AR-19)", async (context) => {
  const { dir, report } = await world(context);
  assert.match(await said(dir), WORD, "before the withdrawal the brain answers with it");
  const uploaded = join(dir, "..", "uploaded-chatgpt.md");
  const before = await pack(dir);
  assert.match(before.text, WORD, "and the pack holds it");
  await copyFile(join(dir, "packs", "chatgpt.md"), uploaded);
  save(dir, "pack: chatgpt");

  assert.equal((await run(dir, ["switch", "off", "slack"])).code, 0);
  const stopped = await run(dir, ["switch", "check", "slack"]);
  assert.equal(stopped.code, 4);
  assert.equal(stopped.json.error.code, "SWITCH_OFF", "1. future reads stop: nothing more is read from the channel");
  save(dir, "switch: slack off");

  const accepted = await readFile(join(dir, PROJECT_FILE), "utf8");
  await excludeTheParagraph(dir);
  save(dir, "source: the kickoff's new version leaves the paragraph out");

  const forwarded = await run(dir, ["note", "new"], { notes: [{ type: "source", title: "Fwd: kickoff notes", frontmatter: { source_key: FORWARD, kind: "email", pulled_by: "gmail" }, body: `Can we confirm the venue by Friday?\n\nRepeats ${ORIGIN}: left to it.\n` }] });
  assert.equal(forwarded.code, 0, forwarded.stdout);
  const fromTheCopy = await run(dir, ["note", "new"], { notes: [{ type: "decision", title: "Budget confirmed", frontmatter: { summary: "Confirmed.", date: "2026-12-10", assessment: "accepted", projects: [PROJECT], sources: ["src-wdrk0001"] }, body: `## Decision\n${WITHDRAWN} ${mark(2, WITHDRAWN)}\n` }] });
  save(dir, "ingest: the forwarded summary");

  const answers = await said(dir, LATER);
  assert.doesNotMatch(answers, WORD, "2. the withdrawn text is in no answer, the forwarded summary taken in");
  assert.equal(fromTheCopy.code, 0, fromTheCopy.stdout);
  const decision = (await run(dir, ["query", "--read", fromTheCopy.json.data.created[0].id], undefined, LATER)).json.data.notes[0];
  assert.doesNotMatch(JSON.stringify(decision), WORD, "a statement cited to its origin stays the origin's, and stays out");
  const forwardedRead = (await run(dir, ["query", "--read", forwarded.json.data.created[0].id], undefined, LATER)).stdout;
  assert.doesNotMatch(forwardedRead, WORD, "the forwarded copy holds only the sender's own words");

  const stale = (await run(dir, ["query", "--read", report], undefined, LATER)).json.data.notes[0];
  assert.deepEqual([stale.status, stale.rebuild], ["withheld", "refresh"], "3. the report written before is withheld until it is refreshed");
  const refreshed = await run(dir, ["report", "new"], { refresh: report, body: reportBody("Launch in March.", `project ${PROJECT}, title withheld: awaiting cleanup`) }, LATER);
  assert.equal(refreshed.code, 0, refreshed.stdout);
  const fresh = (await run(dir, ["query", "--read", report], undefined, LATER)).json.data.notes[0];
  assert.equal(fresh.status, "ok", "the refreshed report is read again");
  assert.doesNotMatch(JSON.stringify(fresh), WORD);

  const after = await pack(dir, LATER);
  assert.doesNotMatch(after.text, WORD, "4. a new pack leaves it out");
  assert.ok(after.withheld >= 1, "and only counts what it left out");

  assert.equal(await readFile(join(dir, PROJECT_FILE), "utf8"), accepted, "5. the accepted note is unchanged without your yes");
  save(dir, "the withdrawal, before your yes");
  const proposed = await run(dir, ["source", "cleanup-propose", "--page", INPUT], undefined, LATER);
  assert.equal(proposed.json.data.result, "WRITTEN", proposed.stdout);
  assert.equal(await readFile(join(dir, PROJECT_FILE), "utf8"), accepted, "a cleanup proposed changes nothing either");
  save(dir, "cleanup: proposed");
  const applied = await run(dir, ["apply"], { decisions: [{ proposal: proposed.json.data.proposal, action: "approve", decided_at: LATER, decided_by: "chat" }] }, LATER);
  assert.equal(applied.json.data.decisions[0].result, "applied", applied.stdout);
  assert.doesNotMatch(await readFile(join(dir, PROJECT_FILE), "utf8"), /quokka budget is 40k/, "the note changes after your recorded yes");
  const decided = parseFrontmatter(await readFile(join(dir, proposed.json.data.path), "utf8")).attributes as Record<string, any>;
  assert.deepEqual([decided.status, decided.item_decisions[0].decided_by, decided.item_decisions[0].decision], ["applied", "chat", "accept"]);

  assert.match(await readFile(uploaded, "utf8"), WORD, "6. what remains: the copy already uploaded keeps it until you replace it");
  assert.notEqual(git(dir, "log", "--format=%h", "-S", WITHDRAWN, "--", PROJECT_FILE).trim(), "", "and Git history keeps every earlier version");
  assert.match(git(dir, "show", `HEAD~1:${PROJECT_FILE}`), /quokka budget is 40k/);
});

test("withdrawal drill: a stopped app reads nothing more, and what already came in from it stays a source the brain answers from, the limit the guide names", async (context) => {
  const { dir } = await world(context);
  const forwarded = await run(dir, ["note", "new"], { notes: [{ type: "source", title: "Fwd: kickoff notes", frontmatter: { source_key: FORWARD, kind: "email", pulled_by: "gmail" }, body: "Venue first.\n" }] });
  assert.equal(forwarded.code, 0, forwarded.stdout);
  save(dir, "ingest");
  assert.equal((await run(dir, ["switch", "off", "gmail"])).code, 0);
  const refused = await run(dir, ["note", "new"], { notes: [{ type: "source", title: "Another", frontmatter: { source_key: "app:gmail/18c2f0a1b2c3d4fa", kind: "email", pulled_by: "gmail" }, body: "More.\n" }] });
  assert.equal(refused.json.ok, false, "nothing more comes in from a stopped app");
  assert.equal(refused.json.error.code, "SWITCH_OFF");
  const kept = (await run(dir, ["query", "--read", forwarded.json.data.created[0].id])).json.data.notes[0];
  assert.equal(kept.status, "ok", "what already came in stays");
});
