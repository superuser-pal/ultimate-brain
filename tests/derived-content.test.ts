import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { passageHash } from "../src/lib/selection.ts";
import { excludableDecision, INPUT } from "./exclusion-fixture.ts";
import { approveNote, fixtureCopy, withPassages } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

const NOW = "2026-12-10T09:00:00Z";
const SYNC = "mtg-8c4n2p7w";
const PROJECT = "prj-9x4t1b7e";
const LIVE_NOTE = "dec-7k2m9q4x";
const LIVE_PATH = "knowledge/decisions/2026-12-03-use-supabase-for-auth.md";
const V2 = "sources/notion/2026-12-10-extract-v2.md";
const LIVE = "A live paragraph.";
const SECRET = "Pricing was 95,000.";
const ref = (n: number, text: string) => `^[src-ex1a3b4c#¶${n}:${passageHash(text)}]`;

async function run(dir: string, args: string[], input?: unknown, now = NOW) {
  const extra: string[] = [];
  if (input !== undefined) { const file = join(dir, "..", `in-${Math.random().toString(36).slice(2)}.json`); await writeFile(file, JSON.stringify(input)); extra.push("--input", file); }
  return brain([...args, ...extra, "--brain", dir, "--now", now, "--json"]);
}

const read = async (dir: string, id: string) => (await run(dir, ["query", "--read", id])).json.data.notes[0];

const reportBody = (first: string, links: string[]) => `## Where it stands\n\n${first}\n\n## Timeline\n\n${links.length === 0 ? "- None" : links.map((link) => `- 2026-12-03 · ${link}`).join("\n")}\n\n## Decisions in force\n\n- None\n\n## Open questions and risks\n\n- None\n\n## People involved\n\n- None\n\n## Gaps\n\n- None\n`;

async function captureAt(dir: string, at: string): Promise<void> {
  const file = join(dir, V2);
  await writeFile(file, (await readFile(file, "utf8")).replace(/^captured: .*$/m, `captured: ${at}`));
}

async function handReport(dir: string, id: string, frontmatter: string, links = ""): Promise<void> {
  await mkdir(join(dir, "reports"), { recursive: true });
  await writeFile(join(dir, `reports/2026-12-10-${id}.md`), `---\nid: ${id}\ntype: view\ntitle: Hand report ${id}\ncreated: 2026-12-10\nupdated: 2026-12-10\nview_kind: report\nquestion: q\n${frontmatter}\n---\n\n${reportBody(`On track. ${links}`, [])}`);
}

