import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { keyLayerLine } from "../src/lib/key-layer-checks.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { answersWorld, EXCLUDED_LINE, EXCLUDED_WORD, INPUT, put } from "./answers-world.ts";
import { testPackageRoot } from "./helpers.ts";
import { tree } from "./weekly-world.ts";

const TODAY = "2027-03-01";
const AREA = "area-kkkk0001";
const PERSON = "per-kkkk0001";
const day = (created: string, updated = created) => ({ created, updated });

async function cli(dir: string, args: string[], now = `${TODAY}T10:00:00Z`) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const io = { write: (value: string) => out.push(value) };
  const code = await runCli([...args, "--brain", dir, "--now", now, "--json"], { io: { stdout: io, stderr: io }, env: { PATH: "" }, homeDirectory: dirname(dir), hostname: "this-host" });
  return { code, json: JSON.parse(out.join("")) };
}

const layerOf = async (dir: string) => (await cli(dir, ["recall", "--key-layer"])).json.data;
const checksOf = async (dir: string, id: string) => (await layerOf(dir)).checks.filter((entry: any) => entry.id === id);

const area = (dir: string, dates = day(TODAY)) =>
  put(dir, `areas/${AREA}.md`, { id: AREA, type: "area", title: "Bakery", summary: "The bakery.", lifecycle: "reviewed", ...dates }, "An Area.\n");
const project = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}, fields: Record<string, unknown> = {}) =>
  put(dir, `projects/${id}/project.md`, { id, type: "project", title, summary: `${title}.`, lifecycle: "reviewed", ...day(TODAY), notion_fields: { status: "Active", ...fields }, ...extra }, "A project.\n");
const person = (dir: string, created: string) =>
  put(dir, `knowledge/people/${PERSON}.md`, { id: PERSON, type: "person", title: "Lena Ruiz", summary: "A baker.", lifecycle: "reviewed", ...day(created) }, "A person.\n");
const meeting = (dir: string, id: string, date: string, extra: Record<string, unknown> = {}, body = "Minutes.\n") =>
  put(dir, `knowledge/meetings/${id}.md`, { id, type: "meeting", title: id, summary: "A meeting.", lifecycle: "reviewed", date, ...day(date), ...extra }, body);
