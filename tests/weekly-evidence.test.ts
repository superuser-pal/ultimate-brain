import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import type { ReadNote } from "../src/lib/query.ts";
import { BODY_CHARS, CHECK_CHARS, handOver, REPLY_CHARS, type HandedOver } from "../src/lib/weekly-evidence.ts";
import { weeklyTexts } from "../src/text/weekly.ts";
import { area, areaRow, meeting, note, project, projectRow, snapshot, world } from "./assistant-world.ts";
import { bodies, configure, decide, evidence, handedOver, plan, readText, runWeek, select, weeklyLines, withDatabases } from "./weekly-world.ts";

const NOW = "2026-11-09T08:00:00Z";
const HEALTH = "area-2m7c4h8n";
const LENA = "per-3h8w2n6c";
const SYNC = "mtg-8c4n2p7w";
const KICKOFF = "mtg-5t2k9w4h";
const CHECK = `overtaken:${LENA}`;
const SAID = "Lena Hart now leads design for Harbor.";

async function lena(context: TestContext, said = SAID): Promise<string> {
  const root = await world(context, [
    area(HEALTH, "Health"),
    note({ id: LENA, type: "person", title: "Lena Hart", updated: "2026-09-01", facts: { role: "Designer" } }),
    meeting(SYNC, "Harbor sync", "2026-11-05"), meeting(KICKOFF, "Harbor kickoff", "2026-11-03"),
  ]);
  await bodies(root, { [`knowledge/meetings/${SYNC}.md`]: said, [`knowledge/meetings/${KICKOFF}.md`]: "Lena Hart presented the mockups." });
  return root;
}
const ANSWERS = { [SYNC]: "Lena leads design now, not a designer", [KICKOFF]: "nothing new" };
const judged = (planned: any, quotes: unknown, answers: unknown = { [CHECK]: ANSWERS }) => ({ input_hash: planned.input_hash, judged: { clusters: [CHECK], quotes, answers, findings: [], corrections: [] } });

const ids = (notes: any[]) => notes.map(({ id }) => id);

test("one call gives the rules, then a check with its target before every note it rests on, and keeps ids only (CC-716)", async (context) => {
  const root = await lena(context);
  const { summary } = await plan(root, snapshot({ as_of: NOW }), NOW);
  const { data } = (await evidence(root)).json;
  assert.deepEqual(data.checks.map((check: any) => [check.check, ids(check.notes), ids(check.evidence), check.older]), [[CHECK, [LENA], [SYNC, KICKOFF], []]]);
  assert.deepEqual(Object.keys(data), ["rules", "checks", "left"]);
  assert.ok(data.rules.some((rule: string) => /lasting rule, a commitment or a constraint/.test(rule)));
  assert.ok(Object.keys(data.checks[0]).indexOf("notes") < Object.keys(data.checks[0]).indexOf("evidence"));
  assert.equal(data.checks[0].evidence[0].body, SAID);
  assert.deepEqual([data.checks[0].notes[0].facts, data.left], [{ role: "Designer" }, 0]);
  const kept = await readFile(summary.file.replace(".plan.", ".evidence."), "utf8");
  assert.deepEqual(JSON.parse(kept), { input_hash: summary.input_hash, notes: [LENA, SYNC, KICKOFF], checks: [CHECK] });
  assert.deepEqual((await evidence(root)).json.data, { checks: [], left: 0 }, "given once");
});