test("a report that links a view resting on an excluded note is withheld, to any depth and through a cycle once; the notes it rests on stay readable (eligibility.md §8 rules 1 and 5)", async (context) => {
  const dir = await fixtureCopy(context);
  const { note, exclude } = await excludableDecision(dir, SYNC, PROJECT, true);
  await approveNote(dir, note.path);
  assert.equal((await run(dir, ["views", "--project", PROJECT])).code, 0);
  const brief = (await readFile(join(dir, "projects/acme-website/brief.md"), "utf8"));
  assert.ok(brief.includes("Pricing call"), "the Brief links the decision while its evidence is live");
  const briefId = /^id: (vw-[0-9a-z]{8})$/m.exec(brief)![1]!;

  const first = await run(dir, ["report", "new"], { title: "Website: where we stand", question: "Where does the website stand?", body: reportBody("See the brief.", ["Brief ([Acme website brief](../projects/acme-website/brief.md))"]) });
  assert.equal(first.code, 0, first.stdout);
  const firstPath = first.json.data.path as string;
  const second = await run(dir, ["report", "new"], { title: "Overview", question: "Overview?", body: reportBody("See the other report.", [`Report ([website](../${firstPath}))`]) });
  assert.equal(second.code, 0, second.stdout);
  for (const id of [briefId, first.json.data.id, second.json.data.id]) assert.equal((await read(dir, id)).status, "ok", `${id} is read while nothing is excluded`);

  await exclude();
  await captureAt(dir, "2026-12-10T08:00:00Z");
  assert.deepEqual(await read(dir, briefId), { id: briefId, status: "withheld", reason: "restricted", cause: "dependency", rebuild: "views" }, "the Brief rests on the decision");
  assert.deepEqual(await read(dir, first.json.data.id), { id: first.json.data.id, status: "withheld", reason: "restricted", cause: "dependency", rebuild: "refresh" }, "a report on the Brief is withheld though it links no restricted note itself");
  assert.deepEqual(await read(dir, second.json.data.id), { id: second.json.data.id, status: "withheld", reason: "restricted", cause: "dependency", rebuild: "refresh" }, "and so is a report on that report");
  const candidates = (await run(dir, ["query", "--candidates", "website overview brief", "--types", "view"])).json.data.candidates.map((candidate: { id: string }) => candidate.id);
  assert.deepEqual(candidates.filter((id: string) => [briefId, first.json.data.id, second.json.data.id].includes(id)), [], "none is a candidate");

  const decision = await read(dir, note.id);
  assert.equal(decision.status, "ok");
  assert.equal(decision.title, null);
  assert.ok(decision.body.includes("Kept statement.") && !decision.body.includes("95,000"));
  const live = await read(dir, LIVE_NOTE);
  assert.equal(live.status, "ok");
  assert.equal(live.title, "Use Supabase for auth");

  await handReport(dir, "vw-cyc1a2b3", "generated_from: [vw-cyc4d5e6]\ngenerated_at: 2026-12-10T12:00:00Z", "[other](2026-12-10-vw-cyc4d5e6.md)");
  await handReport(dir, "vw-cyc4d5e6", "generated_from: [vw-cyc1a2b3]\ngenerated_at: 2026-12-10T12:00:00Z", "[other](2026-12-10-vw-cyc1a2b3.md)");
  assert.equal((await read(dir, "vw-cyc1a2b3")).status, "ok", "a cycle of live reports is read");
  await handReport(dir, "vw-cyc4d5e6", `generated_from: [vw-cyc1a2b3, ${note.id}]\ngenerated_at: 2026-12-10T12:00:00Z`, "[other](2026-12-10-vw-cyc1a2b3.md)");
  assert.equal((await read(dir, "vw-cyc1a2b3")).cause, "dependency", "the cycle rests on the restricted decision through its other report");

  assert.equal((await run(dir, ["views", "--project", PROJECT])).code, 0);
  assert.equal((await read(dir, briefId)).status, "ok", "the regenerated Brief is read again");
});

test("a report written before an exclusion stays withheld after the note is cleaned, and is read again after a refresh (eligibility.md §8 rule 2)", async (context) => {
  const dir = await fixtureCopy(context);
  const { note, exclude } = await excludableDecision(dir, SYNC, PROJECT, true);
  const created = await run(dir, ["report", "new"], { title: "Price: where we stand", question: "Where does the price stand?", body: reportBody("Price is 95,000, said on the call.", [`Auth chosen ([Use Supabase for auth](../${LIVE_PATH}))`]) });
  assert.equal(created.code, 0, created.stdout);
  const id = created.json.data.id as string;
  assert.equal((await read(dir, id)).status, "ok");

  await exclude();
  await captureAt(dir, "2026-12-10T10:00:00Z");
  assert.deepEqual(await read(dir, id), { id, status: "withheld", reason: "restricted", cause: "stale", rebuild: "refresh" });

  const file = join(dir, note.path);
  const cleaned = (await readFile(file, "utf8")).replace(/^SECRET .*\n/m, "").replace(/^sources:/m, `lineage_cleared: [${INPUT}]\nsources:`);
  await writeFile(file, cleaned);
  const records = join(dir, "_suppressions", `${INPUT}.json`);
  const value = JSON.parse(await readFile(records, "utf8"));
  value.records[0].status = "reconciled";
  value.records[0].reconciled_at = "2026-12-10T10:30:00Z";
  await writeFile(records, JSON.stringify(value));
  const decision = await read(dir, note.id);
  assert.equal(decision.title, "Pricing call", "the cleaned note is whole again, with its title");
  assert.equal(decision.restricted, false);
  assert.deepEqual(await read(dir, id), { id, status: "withheld", reason: "restricted", cause: "stale", rebuild: "refresh" }, "a cleanup doesn't make the older report fresh");

  const refreshed = await run(dir, ["report", "new"], { refresh: id, body: reportBody("No price is recorded.", [`Auth chosen ([Use Supabase for auth](../${LIVE_PATH}))`]) }, "2026-12-10T11:00:00Z");
  assert.equal(refreshed.code, 0, refreshed.stdout);
  const after = await read(dir, id);
  assert.equal(after.status, "ok", "the refresh is read");
  assert.ok(!JSON.stringify(after).includes("95,000"));
});

