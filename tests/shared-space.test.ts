import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { Ajv2020 } from "ajv/dist/2020.js";
import { stringify } from "yaml";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { passageHash } from "../src/lib/selection.ts";
import { sharedSpaceTexts } from "../src/text/shared-space.ts";
import { area, areaRow, meeting, note, project, projectRow, snapshot, world } from "./assistant-world.ts";
import { excludableDecision, SECRET } from "./exclusion-fixture.ts";
import { faults } from "./faults.ts";
import { brain } from "./pull-fixture.ts";
import { bodies, configure, proposalFiles, readText, runWeek, tree, withDatabases } from "./weekly-world.ts";

type Json = Record<string, any>;
type Shared = boolean | undefined;
type Language = "en" | "es";

const ROOT = join(import.meta.dirname, "..");
const NOW = "2026-11-09T08:00:00Z";
const READ = "2026-11-10T07:30:00Z";
const NEXT = "2026-11-17T07:30:00Z";
const WEEK = "2026-W46";
const HEALTH = "area-2m7c4h8n";
const HOME = "area-5k8w3r6t";
const ATLAS = "prj-9x4t1b7e";
const BIRCH = "prj-4d7m2k9x";
const LENA = "per-3h8w2n6c";
const SYNC = "mtg-5t2k9w4h";
const PAGE = "6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f";
const INBOX = "a1000000-0000-4000-8000-00000000000c";
const ATLAS_PATH = `projects/${ATLAS}/project.md`;
const FACT = "C9";
const ACCEPTED = { learned: "2026-10-01", from: "2026-10-01", source: "agent:claude-code/2026-10-01", assessment: "accepted" };
const QUESTION = {
  en: "C9 was ticked: change Atlas's budget from 80,000 to 95,000?",
  es: "C9 está marcado: ¿cambio «budget» de Atlas de 80,000 a 95,000?",
};
const REASONS = [[true, "SPACE_SHARED"], [undefined, "SPACE_SHARING_UNKNOWN"]] as const;

const hash = (text: string) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
const setShared = (root: string, shared: Shared) => configure(root, (config) => { if (shared === undefined) delete config.notion.shared; else config.notion.shared = shared; });
const command = (root: string, args: string[], now = READ) => brain([...args, "--brain", root, "--now", now, "--json"]);

async function given(root: string, value: unknown): Promise<string> {
  const path = join(dirname(root), "input.json");
  await writeFile(path, JSON.stringify(value));
  return path;
}

async function made(context: TestContext, shared: Shared, language: Language = "en"): Promise<string> {
  const root = await world(context, [
    area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }), area(HOME, "Home", { notion: "a0000000-0000-4000-8000-000000000002" }),
    project(ATLAS, "Atlas", HEALTH, { notion: "b0000000-0000-4000-8000-000000000001", facts: { budget: "80,000" }, timeline: [{ field: "budget", value: "80,000", ...ACCEPTED }] }),
    project(BIRCH, "Birch", HEALTH, { notion: "b0000000-0000-4000-8000-000000000002" }),
    note({ id: LENA, type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] }),
    meeting(SYNC, "Atlas sync", "2026-11-05"),
  ]);
  await bodies(root, {});
  await configure(root, (config) => {
    withDatabases(config);
    config.notion.databases.inbox = INBOX;
    config.settings = { ...config.settings, publish: "auto", cleanup: { auto: "off" }, ...(language === "es" ? { language } : {}) };
    if (language === "es") config.notion.language = "es";
  });
  await setShared(root, shared);
  const prose = language === "es" ? { in_short: "Nada nuevo.", highlights: ["- Nada nuevo esta semana."], focus_first: ["- No hay trabajo atrasado, sin movimiento ni bloqueado."] } : undefined;
  const week = await runWeek(root, snapshot({ as_of: NOW, areas: [areaRow(1, HEALTH, "Health"), areaRow(2, HOME, "Home")], projects: [projectRow(1, ATLAS, "Atlas"), projectRow(2, BIRCH, "Birch")] }), NOW, { publish: true, ...(prose === undefined ? {} : { prose: () => prose }) });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  await addItem(root, FACT, { kind: "update_fact", title: "Atlas budget: 80,000 → 95,000", target: ATLAS, field: "budget", after: "95,000", why: "Said in the sync.", source: SYNC, passages: [SYNC] }, ATLAS_PATH);
  const id = week.record!.json.data.id;
  const [item] = (await command(root, ["sync", "render", "--ids", id], NOW)).json.data.items;
  assert.equal((await command(root, ["sync", "record", "--input", await given(root, { records: [{ id, notion: PAGE, synced_at: NOW, published: item.published }] })], NOW)).code, 0);
  return root;
}

