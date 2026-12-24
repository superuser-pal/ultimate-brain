import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { test } from "node:test";

import { buildExtractPlan } from "../src/lib/extract.ts";
import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { textHash } from "../src/lib/wording.ts";
import { approveNote, fixtureCopy } from "./helpers.ts";
import { form, fromV1, fromV2, NotEstablished, shownText } from "./notion-markdown-forms.ts";
import { brain, ignoreRuns } from "./pull-fixture.ts";

const FIXTURE = join(import.meta.dirname, "fixtures", "notion-markdown");
const fixture = (name: string) => readFile(join(FIXTURE, name), "utf8");
const EXPECTED = await fixture("expected.md");
const V1 = JSON.parse(await fixture("v1-reply.json")).markdown as string;
const V2 = JSON.parse(await fixture("v2-reply.json")).markdown as string;
const SHOWN = await fixture("shown.md");
const NOTION_TAG = /<\/?(?:details|summary|toggle|callout|mention[a-z-]*|date|span|b|i|s|u|br|p|empty-block|meeting-notes[a-z-]*|notes|transcript|todo|quote|h[1-6])(?=[\s/>])[^>]*>|\{(?:toggle|color)="/;
const outsideCode = (text: string) => text.replace(/```[\s\S]*?```|`[^`\n]*`/g, "");
const NOW = "2026-12-17T10:05:00Z";
const LATER = "2026-12-17T11:05:00Z";
const PAGE = "c4040000-0000-4000-8000-0000000000a1";
const DOCUMENT = "c4040000-0000-4000-8000-0000000000b1";

function summaryOf(text: string): string {
  return text.split("</meeting-notes>\n")[1]!.split('## My notes {toggle="true"}')[0]!;
}
function transcriptOf(text: string): string {
  const inside = text.split("\t<transcript>\n")[1]!.split("\t</transcript>")[0]!;
  return `${inside.split("\n").map((line) => line.trim()).filter((line) => line !== "").join("\n\n")}\n`;
}

async function tree(dir: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    if (entry.isFile() && !/^(\.git|_runs)[\\/]/.test(relative(dir, path))) files[relative(dir, path)] = createHash("sha256").update(await readFile(path)).digest("hex");
  }
  return files;
}
async function run(dir: string, args: string[], input?: unknown, now = NOW) {
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(dir, "..", `input-${Math.random().toString(36).slice(2)}.json`);
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  return brain([...args, ...extra, "--brain", dir, "--now", now, "--json"]);
}
function gitInit(dir: string) {
  for (const args of [["init", "-q"], ["config", "user.email", "t@example.com"], ["config", "user.name", "T"], ["add", "-A"], ["commit", "-q", "-m", "fixture"]]) execFileSync("git", args, { cwd: dir });
}

test("one page's v1 and v2 replies give one Markdown, byte for byte, with one fingerprint (cli §5.14.13)", () => {
  assert.equal(form(V1), "v1");
  assert.equal(form(V2), "v2");
  assert.equal(fromV1(V1), EXPECTED);
  assert.equal(fromV2(V2), EXPECTED);
  assert.equal(textHash(fromV1(V1)), textHash(fromV2(V2)));
  for (const shown of ["**In one line:**", "*the tap*", "`supplier-list`", "<details>\n<summary>Scope</summary>", '## My notes {toggle="true"}', '{color="blue"}', "\\< 2 weeks", "<mention-page url=", "- [ ] ", "- [x] ", "2027-04-10", "2027-03-15T17:00:00.000+01:00", "<transcript>"]) assert.ok(EXPECTED.includes(shown), shown);
});

test("a reply in neither form, or with a form Notion's documentation doesn't show, is held and named, never guessed", () => {
  assert.equal(form(V2.replace("<toggle>\nScope", "<details>\n<summary>Scope</summary>")), null, "v1 and v2 forms in one reply");
  assert.throws(() => fromV2(V2.replace("<toggle>\nScope", "<details>\n<summary>Scope</summary>")), NotEstablished);
  assert.throws(() => fromV1(V1.replace("**In one line:**", "<b>In one line:</b>")), NotEstablished);
  for (const unknown of ['<mention url="user://c4040000-0000-4000-8000-0000000000c1" />', '<unknown url="https://www.notion.so/c40400000000400080000000000000d1" alt="breadcrumb" />', '<columns>', '<date start="2027-04-10" start-time="10:00" time-zone="Europe/Madrid" />'])
    assert.throws(() => fromV2(V2.replace("The shed key is with Carla.", `The shed key is with Carla. ${unknown}`)), NotEstablished, unknown);
});

test("the Scope and For the brain toggles are read the same from either reply, and an unconverted v2 summary is refused", () => {
  const fromOne = buildExtractPlan([], { page: PAGE, summary: summaryOf(fromV1(V1)), transcript: transcriptOf(fromV1(V1)) });
  const fromTwo = buildExtractPlan([], { page: PAGE, summary: summaryOf(fromV2(V2)), transcript: transcriptOf(fromV2(V2)) });
  assert.equal(fromOne.ok, true, JSON.stringify(fromOne.problems));
  assert.equal(fromOne.shape, "lean");
  assert.deepEqual(fromTwo, fromOne);
  assert.deepEqual(fromOne.scopes, [{ item: "s2.i2", done_when: "the council confirms the warranty", due: "2027-03-15", project: null, notes: null, problems: [] }]);
  assert.deepEqual(fromOne.selection.filter((entry) => entry.explicit !== null).map((entry) => [entry.id, entry.effective]), [["s1", "use"], ["s2", "use"], ["s3", "meeting only"]]);
  assert.deepEqual(fromOne.quick.map((entry) => [entry.follow_up, entry.done]), [["q1", false], ["q2", true]]);
  const raw = V2.split("</meeting-notes>\n")[1]!.split('<toggle heading="h2">')[0]!;
  const refused = buildExtractPlan([], { page: PAGE, summary: raw, transcript: transcriptOf(fromV2(V2)) });
  assert.equal(refused.ok, false);
  assert.equal(refused.body, null);
  assert.ok(refused.problems.some((problem) => problem.code === "SELECTION_UNREADABLE"), JSON.stringify(refused.problems));
});

test("an extract read again from the v2 reply keeps its transcript_hash, suppresses nothing and changes no file", async (context) => {
  const dir = await fixtureCopy(context);
  gitInit(dir);
  const [summary, transcript] = [join(dir, "..", "summary.md"), join(dir, "..", "transcript.md")];
  const write = async (text: string) => { await writeFile(summary, summaryOf(text)); await writeFile(transcript, transcriptOf(text)); };
  await write(fromV1(V1));
  const files = ["--page", PAGE, "--summary", summary, "--transcript", transcript];
  const made = await brain(["source", "extract", ...files, "--title", "Garden call", "--date", "2026-12-17", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(made.code, 0, made.stdout);
  const id = made.json.data.created[0] as string;
  const note = parseFrontmatter(await readFile(join(dir, made.json.data.path), "utf8"));
  const before = await tree(dir);
  await write(fromV2(V2));
  const again = await brain(["source", "extract-plan", ...files, "--previous", id, "--brain", dir, "--json"]);
  assert.equal(again.code, 0, again.stdout);
  assert.equal(again.json.data.transcript_hash, note.attributes.transcript_hash);
  assert.equal(again.json.data.previous.transcript_changed, false);
  assert.deepEqual(again.json.data.previous.suppressed, []);
  assert.equal(again.json.data.write_required, false);
  assert.deepEqual(await tree(dir), before);
});

for (const kind of ["capture", "task"]) {
  test(`a ${kind} read again unchanged from the v2 reply is DUPLICATE_SOURCE and changes no file`, async (context) => {
    const dir = await fixtureCopy(context);
    const note = (body: string, frontmatter = {}) => ({ notes: [{ type: "source", title: "Garden call", file_date: "2026-12-17", frontmatter: { kind, source_key: `notion:${PAGE}`, ...(kind === "capture" ? { notion: PAGE } : {}), ...frontmatter }, body }] });
    const first = await run(dir, ["note", "new"], note(fromV1(V1)));
    assert.equal(first.code, 0, first.stdout);
    const [source] = first.json.data.created;
    const before = await tree(dir);
    const same = await run(dir, ["note", "new"], note(fromV2(V2), { replaces: source.id }));
    assert.equal(same.code, 0, same.stdout);
    assert.deepEqual(same.json.data.skipped.map((entry: { reason: string; existing: string }) => [entry.reason, entry.existing]), [["DUPLICATE_SOURCE", source.id]]);
    assert.deepEqual(await tree(dir), before);
  });
}

test("a Document body recorded from the v1 text plans nothing when its page is read in v2, accepted or not, and no file changes", async (context) => {
  const body = summaryOf(fromV1(V1));
  for (const accepted of [false, true]) {
    const dir = await fixtureCopy(context);
    await approveNote(dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
    const created = await run(dir, ["note", "new"], { notes: [{ type: "reference", title: "Garden call minutes", frontmatter: { summary: "The garden call's minutes.", origin: "promoted", promoted_from: "dec-7k2m9q4x" }, body }] });
    assert.equal(created.code, 0, created.stdout);
    const file = join(dir, created.json.data.created[0].path);
    const document = parseFrontmatter(await readFile(file, "utf8"));
    document.attributes.notion = DOCUMENT;
    document.attributes.notion_published = { "@content": textHash(body), "@notion_body": textHash(body), "@git_body": textHash(body) };
    await writeFile(file, serializeFrontmatter(document));
    await ignoreRuns(dir);
    const before = await tree(dir);
    const wording = { accepted, accepted_at: accepted ? "2026-12-17T10:00:00Z" : null, page_edited_at: "2026-12-17T10:00:00Z", body_markdown: summaryOf(fromV2(V2)), unconvertible: false, pending_revision: false, pending_refresh: false };
    const planned = await run(dir, ["sync", "plan"], { as_of: NOW, rows: [{ database: "documents", page_id: DOCUMENT, last_edited: "2026-12-17T10:00:00Z", properties: {}, wording }] });
    assert.equal(planned.code, 0, planned.stdout);
    const data = planned.json.data;
    assert.deepEqual([data.accepted_wording, data.wording_held, data.wording_waiting, data.updates, data.conflicts], [[], [], [], [], []]);
    assert.equal(data.clear_accepted.length, accepted ? 1 : 0);
    const applied = await run(dir, ["sync", "apply"], data, LATER);
    assert.equal(applied.code, 0, applied.stdout);
    assert.deepEqual(await tree(dir), before);
  }
});

test("the text shown to the person keeps every toggle's title and lines and no Notion tag, from either reply (cli §5.14.13, CC-662)", () => {
  assert.equal(shownText(fromV1(V1)), SHOWN);
  assert.equal(shownText(fromV2(V2)), SHOWN);
  assert.ok(V2.includes("<toggle>\nFor the brain"), "the v2 reply holds the toggle's tag");
  assert.equal(NOTION_TAG.exec(outsideCode(SHOWN)), null);
  for (const kept of ["For the brain\n\nAttendees: Ana, Ben, Carla\n\nProjects: Community garden", "Scope\n\nDone when: the council confirms the warranty", "## My notes\n\nThe shed key is with Carla.", "- [ ] Send Ben the `supplier-list` file [q1]\n- [x] Share the notes with Community garden [q2]", "# Garden call minutes\n\n", "a gap of < 2 weeks.", "[s3] Selection: Meeting only"]) assert.ok(SHOWN.includes(kept), kept);
});

test("a regular Markdown page reads as the same text and is shown with its content whole", () => {
  const page = "## Hours\nCore hours 10:00 to 16:00.\n## Deploys\n- No deploy on Thursday after 16:00\n- Ask Carmen first\n```\n<details> stays in code\n```\n";
  assert.equal(form(page.replace(/```[\s\S]*```\n/, "")), "either");
  assert.equal(fromV1(page), `${page}\n`);
  assert.equal(shownText(fromV1(page)), "## Hours\n\nCore hours 10:00 to 16:00.\n\n## Deploys\n\n- No deploy on Thursday after 16:00\n- Ask Carmen first\n\n```\n<details> stays in code\n```\n");
});

test("a form Notion's documentation doesn't show is never shown as a guess", () => {
  assert.throws(() => shownText('Ask <mention-user url="user://c4040000-0000-4000-8000-0000000000c1">Ana</mention-user>\n'), NotEstablished);
  assert.throws(() => shownText("<columns>\nOne\n</columns>\n"), NotEstablished);
});