test("a report whose provenance or freshness can't be read is withheld whole, naming only its id, reason, cause and rebuild (eligibility.md §8 rule 3)", async (context) => {
  const dir = await fixtureCopy(context);
  const { exclude } = await excludableDecision(dir, SYNC, PROJECT, true);
  await handReport(dir, "vw-unr0a1b2", "generated_from: [dec-7k2m9q4x]\ngenerated_at: 2026-12-10T12:00:00Z");
  assert.equal((await read(dir, "vw-unr0a1b2")).status, "ok", "with no suppression record nothing is withheld");
  await exclude();
  await captureAt(dir, "2026-12-10T08:00:00Z");
  assert.equal((await read(dir, "vw-unr0a1b2")).status, "ok", "readable provenance, written after the exclusion");

  const proposal = /^id: (prp-[0-9a-z]{8})$/m.exec(await readFile(join(dir, "_proposals/2026-12-03-acme-launch-jan-feb.md"), "utf8"))![1]!;
  await handReport(dir, "vw-prp0a1b2", `generated_from: [${proposal}]\ngenerated_at: 2026-12-10T12:00:00Z`);
  assert.deepEqual(await read(dir, "vw-prp0a1b2"), { id: "vw-prp0a1b2", status: "withheld", reason: "restricted", cause: "dependency", rebuild: "refresh" }, "generated_from names a proposal");
  await handReport(dir, "vw-prp0a1b2", "generated_from: []\ngenerated_at: 2026-12-10T12:00:00Z", "[the proposal](../_proposals/2026-12-03-acme-launch-jan-feb.md)");
  assert.deepEqual(await read(dir, "vw-prp0a1b2"), { id: "vw-prp0a1b2", status: "withheld", reason: "restricted", cause: "dependency", rebuild: "refresh" }, "the body links a proposal");

  const withheld = (id: string) => ({ id, status: "withheld", reason: "restricted", cause: "unreadable", rebuild: "refresh" });
  await handReport(dir, "vw-unr0a1b2", "generated_from: dec-7k2m9q4x\ngenerated_at: 2026-12-10T12:00:00Z");
  assert.deepEqual(await read(dir, "vw-unr0a1b2"), withheld("vw-unr0a1b2"), "generated_from that isn't a list");
  await handReport(dir, "vw-unr0a1b2", "generated_at: 2026-12-10T12:00:00Z");
  assert.deepEqual(await read(dir, "vw-unr0a1b2"), withheld("vw-unr0a1b2"), "no generated_from");
  await handReport(dir, "vw-unr0a1b2", "generated_from: [dec-7k2m9q4x]\ngenerated_at: last week");
  assert.deepEqual(await read(dir, "vw-unr0a1b2"), withheld("vw-unr0a1b2"), "a generated_at that is no time");
  await handReport(dir, "vw-unr0a1b2", "generated_from: [dec-7k2m9q4x]");
  assert.deepEqual(await read(dir, "vw-unr0a1b2"), withheld("vw-unr0a1b2"), "no generated_at");
  await handReport(dir, "vw-unr0a1b2", "generated_from: [dec-7k2m9q4x]\ngenerated_at: 2026-12-10T12:00:00Z");
  const file = join(dir, V2);
  await writeFile(file, (await readFile(file, "utf8")).replace(/^captured: .*\n/m, ""));
  assert.deepEqual(await read(dir, "vw-unr0a1b2"), withheld("vw-unr0a1b2"), "the extract version a record names has no captured time");
});