const stateOf = async (root: string): Promise<Json> => JSON.parse(await readText(root, "_weekly/state.json"));
const rowOf = async (root: string): Promise<Json> => (await stateOf(root)).weeks[WEEK].row;

async function addItem(root: string, label: string, proposal: Json, target?: string): Promise<void> {
  const created = await command(root, ["proposal", "new", "--input", await given(root, { proposals: [proposal] })], NOW);
  assert.equal(created.code, 0, created.stdout);
  const id = created.json.data.created[0]?.id;
  assert.ok(id, created.stdout);
  const path = (await proposalPath(root, id));
  await writeFile(join(root, path), (await readText(root, path)).replace(/^status: pending$/m, `status: pending\nweekly: ${WEEK}`));
  const state = await stateOf(root);
  state.weeks[WEEK].row[label] = { proposal: id, base: target === undefined ? [] : [{ path: target, hash: hash(await readText(root, target)) }] };
  await writeFile(join(root, "_weekly/state.json"), `${JSON.stringify(state, null, 2)}\n`);
}

async function proposalPath(root: string, id: string): Promise<string> {
  for (const name of await proposalFiles(root)) if ((await readText(root, `_proposals/${name}`)).includes(`id: ${id}\n`)) return `_proposals/${name}`;
  throw new Error(`no proposal ${id}`);
}
const factProposal = async (root: string): Promise<Json> => parseFrontmatter(await readText(root, await proposalPath(root, (await rowOf(root))[FACT].proposal))).attributes as Json;
const atlas = async (root: string): Promise<Json> => parseFrontmatter(await readText(root, ATLAS_PATH)).attributes as Json;
const budget = async (root: string) => (await atlas(root)).facts.budget;
const timesSet = async (root: string) => (await atlas(root)).timeline.filter((entry: Json) => entry.value === "95,000").length;

