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
import { brain, ignoreRuns } from "./pull-fixture.ts";

const FIXTURE = join(import.meta.dirname, "fixtures", "notion-markdown");
const fixture = (name: string) => readFile(join(FIXTURE, name), "utf8");
const EXPECTED = await fixture("expected.md");
const V1 = JSON.parse(await fixture("v1-reply.json")).markdown as string;
const V2 = JSON.parse(await fixture("v2-reply.json")).markdown as string;
const NOW = "2026-12-17T10:05:00Z";
const LATER = "2026-12-17T11:05:00Z";
const PAGE = "c4040000-0000-4000-8000-0000000000a1";
const DOCUMENT = "c4040000-0000-4000-8000-0000000000b1";

class NotEstablished extends Error {}

const ZONES: Record<string, string> = { UTC: "+00:00", "Etc/GMT-1": "+01:00", "Etc/GMT+5": "-05:00" };
function dateText(tag: string): string {
  const attributes = Object.fromEntries([...tag.matchAll(/([A-Za-z-]+)="([^"]*)"/g)].map((match) => [match[1]!.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), match[2]!]));
  const { start, startTime, end, endTime, timeZone, ...other } = attributes;
  if (Object.keys(other).length > 0 || start === undefined) throw new NotEstablished(tag);
  const side = (date: string, time: string | undefined) => {
    if (time === undefined) return date;
    const offset = ZONES[timeZone ?? ""];
    if (offset === undefined) throw new NotEstablished(`a named zone is read from the block: ${tag}`);
    return `${date}T${time}:00.000${offset}`;
  };
  return end === undefined ? side(start, startTime) : `${side(start, startTime)} → ${side(end, endTime)}`;
}
const datesWritten = (text: string) => text.replace(/<mention-date [^>]*\/>|<date [^>]*\/>/g, dateText);

const V1_FORM = /<details|<summary>|<mention-[a-z]+[ >]|\{toggle=|\{color=|readOnlyViewMeetingNoteUrl|<empty-block\/>|<span underline=/;
const V2_FORM = /<toggle[ >]|<\/?(?:b|i|s|u|code)>|<mention [^>]*>|<date [^>]*\/>|<meeting-notes-section-|view-url=|<(?:p|h[1-4]|todo|quote)[ >]|<p \/>|<br \/>|\n[ \t]*\n/;
function form(markdown: string): "v1" | "v2" | "either" | null {
  const [one, two] = [V1_FORM.test(markdown), V2_FORM.test(markdown)];
  return one && two ? null : one ? "v1" : two ? "v2" : "either";
}

const V1_ESCAPED = /[\\*~`$[\]>{}|^]/g;
function inlineV1(text: string): string {
  const parts = text.split(/(\\<|<[^>]+>)/);
  let code = false;
  return parts.map((part) => {
    if (part === "\\<") return part;
    if (part.startsWith("<")) {
      const tag = /^<(\/?)([a-z0-9-]+)((?:\s[^>]*)?)\s*(\/?)>$/.exec(part);
      if (tag === null) throw new NotEstablished(part);
      const [, close, name, attributes] = tag;
      if (name === "code") { code = close === ""; return "`"; }
      if (name === "b") return "**";
      if (name === "i") return "*";
      if (name === "s") return "~~";
      if (name === "u") return close ? "</span>" : '<span underline="true">';
      if (name === "span") return part;
      if (name === "br") return "<br>";
      if (name === "date") return part;
      if (name === "mention") {
        if (close) return "</mention-page>";
        if (/url="user:\/\/|url="(?:agent|group|collection):\/\//.test(attributes!) || /type="(?!database")/.test(attributes!)) throw new NotEstablished(part);
        if (/type="database"/.test(attributes!)) throw new NotEstablished(`a database mention's closing tag: ${part}`);
        return `<mention-page${attributes!.trimEnd()}>`;
      }
      throw new NotEstablished(part);
    }
    return code ? part : part.replace(V1_ESCAPED, (character) => `\\${character}`);
  }).join("");
}

function textV1(line: string): string {
  const box = /^(\s*(?:- \[[ x]\] |- |\d+\. |#{1,3} ))(.*)$/.exec(line);
  return box ? box[1] + inlineV1(box[2]!) : inlineV1(line);
}

const CONTAINER = /^<(toggle|meeting-notes|meeting-notes-section-(?:summary|notes|transcript)|p|h[1-3])((?:\s[^>]*)?)>$/;
function closing(lines: string[], from: number, name: string): number {
  let depth = 0;
  for (let index = from; index < lines.length; index += 1) {
    if (new RegExp(`^<${name}(?:\\s[^>]*)?>$`).test(lines[index]!)) depth += 1;
    else if (lines[index] === `</${name}>` && (depth -= 1) === 0) return index;
  }
  throw new NotEstablished(`<${name}> is not closed`);
}

function blocksV1(lines: string[], depth: number): string[] {
  const out: string[] = [];
  const tabs = (extra = 0) => "\t".repeat(depth + extra);
  const sections: Record<string, string> = { "meeting-notes-section-summary": "summary", "meeting-notes-section-notes": "notes", "meeting-notes-section-transcript": "transcript" };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (line.trim() === "") continue;
    const open = CONTAINER.exec(line);
    if (open === null) {
      if (/^<[a-z]/.test(line) && !/^<(?:b|i|s|u|code|mention|date|span)[ >]/.test(line)) throw new NotEstablished(line);
      const list = /^( *)(.*)$/.exec(line)!;
      if (list[1]!.length % 2 !== 0) throw new NotEstablished(`a list nested by ${list[1]!.length} spaces`);
      out.push(`${tabs(list[1]!.length / 2)}${textV1(list[2]!)}`);
      continue;
    }
    const [, name, attributes] = open as unknown as [string, string, string];
    const end = closing(lines, index, name);
    const inner = lines.slice(index + 1, end);
    index = end;
    if (name === "meeting-notes") {
      const url = /^ view-url="([^"]+)"$/.exec(attributes);
      if (url === null) throw new NotEstablished(line);
      out.push(`${tabs()}<meeting-notes readOnlyViewMeetingNoteUrl="${url[1]}">`, ...blocksV1(inner, depth + 1), `${tabs()}</meeting-notes>`);
    } else if (name in sections) {
      if (attributes !== "") throw new NotEstablished(line);
      out.push(`${tabs()}<${sections[name]}>`, ...blocksV1(inner, depth + 1), `${tabs()}</${sections[name]}>`);
    } else if (name === "toggle") {
      const [title, ...children] = inner;
      const heading = /^ heading="h([1-3])"$/.exec(attributes);
      if (heading) out.push(`${tabs()}${"#".repeat(Number(heading[1]))} ${inlineV1(title!)} {toggle="true"}`);
      else if (attributes === "") out.push(`${tabs()}<details>`, `${tabs()}<summary>${inlineV1(title!)}</summary>`);
      else throw new NotEstablished(line);
      out.push(...blocksV1(children, depth + 1));
      if (!heading) out.push(`${tabs()}</details>`);
    } else {
      const color = /^ color="([a-z_]+)"$/.exec(attributes);
      if (color === null || inner.length !== 1) throw new NotEstablished(line);
      const prefix = name === "p" ? "" : `${"#".repeat(Number(name.slice(1)))} `;
      out.push(`${tabs()}${prefix}${inlineV1(inner[0]!)} {color="${color[1]}"}`);
    }
  }
  return out;
}