const memory = (dir: string, id: string, updated: string, extra: Record<string, unknown> = {}) =>
  put(dir, `memories/2026/09/${id}.md`, { id, type: "memory", title: id, summary: "I answer email before ten", lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api", sources: ["agent:claude-code/2026-09-01-session"], ...day("2026-09-01", updated), ...extra }, "Learned.\n");

test("recall --key-layer shows the rules, memories, Areas, projects and people, and what marks an item in is the pack's table", async (context) => {
  const { dir } = await answersWorld(context);
  await writeFile(join(dir, "AGENTS.md"), `${await readFile(join(dir, "AGENTS.md"), "utf8")}\n- I write in British English.\nDrop folder: /somewhere/else\n`);
  await area(dir);
  await person(dir, TODAY);
  await project(dir, "prj-kkkk0001", "Oven", { people: [PERSON] });
  await project(dir, "prj-kkkk0002", "Planned shop", {}, { status: "Planned" });
  const before = await tree(dir);
  const { code, json } = await cli(dir, ["recall", "--key-layer"]);
  assert.equal(code, 0);
  const { data } = json;
  assert.deepEqual(Object.keys(data), ["rules", "memories", "areas", "projects", "people", "withheld", "checks"]);
  assert.ok(data.rules.includes("I write in British English."), JSON.stringify(data.rules));
  assert.ok(!JSON.stringify(data).includes("/somewhere/else"), "the drop folder's line is out");
  assert.deepEqual(data.memories.map((entry: any) => entry.scope), ["general"]);
  assert.ok(data.areas.some((entry: any) => entry.id === AREA && entry.title === "Bakery" && entry.path === `areas/${AREA}.md`));
  assert.ok(data.projects.some((entry: any) => entry.title === "Oven"));
  assert.ok(!data.projects.some((entry: any) => entry.title === "Planned shop"));
  assert.ok(data.people.some((entry: any) => entry.id === PERSON));
  assert.ok(!JSON.stringify(data).includes(EXCLUDED_WORD));
  assert.deepEqual(await tree(dir), before, "nothing is written");
});

test("recall --key-layer goes with no other mode or option", async (context) => {
  const { dir } = await answersWorld(context);
  for (const extra of [["--pack"], ["--list"], ["--search", "x"], ["--repo", dir], ["--task", "x"], ["--budget", "300"], ["--limit", "3"], ["--include-superseded"]]) {
    const { json } = await cli(dir, ["recall", "--key-layer", ...extra]);
    assert.equal(json.error.code, "USAGE", extra.join(" "));
  }
});

test("project-ended fires the day after the end date, and takes the place of project-idle", async (context) => {
  const { dir } = await answersWorld(context);
  await project(dir, "prj-kkkk0001", "Oven", day("2027-01-01"), { dates: { start: "2026-12-01", end: "2027-02-28" } });
  await project(dir, "prj-kkkk0002", "Till", {}, { dates: { start: "2026-12-01", end: TODAY } });
  assert.deepEqual(await checksOf(dir, "prj-kkkk0001"), [{ check: "project-ended", id: "prj-kkkk0001", text: "Oven ended on 28 Feb and is still active." }]);
  assert.deepEqual(await checksOf(dir, "prj-kkkk0002"), []);
});

test("project-idle fires at 21 days with nothing done or mentioned, as the assistant's signal does", async (context) => {
  const { dir } = await answersWorld(context);
  await project(dir, "prj-kkkk0001", "Oven", day("2027-02-08"));
  await project(dir, "prj-kkkk0002", "Till", day("2027-02-09"));
  await project(dir, "prj-kkkk0003", "Sign", day("2027-01-01"));
  await meeting(dir, "mtg-kkkk0001", "2027-02-20", { projects: ["prj-kkkk0003"] });
  assert.deepEqual(await checksOf(dir, "prj-kkkk0001"), [{ check: "project-idle", id: "prj-kkkk0001", text: "Nothing done or mentioned in Oven for 21 days." }]);
  assert.deepEqual(await checksOf(dir, "prj-kkkk0002"), []);
  assert.deepEqual(await checksOf(dir, "prj-kkkk0003"), []);
});

test("brief-old fires when a reviewed decision or meeting is 60 or more days newer than the note", async (context) => {
  const { dir } = await answersWorld(context);
  await area(dir, day("2026-12-01"));
  await meeting(dir, "mtg-kkkk0001", "2027-01-29", { area: AREA });
  await meeting(dir, "mtg-kkkk0002", "2027-02-10", { area: AREA, lifecycle: "draft" });
  await meeting(dir, "mtg-kkkk0003", "2027-02-10", { area: AREA, projects: ["prj-kkkk0001"] });
  assert.deepEqual(await checksOf(dir, AREA), [], "59 days, a draft, and a project's meeting");
  await meeting(dir, "mtg-kkkk0001", "2027-01-30", { area: AREA });
  assert.deepEqual(await checksOf(dir, AREA), [{ check: "brief-old", id: AREA, text: "Bakery has newer decisions than its summary." }]);
});

test("person-quiet counts from the newest note that names them, then from their own note", async (context) => {
  const { dir } = await answersWorld(context);
  await project(dir, "prj-kkkk0001", "Oven", { people: [PERSON] });
  await person(dir, "2027-01-01");
  assert.deepEqual(await checksOf(dir, PERSON), [], "59 days after their note was written");
  await person(dir, "2026-12-31");
  const quiet = [{ check: "person-quiet", id: PERSON, text: "No meeting or note with Lena Ruiz for 60 days." }];
  assert.deepEqual(await checksOf(dir, PERSON), quiet);
  await meeting(dir, "mtg-kkkk0001", "2027-02-20", { attendees: [PERSON] });
  assert.deepEqual(await checksOf(dir, PERSON), []);
});

test("a note kept out counts for nothing: the date of an excluded meeting is never hinted at", async (context) => {
  const { dir } = await answersWorld(context);
  await project(dir, "prj-kkkk0001", "Oven", { people: [PERSON] });
  await person(dir, "2026-12-31");
  await meeting(dir, "mtg-kkkk0001", "2027-02-20", { attendees: [PERSON], sources: ["src-ex1a3b4c"], lineage_cleared: [INPUT] }, EXCLUDED_LINE);
  assert.equal((await checksOf(dir, PERSON))[0]?.text, "No meeting or note with Lena Ruiz for 60 days.");
});

test("memory-old fires 180 days after the memory was last confirmed", async (context) => {
  const { dir } = await answersWorld(context);
  await memory(dir, "mem-kkkkkkk1", "2026-09-02");
  await memory(dir, "mem-kkkkkkk2", "2026-09-03");
  assert.deepEqual(await checksOf(dir, "mem-kkkkkkk1"), [{ check: "memory-old", id: "mem-kkkkkkk1", text: `You approved "I answer email before ten" on 2 Sep 2026: still true?` }]);
  assert.deepEqual(await checksOf(dir, "mem-kkkkkkk2"), []);
});

test("\"still true\" is an update_fact on confirmed: the check goes quiet for 180 days, and no word of the memory changes (memory.md §6.4)", async (context) => {
  const { dir } = await answersWorld(context);
  const id = "mem-kkkkkkk1";
  await memory(dir, id, "2026-09-02");
  const path = join(dir, `memories/2026/09/${id}.md`);
  const read = async () => parseFrontmatter(await readFile(path, "utf8"));
  const recalled = async (now: string) => (await cli(dir, ["recall", "--list"], now)).json.data.memories.find((entry: any) => entry.id === id);
  const before = { file: await read(), recalled: await recalled(`${TODAY}T10:00:00Z`) };
  const input = async (value: unknown) => { const file = join(dirname(dir), "input.json"); await writeFile(file, JSON.stringify(value)); return file; };
  const confirm = async (date: string) => {
    const now = `${date}T10:00:00Z`;
    const session = `agent:brain-query/${date.replaceAll("-", "")}T095500Z`;
    const proposal = { kind: "update_fact", title: `Still true: ${id}`, why: "said it is still true", source: session, passages: [session], target: id, field: "confirmed", after: date };
    const made = await cli(dir, ["proposal", "new", "--input", await input({ proposals: [proposal] })], now);
    assert.equal(made.code, 0, JSON.stringify(made.json));
    const applied = await cli(dir, ["apply", "--input", await input({ decisions: [{ proposal: made.json.data.created[0].id, action: "approve", decided_at: now, decided_by: "chat" }] })], now);
    assert.equal(applied.json.data.summary.applied, 1, JSON.stringify(applied.json));
  };
  const firesOn = async (date: string) => (await cli(dir, ["recall", "--key-layer"], `${date}T10:00:00Z`)).json.data.checks.filter((entry: any) => entry.id === id).map((entry: any) => entry.text);

  assert.equal((await firesOn(TODAY)).length, 1);
  await confirm(TODAY);
  assert.deepEqual(await firesOn(TODAY), []);
  assert.deepEqual(await firesOn("2027-08-27"), [], "179 days later");
  assert.deepEqual(await firesOn("2027-08-28"), [`You approved "I answer email before ten" on 1 Mar 2027: still true?`]);
  await confirm("2027-08-28");
  assert.deepEqual(await firesOn("2027-08-28"), []);

  const file = await read();
  const { facts, timeline, updated, ...kept } = file.attributes;
  const { updated: _, ...were } = before.file.attributes;
  assert.deepEqual([kept, file.body], [were, before.file.body], "only the confirmation and its date are new");
  assert.deepEqual([facts, updated], [{ confirmed: "2027-08-28" }, "2027-08-28"]);
  assert.deepEqual((timeline as any[]).map(({ value, assessment }) => [value, assessment]), [[TODAY, "superseded"], ["2027-08-28", "accepted"]]);
  assert.deepEqual(await recalled("2027-08-28T10:00:00Z"), { ...before.recalled, updated: "2027-08-28" });
});

test("the checks come in the table's order, then by title, then by id, and one item can have several", async (context) => {
  const { dir } = await answersWorld(context);
  await memory(dir, "mem-kkkkkkk1", "2026-09-02");
  await person(dir, "2026-12-01");
  await project(dir, "prj-kkkk0003", "Alpha", day("2027-01-01"), { dates: { end: "2027-02-01" } });
  await project(dir, "prj-kkkk0002", "Alpha", day("2026-10-01"), { dates: { end: "2027-02-01" } });
  await project(dir, "prj-kkkk0001", "Beta", { ...day("2027-01-01"), people: [PERSON] });
  await meeting(dir, "mtg-kkkk0001", "2027-01-05", { projects: ["prj-kkkk0002"] });
  const { checks } = await layerOf(dir);
  assert.deepEqual(checks.filter((entry: any) => entry.id.includes("kkkk")).map((entry: any) => `${entry.check} ${entry.id}`), [
    "project-ended prj-kkkk0002", "project-ended prj-kkkk0003", "project-idle prj-kkkk0001", "brief-old prj-kkkk0002", `person-quiet ${PERSON}`, "memory-old mem-kkkkkkk1",
  ]);
});

test("status gives the counts and the ids the checks name, with no title", async (context) => {
  const { dir } = await answersWorld(context);
  await project(dir, "prj-kkkk0001", "Oven", day("2027-01-01"));
  const layer = await layerOf(dir);
  const { key_layer: summary } = (await cli(dir, ["status"])).json.data;
  assert.deepEqual(summary, {
    areas: layer.areas.length, projects: layer.projects.length, people: layer.people.length, rules: layer.rules.length, memories: layer.memories.length,
    withheld: layer.withheld, checks: layer.checks.map(({ check, id }: any) => ({ check, id })),
  });
  assert.ok(summary.checks.some((entry: any) => entry.id === "prj-kkkk0001"));
  assert.ok(!JSON.stringify(summary).includes("Oven"));
});

test("status still answers when the exclusion records can't be read: key_layer is null, never 0", async (context) => {
  const { dir } = await answersWorld(context);
  await mkdir(join(dir, "_suppressions"), { recursive: true });
  await writeFile(join(dir, "_suppressions", `${INPUT}.json`), "not json");
  assert.equal((await cli(dir, ["recall", "--key-layer"])).json.error.code, "SUPPRESSIONS_UNREADABLE");
  const status = await cli(dir, ["status"]);
  assert.equal(status.code, 0);
  assert.equal(status.json.data.key_layer, null);
});

test("the weekly line gives the counts, then what each check found, and names no note", () => {
  const counts = { areas: 6, projects: 11, people: 9, rules: 4, memories: 18 };
  const fired = (...names: any[]) => names.map((check) => ({ check }));
  assert.equal(keyLayerLine({ ...counts, checks: [] }), "Key layer: 6 Areas, 11 projects, 9 people, 4 rules, 18 memories.");
  assert.equal(keyLayerLine({ ...counts, checks: fired("project-ended", "project-ended") }), `Key layer: 6 Areas, 11 projects, 9 people, 4 rules, 18 memories; 2 ended projects still in it: say "show my key layer".`);
  assert.equal(
    keyLayerLine({ areas: 1, projects: 1, people: 1, rules: 1, memories: 1, checks: fired("memory-old", "person-quiet", "brief-old", "project-idle", "project-ended") }),
    `Key layer: 1 Area, 1 project, 1 person, 1 rule, 1 memory; 1 ended project still in it, 1 idle project, 1 old summary, 1 person not seen lately, 1 memory to confirm: say "show my key layer".`,
  );
  assert.equal(
    keyLayerLine({ ...counts, checks: ["project-idle", "brief-old", "person-quiet", "memory-old"].flatMap((name) => fired(name, name)) }),
    `Key layer: 6 Areas, 11 projects, 9 people, 4 rules, 18 memories; 2 idle projects, 2 old summaries, 2 people not seen lately, 2 memories to confirm: say "show my key layer".`,
  );
  assert.equal(keyLayerLine(null), "Key layer: couldn't be read.");
});