interface Read { attended?: boolean; ticked?: readonly string[]; notes?: Record<string, string>; now?: string; json?: boolean }
async function ticks(root: string, { attended = false, ticked = [FACT], notes = {}, now = READ }: Read = {}) {
  const items = Object.keys(await rowOf(root)).map((label) => ({ label, ticked: ticked.includes(label), note: notes[label] ?? "" }));
  const run = await command(root, ["cleanup", "ticks", "--input", await given(root, { week: WEEK, page: PAGE, read_at: READ, items }), ...(attended ? ["--attended"] : [])], now);
  assert.equal(run.code, 0, run.stdout);
  const results = Object.fromEntries(run.json.data.results.map((entry: Json) => [entry.label, entry])) as Record<string, Json>;
  return { data: run.json.data as Json, results, fact: results[FACT]! };
}
const answer = async (root: string, action: "approve" | "reject") => {
  const run = await command(root, ["apply", "--input", await given(root, { decisions: [{ proposal: (await rowOf(root))[FACT].proposal, action, decided_at: READ, decided_by: "chat" }] })]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data.decisions[0].result as string;
};
const rowStatus = async (root: string) => {
  const items = Object.keys(await rowOf(root)).map((label) => ({ label, ticked: label === FACT, note: "" }));
  const run = await command(root, ["sync", "render", "--ids", (await stateOf(root)).weeks[WEEK].report, "--row-state", await given(root, { page: PAGE, items })]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data.items[0]?.properties["Brain Status"]?.value ?? "as you left it";
};

for (const attended of [false, true]) {
  test(`only you edit the space: a ticked fact is applied by ${attended ? "an attended" : "a scheduled"} run, as before 0.24.0`, async (context) => {
    const root = await made(context, false);
    const { data, fact, results } = await ticks(root, { attended });
    assert.deepEqual(fact, { label: FACT, proposal: fact.proposal, result: "applied" });
    assert.equal(results.C1!.result, "declined");
    assert.equal(data.done, true);
    assert.deepEqual([await budget(root), await timesSet(root)], ["95,000", 1]);
    assert.equal((await factProposal(root)).decision.decided_by, "tick");
    assert.equal(await rowStatus(root), "Done");
  });

  for (const [shared, reason] of REASONS) {
    test(`${shared === true ? "a shared space" : "a space nobody said is yours alone"}: ${attended ? "an attended run asks about" : "a scheduled run leaves"} a ticked fact and applies every other tick`, async (context) => {
      const root = await made(context, shared);
      const before = await readText(root, ATLAS_PATH);
      const { data, fact, results } = await ticks(root, { attended, ticked: [FACT, "C1"] });
      assert.deepEqual(fact, { label: FACT, proposal: fact.proposal, result: attended ? "ask" : "waiting", reason, ...(attended ? { question: QUESTION.en } : {}) });
      assert.equal(results.C1!.result, "applied");
      assert.equal(data.done, false);
      assert.equal(await readText(root, ATLAS_PATH), before);
      const kept = await factProposal(root);
      assert.deepEqual([kept.status, kept.decision], ["pending", undefined]);
      assert.equal(await rowStatus(root), "as you left it");
    });
  }
}

test("while a fact waits, an unticked item stays open; an unticked fact is no reason to wait", async (context) => {
  const root = await made(context, true);
  const first = await ticks(root);
  assert.equal(first.results.C1!.result, "open");
  const again = await ticks(root, { now: NEXT });
  assert.deepEqual([again.fact.result, again.results.C1!.result, (await factProposal(root)).status], ["waiting", "open", "pending"], "never dropped by a later run");
  const unticked = await ticks(root, { ticked: [], now: NEXT });
  assert.deepEqual([unticked.fact.result, unticked.results.C1!.result, unticked.data.done], ["declined", "declined", true]);
  assert.equal(await budget(root), "80,000");
});

const OTHER_KINDS: ReadonlyArray<readonly [string, Json, string?]> = [
  ["C2", { kind: "set_field", title: "Move Birch to Home", target: BIRCH, field: "area", after: HOME, why: "Synthetic.", source: SYNC, passages: [SYNC] }, `projects/${BIRCH}/project.md`],
  ["C3", { kind: "add_to_note", title: "Add to Lena Hart", target: LENA, content: "Prefers short meetings.", why: "Synthetic.", source: SYNC, passages: [SYNC] }],
  ["A8", { kind: "notion_change", title: "Set Birch Done", database: "projects", target: BIRCH, page: "b0000000-0000-4000-8000-000000000002", page_title: "Birch", property: "status", value_before: "Active", value_after: "Done", why: "Synthetic.", source: SYNC }],
  ["A9", { kind: "new_task", title: "Next step for Atlas", task_title: "Draft the outline", target: ATLAS, why: "Synthetic.", source: SYNC }],
];
test("every other kind of ticked item gives the same results and files whatever the answer about the space", async (context) => {
  const outcomes: unknown[] = [];
  for (const shared of [false, true, undefined]) {
    const root = await made(context, shared);
    for (const [label, proposal, target] of OTHER_KINDS) await addItem(root, label, proposal, target);
    const { results, data } = await ticks(root, { ticked: ["C1", ...OTHER_KINDS.map(([label]) => label)] });
    const kinds = Object.fromEntries(Object.values(results).map((entry) => [entry.label, [entry.result, entry.reason]]));
    for (const label of ["C1", ...OTHER_KINDS.map(([each]) => each)]) assert.deepEqual(kinds[label], ["applied", undefined], label);
    assert.deepEqual(kinds[FACT], ["declined", undefined]);
    outcomes.push([kinds, data.done, data.notion_writes.length, await readText(root, `projects/${BIRCH}/project.md`), await readText(root, `knowledge/people/${LENA}.md`), await readText(root, ATLAS_PATH)]);
  }
  assert.deepEqual(outcomes[1], outcomes[0]);
  assert.deepEqual(outcomes[2], outcomes[0]);
});

test("asked and confirmed: applied once as your decision, the row turns Done, and no later run applies it again", async (context) => {
  const root = await made(context, true);
  await ticks(root);
  assert.equal((await ticks(root, { attended: true })).fact.question, QUESTION.en);
  assert.equal(await answer(root, "approve"), "applied");
  assert.equal((await factProposal(root)).decision.decided_by, "chat");
  const last = await ticks(root, { attended: true });
  assert.deepEqual([last.fact.result, last.results.C1!.result, last.data.done], ["already", "declined", true]);
  assert.equal(await rowStatus(root), "Done");
  await setShared(root, false);
  assert.equal((await ticks(root, { now: NEXT })).fact.result, "already");
  assert.deepEqual([await budget(root), await timesSet(root)], ["95,000", 1]);
});

test("asked and refused: the fact stays, and it is never asked or applied again, whatever the setting becomes", async (context) => {
  const root = await made(context, true);
  await ticks(root, { attended: true });
  assert.equal(await answer(root, "reject"), "closed");
  for (const shared of [true, undefined, false]) {
    await setShared(root, shared);
    for (const attended of [false, true]) assert.equal((await ticks(root, { attended, now: NEXT })).fact.result, "already", `${String(shared)} ${attended}`);
  }
  assert.deepEqual([await budget(root), await timesSet(root)], ["80,000", 0]);
});

test("never answered, then no: the answer is stored once and the tick is applied as any tick", async (context) => {
  const root = await made(context, undefined);
  assert.equal((await ticks(root, { attended: true })).fact.reason, "SPACE_SHARING_UNKNOWN");
  assert.equal((await command(root, ["config", "set", "notion.shared", "false"])).code, 0);
  const { fact, data } = await ticks(root, { attended: true });
  assert.deepEqual([fact.result, data.done, (await factProposal(root)).decision.decided_by, await timesSet(root)], ["applied", true, "tick", 1]);
});

test("the setting at the read decides: shared since the tick holds it, no longer shared applies it", async (context) => {
  const closed = await made(context, false);
  await setShared(closed, true);
  assert.equal((await ticks(closed)).fact.result, "waiting");
  assert.equal(await budget(closed), "80,000");
  await setShared(closed, false);
  assert.equal((await ticks(closed, { now: NEXT })).fact.result, "applied");
  assert.equal(await timesSet(closed), 1);
});

test("only a plain false lets a tick through: any other value in the file holds the fact", async (context) => {
  const root = await made(context, false);
  for (const value of ["false", 0, null, ""]) {
    await configure(root, (config) => { config.notion.shared = value; });
    const run = await command(root, ["cleanup", "ticks", "--input", await given(root, { week: WEEK, page: PAGE, read_at: READ, items: [{ label: FACT, ticked: true, note: "" }] })]);
    if (run.code === 0) assert.equal(run.json.data.results[0].result, "waiting", JSON.stringify(value));
    assert.equal(await budget(root), "80,000", JSON.stringify(value));
  }
});

test("the row edited after the tick: a note is asked as a note, a tick taken back changes nothing", async (context) => {
  const root = await made(context, true);
  assert.equal((await ticks(root)).fact.result, "waiting");
  const noted = await ticks(root, { attended: true, notes: { [FACT]: "make it 97,000" } });
  assert.deepEqual(noted.fact, { label: FACT, proposal: noted.fact.proposal, result: "ask", note: "make it 97,000" });
  const back = await ticks(root, { attended: true, ticked: ["C1"] });
  assert.deepEqual([back.fact.result, back.data.done, await budget(root)], ["declined", true, "80,000"]);
});

for (const [shared] of [[true], [undefined], [false]] as const) {
  test(`a stale ticked fact is closed and never asked (shared: ${String(shared)})`, async (context) => {
    const root = await made(context, shared);
    await writeFile(join(root, ATLAS_PATH), (await readText(root, ATLAS_PATH)).replace("summary: Synthetic.", "summary: Synthetic, edited."));
    const { fact } = await ticks(root, { attended: true });
    assert.deepEqual([fact.result, fact.reason, fact.question], ["stale", "STALE_PROPOSAL", undefined]);
    const closed = await factProposal(root);
    assert.deepEqual([closed.status, closed.closed_reason, await budget(root)], ["closed", "stale", "80,000"]);
  });
}

test("a ticked fact that rests on content you excluded is closed as before, and its value is never put in a question", async (context) => {
  const results: unknown[] = [];
  for (const shared of [false, true]) {
    const root = await made(context, shared);
    await mkdir(join(root, "sources/notion"), { recursive: true });
    const { exclude } = await excludableDecision(root, SYNC, ATLAS);
    const path = await proposalPath(root, (await rowOf(root))[FACT].proposal);
    const { attributes, body } = parseFrontmatter(await readText(root, path));
    await writeFile(join(root, path), `---\n${stringify({ ...attributes, passages: [`src-ex1a3b4c#¶2:${passageHash(SECRET)}`] })}---\n${body}`);
    await exclude();
    const { fact } = await ticks(root, { attended: true });
    results.push([fact.result, fact.reason]);
    assert.equal(fact.question, undefined);
    assert.equal(await budget(root), "80,000");
  }
  assert.deepEqual(results, [["stale", "SOURCE_EXCLUDED"], ["stale", "SOURCE_EXCLUDED"]]);
});

test("with exclusion records that can't be read, a ticked fact is applied in no space", async (context) => {
  for (const shared of [false, true]) {
    const root = await made(context, shared);
    await mkdir(join(root, "_suppressions"), { recursive: true });
    await writeFile(join(root, "_suppressions/broken.json"), "{");
    const items = [{ label: FACT, ticked: true, note: "" }];
    const run = await command(root, ["cleanup", "ticks", "--input", await given(root, { week: WEEK, page: PAGE, read_at: READ, items })]);
    assert.notEqual(run.json.data?.results[0].result, "applied");
    assert.equal(await budget(root), "80,000");
  }
});

for (const file of ["_proposals/", ATLAS_PATH, "log/2026-11.md"]) {
  test(`a run stopped while it writes ${file} leaves the tick whole, and the next run applies it once`, async (context) => {
    const root = await made(context, false);
    const before = await tree(root);
    let failed = false;
    const fault = faults(context, (_call, path) => {
      if (failed || !path.includes(`/${file}`)) return undefined;
      failed = true;
      return new Error("no more room");
    });
    const items = [{ label: FACT, ticked: true, note: "" }, { label: "C1", ticked: false, note: "" }];
    const stopped = await command(root, ["cleanup", "ticks", "--input", await given(root, { week: WEEK, page: PAGE, read_at: READ, items })]);
    fault.stop();
    assert.ok(failed && stopped.code !== 0, stopped.stdout);
    assert.deepEqual(await tree(root), before);
    assert.equal((await ticks(root)).fact.result, "applied");
    assert.equal((await ticks(root, { now: NEXT })).fact.result, "already");
    assert.deepEqual([await budget(root), await timesSet(root)], ["95,000", 1]);
  });
}

test("a session that ends after an answer: the next scheduled run doesn't repeat a yes, and still holds what wasn't answered", async (context) => {
  const confirmed = await made(context, true);
  await ticks(confirmed, { attended: true });
  await answer(confirmed, "approve");
  assert.equal((await ticks(confirmed, { now: NEXT })).fact.result, "already");
  assert.equal(await timesSet(confirmed), 1);
  const half = await made(context, undefined);
  await ticks(half, { attended: true });
  assert.equal((await command(half, ["config", "set", "notion.shared", "true"])).code, 0);
  assert.deepEqual([(await ticks(half, { now: NEXT })).fact.reason, await budget(half)], ["SPACE_SHARED", "80,000"]);
});

for (const [written, read] of [["es", "en"], ["en", "es"]] as const) {
  test(`a row written in ${written} and read in ${read}: the fact waits, and the question is in ${read}`, async (context) => {
    const root = await made(context, true, written);
    await configure(root, (config) => { config.settings.language = read; });
    assert.equal((await ticks(root)).fact.result, "waiting");
    assert.equal((await ticks(root, { attended: true })).fact.question, QUESTION[read]);
    await setShared(root, false);
    assert.equal((await ticks(root, { now: NEXT })).fact.result, "applied");
  });
}

test("what a person reads ends with one line for all the facts that wait, in both languages, and an English brain that isn't shared reads what it read before", async (context) => {
  const lines = {
    en: {
      shared: "C9: waiting for your session. Other people can edit your Notion space, so a tick alone doesn't change a fact.",
      unknown: "C9: waiting for your session. You haven't said whether anyone else can edit your Notion space.",
      ask: "Can anyone else edit your Notion space?",
    },
    es: {
      shared: "C9: te espera en la sesión. Otras personas pueden editar tu espacio de Notion, así que una marca sola no cambia un dato.",
      unknown: "C9: te espera en la sesión. Aún no has dicho si alguien más puede editar tu espacio de Notion.",
      ask: "¿Alguien más puede editar tu espacio de Notion?",
    },
  };
  const shown = async (root: string, attended: boolean) => (await brain(["cleanup", "ticks", "--input", await given(root, { week: WEEK, page: PAGE, read_at: READ, items: [{ label: FACT, ticked: true, note: "" }] }), ...(attended ? ["--attended"] : []), "--brain", root, "--now", READ])).stdout;
  for (const language of ["en", "es"] as const) {
    const say = lines[language];
    const root = await made(context, true, language);
    assert.equal(await shown(root, false), `C9 waiting (SPACE_SHARED)\n${say.shared}\n`);
    assert.equal(await shown(root, true), `C9 ask (SPACE_SHARED)\n${QUESTION[language]}\n`);
    await setShared(root, undefined);
    assert.equal(await shown(root, false), `C9 waiting (SPACE_SHARING_UNKNOWN)\n${say.unknown}\n`);
    assert.equal(await shown(root, true), `C9 ask (SPACE_SHARING_UNKNOWN)\n${say.ask}\n`);
    await setShared(root, false);
    if (language === "en") assert.equal(await shown(root, false), "C9 applied\n");
  }
});

test("a fact with no value yet, and one with two disputed values, are asked with what the brain holds", () => {
  const { en, es } = sharedSpaceTexts.all;
  assert.equal(en.set("C2", "Atlas", "launch date", "15 Feb"), "C2 was ticked: set Atlas's launch date to 15 Feb?");
  assert.equal(es.set("C2", "Atlas", "launch date", "15 Feb"), "C2 está marcado: ¿pongo 15 Feb en «launch date» de Atlas?");
  assert.equal(en.change("C2", "Atlas", "budget", "80,000 or 85,000", "95,000"), "C2 was ticked: change Atlas's budget from 80,000 or 85,000 to 95,000?");
});

test("notion.shared takes true or false only, can change while the space is connected, and is written by no command on its own", async (context) => {
  const root = await made(context, undefined);
  const read = async () => (JSON.parse(await readFile(join(root, "brain.json"), "utf8")) as Json).notion;
  for (const value of ['"no"', "null", "0"]) assert.equal((await command(root, ["config", "set", "notion.shared", value])).json.error.code, "INPUT_INVALID", value);
  for (const value of [true, false, true]) {
    assert.equal((await command(root, ["config", "set", "notion.shared", String(value)])).code, 0);
    assert.equal((await read()).shared, value);
  }
  assert.equal((await command(root, ["config", "unset", "notion.shared"])).code, 0);
  assert.equal("shared" in (await read()), false);
});

test("going back before 0.24.0: the commands of skills-delivery.md §8.1 leave a brain.json that 0.23.0's schema accepts", async (context) => {
  const root = await made(context, true);
  const config = async () => JSON.parse(await readFile(join(root, "brain.json"), "utf8"));
  const valid = new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(await readFile(join(ROOT, "tests/fixtures/brain-0.23.0.schema.json"), "utf8")));
  assert.equal(valid(await config()), false);
  const step = (await readFile(join(ROOT, "spec/skills-delivery.md"), "utf8")).split("\n").find((line) => line.startsWith("1. **Going back before 0.24.0:**"))!;
  const commands = [...step.matchAll(/`brain (config unset [a-z.]+)`/g)].map(([, found]) => found!);
  assert.ok(commands.includes("config unset notion.shared"), step);
  for (const each of commands) assert.equal((await command(root, each.split(" "))).code, 0, each);
  assert.ok(valid(await config()), JSON.stringify(valid.errors));
});

test("no skill or guide says a catch-up applies the ticks without naming the changed fact that waits (0181 §5)", async () => {
  const files = ["brain-howto/SKILL.md", "brain-weekly-review/SKILL.md", ...["guide.md", "everyday-guide.md", "es/guide.md", "es/everyday-guide.md"].map((name) => `brain-howto/references/${name}`)];
  const APPLIES = /catch-up[^.]{0,60} applies (?:it|them|the ticks|what you ticked)|[Pp]onte al día[^.]{0,40} (?:l[oa]s? )?aplica\b/;
  let found = 0;
  for (const file of files) {
    const text = (await readFile(new URL(`../brain/${file}`, import.meta.url), "utf8")).replace(/^---\n[\s\S]*?\n---\n/, "");
    for (const line of text.split("\n").filter((each) => APPLIES.test(each))) {
      found += 1;
      assert.match(line, /changed fact|ticked fact|dato/, `${file}: ${line.slice(0, 160)}`);
    }
  }
  assert.ok(found >= 11, String(found));
});