test("index.md, the JSON index and the views keep no title, alias or summary of a restricted note, and show one with a restricted claim by type and id (eligibility.md §6 rule 5)", async (context) => {
  const dir = await fixtureCopy(context);
  const { note: whole, exclude } = await excludableDecision(dir, SYNC, PROJECT, "unmapped");
  const wholeFile = join(dir, whole.path);
  await writeFile(wholeFile, (await readFile(wholeFile, "utf8")).replace(/^title: .*$/m, "title: Budget cut to 40,000").replace(/^summary: .*$/m, "summary: Budget cut to 40,000 for launch").replace(/^sources:/m, "aliases: ['budget 40,000']\ntags: [budget-40k]\nsources:"));
  const made = await run(dir, ["note", "new"], { notes: [{ type: "decision", title: "Price set at 95,000", frontmatter: { summary: "Price set at 95,000.", aliases: ["price 95,000"], date: "2026-12-04", assessment: "accepted", projects: [PROJECT], sources: [SYNC] }, body: `Vendor stays Acme. ${ref(1, LIVE)}\n\nThe price is set at 95,000. ${ref(2, SECRET)}\n` }] });
  assert.equal(made.code, 0, made.stdout);
  const part = made.json.data.created[0] as { id: string; path: string };
  await approveNote(dir, whole.path);
  await approveNote(dir, part.path);
  assert.equal((await run(dir, ["index"])).code, 0);
  assert.equal((await run(dir, ["views"])).code, 0);
  assert.ok((await readFile(join(dir, "index.md"), "utf8")).includes("Price set at 95,000"), "listed with its title while the evidence is live");

  await exclude();
  assert.equal((await run(dir, ["index"])).code, 0);
  assert.equal((await run(dir, ["views"])).code, 0);
  const restricted = ["40,000", "95,000", "Budget cut", "budget-40k", "Price set", "price 95,000"];
  const index = await readFile(join(dir, "index.md"), "utf8");
  for (const text of restricted) assert.ok(!index.includes(text), `index.md holds no "${text}"`);
  assert.ok(index.includes(`- (title withheld: awaiting cleanup) — ${whole.id} · date: 2026-12-03 · assessment: accepted`), "the whole note stays listed, by id");
  assert.ok(index.includes(`- (title withheld: awaiting cleanup) — ${part.id} · date: 2026-12-04 · assessment: accepted`), "and the note with a restricted claim");
  assert.ok(!index.includes(whole.path) && !index.includes(part.path), "with no link: the file name repeats the title");
  assert.ok(index.includes("[Use Supabase for auth]"), "a note with no restricted part keeps its title");

  const json = (await run(dir, ["index", "--check"])).json.data;
  const entries = new Map(json.notes.map((entry: { id: string }) => [entry.id, entry]));
  for (const id of [whole.id, part.id]) {
    const entry = entries.get(id) as Record<string, unknown>;
    assert.equal(entry.title, null);
    assert.equal(entry.summary, null);
    assert.deepEqual(entry.aliases, []);
    assert.deepEqual(entry.tags, []);
  }
  const knowledge = json.notes.filter((entry: { type: string }) => !["source", "memory", "proposal"].includes(entry.type));
  for (const text of restricted) assert.ok(!JSON.stringify(knowledge).includes(text), `the JSON index's knowledge notes and views hold no "${text}"`);

  const views = await Promise.all(["projects/acme-website/brief.md", "projects/acme-website/decision-log.md", "areas/briefs/clients.md"].map((path) => readFile(join(dir, path), "utf8")));
  for (const view of views) for (const text of restricted) assert.ok(!view.includes(text), `a view holds no "${text}"`);
  assert.ok(views[0]!.includes(`- 2026-12-04 — decision ${part.id}, title withheld: awaiting cleanup (accepted)`), "the Brief shows the note with a restricted claim by type and id");
  const log = views[1]!;
  assert.ok(log.includes(`- 2026-12-04 — decision ${part.id}, title withheld: awaiting cleanup — accepted`), "the Decision log shows the note with a restricted claim by type and id");
  assert.ok(!log.includes(whole.id), "and leaves out the note restricted whole");
  assert.ok(!/^generated_from:.*$/m.exec(log)![0].includes(part.id) && !log.includes(`  - ${part.id}`), "the label rests nothing on the note");
});