test("select refuses a judgment whose evidence wasn't handed over, or with no true quote from it, and repeats no text (CC-716)", async (context) => {
  const root = await lena(context);
  const planned = (await plan(root, snapshot({ as_of: NOW }), NOW)).json.data;
  const refusal = async (quotes: unknown) => {
    const run = await select(root, judged(planned, quotes), NOW);
    assert.equal(run.json.error?.code, "INPUT_INVALID", run.stdout);
    assert.ok(!run.stdout.includes("leads design"), run.stdout);
    return run.json.error.message as string;
  };
  assert.match(await refusal({ [CHECK]: { note: SYNC, quote: SAID } }), /judged without its evidence: run brain weekly evidence/);
  await handedOver(root, planned.clusters);
  assert.match(await refusal({}), /is missing: give the words of one of its evidence notes/);
  assert.match(await refusal({ [CHECK]: { note: SYNC, quote: "Lena Hart left the studio in June." } }), /word for word/);
  assert.match(await refusal({ [CHECK]: { note: KICKOFF, quote: "now leads design for" } }), /isn't in mtg-5t2k9w4h/, "the words are another note's");
  assert.match(await refusal({ [CHECK]: { note: LENA, quote: "Lena Hart, a designer" } }), /none of the notes this check rests on/, "the target is no evidence");
  assert.match(await refusal({ [CHECK]: { note: SYNC, quote: "Lena" } }), /under 12 characters/);
  const held = await select(root, judged(planned, { [CHECK]: { note: SYNC, quote: "now leads  design for harbor" } }), NOW);
  assert.equal(held.code, 0, held.stdout);
  await plan(root, snapshot({ as_of: NOW }), NOW);
  assert.match(await refusal({ [CHECK]: { note: SYNC, quote: SAID } }), /judged without its evidence/, "a new plan starts again");
});

test("a note excluded from the brain is never given, quoted or named by its title (CC-716)", async (context) => {
  const root = await lena(context);
  const planned = (await plan(root, snapshot({ as_of: NOW }), NOW)).json.data;
  const input = "a1b2c3d4-0000-4000-8000-000000000001";
  const path = join(root, `knowledge/meetings/${SYNC}.md`);
  const extract = "src-ex1a3b4c";
  await mkdir(join(root, "_suppressions"), { recursive: true });
  await mkdir(join(root, "sources/notion"), { recursive: true });
  await writeFile(join(root, "sources/notion/2026-11-05-extract.md"), `---\nid: ${extract}\ntype: source\ntitle: Extract\nsource_key: "notion:${input}"\nkind: minutes\nextract: true\nextract_of: ${input}\nextract_version: 1\ntranscript_hash: ${"a".repeat(64)}\npassages: []\ncreated: 2026-11-05\nupdated: 2026-11-05\n---\n`);
  await writeFile(join(root, "_suppressions", `${input}.json`), JSON.stringify({ input, records: [{ version: 2, passages: [{ extract_of: input, transcript_hash: "a".repeat(64), n: 1 }], full_copies: [], status: "active" }] }));
  await writeFile(path, (await readFile(path, "utf8")).replace(/^sources: .*\n(?:  ?- .*\n)*/m, "").replace("type: meeting\n", `type: meeting\nsources: [${extract}]\n`));
  const read = await evidence(root);
  assert.deepEqual(read.json.data.checks[0].evidence.find((one: any) => one.id === SYNC), { id: SYNC, withheld: true });
  assert.ok(!read.stdout.includes("leads design") && !read.stdout.includes("Harbor sync"), read.stdout);
  const refused = await select(root, judged(planned, { [CHECK]: { note: SYNC, quote: SAID } }, { [CHECK]: { [KICKOFF]: "nothing new" } }), NOW);
  assert.ok(!refused.stdout.includes("is missing for"), "a withheld note needs no answer");
  assert.match(refused.json.error.message, new RegExp(`${SYNC} is none of the notes this check rests on: ${KICKOFF}`));
  assert.ok(!refused.stdout.includes("leads design"));
});

const readable = (sizes: Record<string, number>) => (id: string): ReadNote => ({
  id, status: "ok", type: "meeting", title: id, path: `${id}.md`, lifecycle: null, assessment: null, date: "2026-11-05", restricted: false, frontmatter: {}, body: "x".repeat(sizes[id] ?? 10),
}) as unknown as ReadNote;
const made = (clusters: unknown[], max_judged = 30) => ({ input_hash: `sha256:${"1".repeat(64)}`, window: { from: "2026-11-02T08:00:00Z" }, corrections: [], clusters, budget: { minutes: 10, max_judged } }) as any;
const none = { input_hash: "", notes: [], checks: [] };
const cluster = (key: string, evidence: Array<{ id: string; date: string; lines?: unknown[] }>) => ({ key, signal: "overtaken", notes: [{ id: key }], evidence });

test("a wide check is bounded: every note of the week is given, older ones fill up to the bound, and the rest are named (CC-716)", () => {
  const week = Array.from({ length: 6 }, (_, n) => ({ id: `new${n}`, date: "2026-11-05" }));
  const before = Array.from({ length: 6 }, (_, n) => ({ id: `old${n}`, date: "2026-10-01" }));
  const sizes = Object.fromEntries([...week, ...before].map(({ id }) => [id, 3_500]));
  const { reply } = handOver(made([cluster("wide", [...week, ...before])]), none, readable(sizes));
  assert.deepEqual([ids(reply.checks[0]!.evidence), reply.checks[0]!.older], [week.map(({ id }) => id), before.map(({ id }) => id)], "the week alone is over the bound, and is all given");
  const quiet = handOver(made([cluster("quiet", before)]), none, readable(sizes)).reply;
  assert.deepEqual([ids(quiet.checks[0]!.evidence), quiet.checks[0]!.older], [["old0", "old1", "old2", "old3"], ["old4", "old5"]]);
  assert.ok(4 * 3_500 <= CHECK_CHARS);
});

test("a long note is cut and says so, with the lines that name the target (CC-716)", () => {
  const lines = [{ line: 90, text: "Lena leads" }];
  const { reply } = handOver(made([cluster("one", [{ id: "long", date: "2026-11-05", lines }])]), none, readable({ long: BODY_CHARS + 700 }));
  const long = reply.checks[0]!.evidence[0]!;
  assert.deepEqual([long.body!.length, long.cut, long.lines], [BODY_CHARS, 700, lines]);
});

test("no reply is over what a scheduled run can see: the checks come in parts, a note shared by two only once (CC-716)", () => {
  const shared = Array.from({ length: 5 }, (_, n) => ({ id: `s${n}`, date: "2026-11-05" }));
  const clusters = Array.from({ length: 6 }, (_, k) => cluster(`c${k}`, [...shared, ...Array.from({ length: 3 }, (_, n) => ({ id: `n${k}${n}`, date: "2026-11-05" }))]));
  const planned = made(clusters, 5);
  const read = readable(Object.fromEntries(clusters.flatMap((one) => one.evidence.map(({ id }) => [id, 3_000]))));
  let before: HandedOver = none;
  const given: string[] = [];
  const checks: string[] = [];
  let left = 1;
  while (left > 0) {
    const { reply, after } = handOver(planned, before, read);
    assert.ok(JSON.stringify(reply).length <= REPLY_CHARS + 500, String(JSON.stringify(reply).length));
    assert.equal(reply.rules !== undefined, given.length === 0, "the rules come once, first");
    for (const check of reply.checks) assert.equal(check.evidence.length, 8, "a check that fits a reply is never split");
    given.push(...ids(reply.checks.flatMap((check) => [...check.notes, ...check.evidence]).filter((one) => !one.given)));
    checks.push(...reply.checks.map((check) => check.check));
    before = after;
    left = reply.left;
  }
  assert.deepEqual(checks, ["c0", "c1", "c2", "c3", "c4"], "up to the run's limit");
  assert.equal(new Set(given).size, given.length);
});

test("a note shared by two checks is named again under the second, after that check's own target (CC-716)", () => {
  const shared = { id: "s0", date: "2026-11-05" };
  const { reply } = handOver(made([cluster("c0", [shared]), cluster("c1", [shared])]), none, readable({}));
  assert.deepEqual(reply.checks[1]!.notes.map((one) => [one.id, one.given]), [["c1", undefined]]);
  assert.deepEqual(reply.checks[1]!.evidence, [{ id: "s0", title: "s0", given: true }]);
});

test("a check too long for one reply goes on in the next, and counts as handed over only at its end (CC-716)", () => {
  const week = Array.from({ length: 10 }, (_, n) => ({ id: `w${n}`, date: "2026-11-05" }));
  const planned = made([cluster("wide", week), cluster("next", [])]);
  const read = readable(Object.fromEntries(week.map(({ id }) => [id, 3_900])));
  const first = handOver(planned, none, read);
  const given = first.reply.checks[0]!.evidence.length;
  assert.ok(given > 1 && JSON.stringify(first.reply).length <= REPLY_CHARS + 100);
  assert.deepEqual([first.reply.checks.length, first.reply.checks[0]!.more, first.reply.left, first.after.checks], [1, 10 - given, 2, []]);
  const second = handOver(planned, first.after, read);
  assert.deepEqual(ids(second.reply.checks[0]!.evidence), week.slice(given).map(({ id }) => id));
  assert.deepEqual([second.reply.checks.map((one) => one.check), second.reply.left, second.after.checks, second.after.partial], [["wide", "next"], 0, ["wide", "next"], undefined]);
});

test("select wants one answer for each evidence note a check was given, and names the notes that lack one (CC-716)", async (context) => {
  const root = await lena(context);
  const planned = (await plan(root, snapshot({ as_of: NOW }), NOW)).json.data;
  await handedOver(root, planned.clusters);
  const quotes = { [CHECK]: { note: SYNC, quote: SAID } };
  const refusal = async (answers: unknown) => (await select(root, judged(planned, quotes, answers), NOW)).json.error?.message as string;
  assert.match(await refusal({}), new RegExp(`is missing for ${SYNC}, ${KICKOFF}: say in a few words what each note says that the target doesn't`));
  const one = await refusal({ [CHECK]: { [SYNC]: ANSWERS[SYNC] } });
  assert.ok(one.includes(`is missing for ${KICKOFF}:`) && !one.includes("leads design"), one);
  assert.match(await refusal({ [CHECK]: { ...ANSWERS, [LENA]: "the target" } }), new RegExp(`${LENA} is none of the check's evidence notes`));
  assert.match(await refusal({ [CHECK]: { ...ANSWERS, [KICKOFF]: " " } }), /answers/);
  assert.equal(await refusal({ [CHECK]: ANSWERS }), undefined);
});

test("the closing line and the report count the row's own lines, in a rerun week too, while the week's limits keep counting (CC-716)", async (context) => {
  const ids = ["prj-9x4t1b7e", "prj-2c6v8m3q"];
  const titles = ["Pinecrest signage", "Orchard fence"];
  const root = await world(context, [area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }), ...ids.map((id, n) => project(id, titles[n]!, HEALTH, { notion: `b0000000-0000-4000-8000-00000000000${n + 1}` }))]);
  await configure(root, withDatabases);
  const rows = (now: string) => snapshot({ as_of: now, projects: ids.map((id, n) => projectRow(n + 1, id, titles[n]!)), areas: [areaRow(1, HEALTH, "Health")] });
  const first = await runWeek(root, rows(NOW), NOW);
  assert.equal(first.record!.json.data.closing, "Weekly review 2026-W46: 2 actions to tick");
  assert.equal((await decide(root, first.proposals[0]!, "reject", "2026-11-10T09:00:00Z")).code, 0);
  const later = "2026-11-11T08:00:00Z";
  await mkdir(join(root, "knowledge/meetings"), { recursive: true });
  await writeFile(join(root, "knowledge/meetings/mtg-8c4n2p7w.md"), "---\nid: mtg-8c4n2p7w\ntype: meeting\ntitle: Harbor sync\nlifecycle: reviewed\ndate: 2026-11-10\ncreated: 2026-11-10\nupdated: 2026-11-10\n---\n\nNew this week.\n");
  const again = await runWeek(root, rows(later), later);
  assert.equal(again.record!.code, 0, again.record!.stdout);
  const report = await readText(root, again.record!.json.data.path);
  const lines = (report.match(/^- \[ \] A\d+ /gm) ?? []).length;
  assert.equal(lines, 1, report);
  assert.equal(again.record!.json.data.closing, "Weekly review 2026-W46: 1 action to tick");
  assert.match(report, /counts: \{ ?actions: 1,|counts:\n  actions: 1\n/);
  assert.match((await weeklyLines(root)).at(-1)!, / actions=1 doubtful=0 cleaned=0 /);
  assert.equal(JSON.parse(await readText(root, "_weekly/state.json")).weeks["2026-W46"].counts.actions, 2, "the week's limit still counts the declined one");
});