function fromV2(markdown: string): string {
  if (form(markdown) === null || form(markdown) === "v1") throw new NotEstablished("not a v2 reply");
  return `${datesWritten(blocksV1(markdown.split("\n"), 0).join("\n"))}\n`;
}
function fromV1(markdown: string): string {
  if (form(markdown) === null || form(markdown) === "v2") throw new NotEstablished("not a v1 reply");
  return `${datesWritten(markdown)}\n`;
}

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
  for (const unknown of ['<mention url="user://c4040000-0000-4000-8000-0000000000c1" />', '<unknown url="https://www.notion.so/c40400000000400080000000000000d1" alt="breadcrumb" />', '<callout icon="💡">', '<date start="2027-04-10" start-time="10:00" time-zone="Europe/Madrid" />'])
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
  const dir = await fixtureCopy(context);
  const body = summaryOf(fromV1(V1));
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
  for (const accepted of [false, true]) {
    const wording = { accepted, accepted_at: accepted ? "2026-12-17T10:00:00Z" : null, page_edited_at: "2026-12-17T10:00:00Z", body_markdown: summaryOf(fromV2(V2)), unconvertible: false, pending_revision: false, pending_refresh: false };
    const planned = await run(dir, ["sync", "plan"], { as_of: NOW, rows: [{ database: "documents", page_id: DOCUMENT, last_edited: "2026-12-17T10:00:00Z", properties: {}, wording }] });
    assert.equal(planned.code, 0, planned.stdout);
    const data = planned.json.data;
    assert.deepEqual([data.accepted_wording, data.wording_held, data.wording_waiting, data.updates, data.conflicts], [[], [], [], [], []]);
    assert.equal(data.clear_accepted.length, accepted ? 1 : 0);
    const applied = await run(dir, ["sync", "apply"], data, LATER);
    assert.equal(applied.code, 0, applied.stdout);
  }
  assert.deepEqual(await tree(dir), before);
});