test("sync render publishes a withheld report as a notice, and a decision with a restricted part only through its project's Decision log, by type and id: the decision itself has no page (cli §5.14.4, 0099)", async (context) => {
  const dir = await fixtureCopy(context);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.databases.documents = "a1000000-0000-4000-8000-00000000000d";
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const { note, exclude } = await excludableDecision(dir, SYNC, PROJECT, true);
  const file = join(dir, note.path);
  await writeFile(file, (await readFile(file, "utf8")).replace(/^title: .*$/m, "title: Price set at 95,000"));
  await approveNote(dir, note.path);
  const report = await run(dir, ["report", "new"], { title: "Price: where we stand", question: "Where does the price stand?", body: reportBody("Price is 95,000, said on the call.", [`Auth chosen ([Use Supabase for auth](../${LIVE_PATH}))`]) });
  assert.equal(report.code, 0, report.stdout);
  const reportId = report.json.data.id as string;
  const render = async (id: string) => (await run(dir, ["sync", "render", "--ids", id])).json.data.items[0];
  const skipped = async (id: string) => { const data = (await run(dir, ["sync", "render", "--ids", id])).json.data; return { items: data.items, skipped: data.skipped }; };

  assert.deepEqual(await skipped(note.id), { items: [], skipped: [{ id: note.id, reason: "NO_DATABASE" }] });
  const beforeReport = await render(reportId);
  assert.ok(String(beforeReport.body).includes("95,000"));

  await exclude();
  await captureAt(dir, "2026-12-10T10:00:00Z");
  assert.deepEqual(await skipped(note.id), { items: [], skipped: [{ id: note.id, reason: "NO_DATABASE" }] }, "still no page once restricted");

  const withheld = await render(reportId);
  assert.equal(withheld.properties.Name.value, `report ${reportId}, withheld: refresh to rebuild`);
  assert.match(String(withheld.body), /^Withheld: this report rests on content you excluded/);
  assert.ok(!JSON.stringify(withheld).includes("95,000"), "the report's prose isn't published");
  assert.equal(withheld.properties["Refresh asked"], undefined, "a notice is no refresh: Refresh asked stays as you ticked it");
  assert.equal(withheld.published["@git_body"], undefined, "and it sets no wording baseline");

  assert.equal((await run(dir, ["views", "--project", PROJECT])).code, 0);
  const project = await render(PROJECT);
  assert.ok(!JSON.stringify(project).includes("95,000") && !JSON.stringify(project).includes("Price set"));
  assert.ok(String(project.sections["Decision log"]).includes(`decision ${note.id}, title withheld: awaiting cleanup`));
});

test("notices, marks and the digest's line on a Notion page are in the space's language, whatever language you are spoken to in (language.md §7)", async (context) => {
  const dir = await fixtureCopy(context);
  const speak = async (replies: string, space: string) => {
    const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
    config.settings = { ...config.settings, language: replies };
    config.notion.language = space;
    config.notion.databases = { ...config.notion.databases, documents: "a1000000-0000-4000-8000-00000000000d", inbox: "a1000000-0000-4000-8000-00000000000c" };
    await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  };
  const { note, exclude } = await excludableDecision(dir, SYNC, PROJECT, true);
  await approveNote(dir, note.path);
  assert.equal((await run(dir, ["views", "--project", PROJECT])).code, 0);
  const made = async (title: string, link: string, now: string) => (await run(dir, ["report", "new"], { title, question: "Q?", body: reportBody("One guess. ^[inferred]", [link]) }, now)).json.data as { id: string; path: string };
  const { id: excluded } = await made("Price", `Priced ([Pricing call](../${note.path}))`, NOW);
  const capture = "sources/chats/2026-12-10-note.md";
  await mkdir(join(dir, "sources/chats"), { recursive: true });
  await writeFile(join(dir, capture), `---\nid: src-cap1a2b3\ntype: source\ntitle: A pasted chat\nkind: chat\ncaptured: 2026-12-10\ncontent_hash: ${"c".repeat(64)}\ndigest: Two points.\n---\nOne two three.\n`);
  await exclude();
  await captureAt(dir, "2026-12-10T10:00:00Z");
  const { id: fresh, path: freshPath } = await made("Auth", `Auth ([Use Supabase for auth](../${LIVE_PATH}))`, "2026-12-10T11:00:00Z");
  const item = async (id: string) => { const made = await run(dir, ["sync", "render", "--ids", id]); assert.equal(made.code, 0, made.stdout); return made.json.data.items[0]; };
  const shown = async () => {
    const [report, project, guess, digest] = [await item(excluded), await item(PROJECT), await item(fresh), await item("src-cap1a2b3")];
    return [report.properties.Name?.value ?? report.properties.Nombre.value, report.body, JSON.stringify(project.sections), guess.body, digest.body].map(String);
  };
  const expected = {
    en: [/, withheld: /, /^Withheld: this report rests on/, /Withheld: this view rests on a note/, /\(AI inference\)/, / 3 words\*/],
    es: [/, retenido: /, /^Retenido: este reporte se basa/, /Retenida: esta vista se basa en una nota/, /\(inferencia de IA\)/, / 3 palabras\*/],
  };
  for (const [replies, space] of [["es", "en"], ["en", "es"]] as const) {
    await speak(replies, space);
    (await shown()).forEach((text, at) => assert.match(text, expected[space][at]!, `replies in ${replies}, Notion in ${space}`));
  }

  const local = join(dir, LIVE_PATH);
  await writeFile(local, (await readFile(local, "utf8")).replace("lifecycle: ", "reach: local\nlifecycle: "));
  const onNotion = join(dir, freshPath);
  await writeFile(onNotion, (await readFile(onNotion, "utf8")).replace("view_kind: ", "notion: e1000000-0000-4000-8000-000000000001\nview_kind: "));
  for (const [replies, space, notice] of [["es", "en", /^Withheld: this report is out of date/], ["en", "es", /^Retenido: este reporte no está al día/]] as const) {
    await speak(replies, space);
    assert.match(String((await item(fresh)).body), notice, `a report on a local note, Notion in ${space}`);
  }
});