test("the closing line in both languages, parts at 0 left out (CC-716)", () => {
  const { en, es } = weeklyTexts.all;
  const all = { actions: 3, doubtful: 4, cleaned: 2, waiting: 3 };
  assert.equal(en.closing("2026-W46", all), "Weekly review 2026-W46: 3 actions and 4 clean-up items to tick, 2 cleaned, 3 decisions waiting in the session");
  assert.equal(es.closing("2026-W46", all), "Revisión semanal 2026-W46: 3 acciones y 4 elementos de limpieza por marcar, 2 elementos limpiados, 3 decisiones esperan en la sesión");
  const one = { actions: 0, doubtful: 1, cleaned: 0, waiting: 1 };
  assert.deepEqual([en.closing("2026-W46", one), es.closing("2026-W46", one)], ["Weekly review 2026-W46: 1 clean-up item to tick, 1 decision waiting in the session", "Revisión semanal 2026-W46: 1 elemento de limpieza por marcar, 1 decisión espera en la sesión"]);
  const nothing = { actions: 0, doubtful: 0, cleaned: 0, waiting: 0 };
  assert.deepEqual([en.closing("2026-W46", nothing), es.closing("2026-W46", nothing)], ["Weekly review 2026-W46: nothing to tick", "Revisión semanal 2026-W46: nada por marcar"]);
});