test("a live line's link to a note in the awaiting-cleanup form, or restricted whole, keeps its text and loses its target on every surface; a link to an eligible note is unchanged (cli §5.13, CC-176's question 4)", async (context) => {
  const dir = await fixtureCopy(context);
  const { note: part, exclude } = await excludableDecision(dir, SYNC, PROJECT, true);
  const made = await run(dir, ["note", "new"], { notes: [{ type: "decision", title: "Budget cut to 40,000", frontmatter: { summary: "s", date: "2026-12-03", assessment: "accepted", projects: [PROJECT], sources: [SYNC] }, body: `An unsourced remark.\n\nThe budget is cut. ${ref(2, SECRET)}\n` }] });
  assert.equal(made.code, 0, made.stdout);
  const whole = made.json.data.created[0] as { id: string; path: string };
  const slug = (path: string) => path.split("/").pop()!.replace(/\.md$/, "");
  const name = (path: string) => path.split("/").pop()!;
  const meeting = join(dir, "knowledge/meetings/2026-12-03-acme-sync.md");
  await writeFile(meeting, `${await readFile(meeting, "utf8")}\nSee [the price call](../decisions/${name(part.path)}), [the budget](../decisions/${name(whole.path)}) and [the auth choice](../decisions/2026-12-03-use-supabase-for-auth.md).\nAlso [titled](../decisions/${name(part.path)} "Price") and ![shown](<../decisions/${name(whole.path)}>), [by reference][p] and <../decisions/${name(part.path)}>.\n\n[p]: ../decisions/${name(part.path)} "Price"\n`);
  const decision = join(dir, LIVE_PATH);
  await writeFile(decision, `${await readFile(decision, "utf8")}\nRelated: [the price call](${name(part.path)}) and [Use Firebase for auth](2026-10-01-use-firebase-for-auth.md).\n`);
  const linked = (await read(dir, SYNC)).body as string;
  assert.ok(linked.includes(name(part.path)) && linked.includes(name(whole.path)), "while the evidence is live the links are returned");

  await exclude();
  const read2 = await run(dir, ["query", "--read", `${SYNC},${LIVE_NOTE}`]);
  const [sync, live] = read2.json.data.notes;
  assert.equal(sync.status, "ok");
  assert.ok(sync.body.includes("See the price call, the budget and [the auth choice](../decisions/2026-12-03-use-supabase-for-auth.md)."), "text kept, target dropped; the eligible link unchanged");
  assert.ok(sync.body.includes("Also titled and shown, [by reference][p] and ."), "a titled link, an image, a reference and a target in angle brackets name no file");
  assert.ok(/\n {10,}\n?$/.test(sync.body), "the reference definition is spaces of the same length");
  assert.equal(sync.title, "Acme sync", "the linking note is not restricted by it");
  assert.equal(sync.restricted, true);
  assert.ok(live.body.includes("Related: the price call and [Use Firebase for auth](2026-10-01-use-firebase-for-auth.md)."));
  const candidates = await run(dir, ["query", "--candidates", "price call budget auth choice"]);
  for (const out of [read2, candidates]) for (const path of [part.path, whole.path]) {
    assert.ok(!out.stdout.includes(slug(path)), `no slug ${slug(path)} in ${out.json.command}`);
    assert.ok(!out.stdout.includes(path), "and no path");
  }

  await approveNote(dir, LIVE_PATH);
  const page = (await run(dir, ["sync", "render", "--ids", LIVE_NOTE])).json.data;
  assert.deepEqual(page.skipped, [{ id: LIVE_NOTE, reason: "NO_DATABASE" }]);
  for (const path of [part.path, whole.path]) assert.ok(!JSON.stringify(page).includes(slug(path)));
});
