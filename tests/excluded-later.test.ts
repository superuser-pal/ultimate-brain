import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { openBrain } from "../src/lib/brain.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { passageHash } from "../src/lib/selection.ts";
import { showTheChange } from "../src/lib/sync.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { snapshot } from "./assistant-world.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { brain, fixtureCopy } from "./helpers.ts";
import { ask, turnSwitch } from "./mcp-world.ts";
import { configure, runWeek } from "./weekly-world.ts";

const NOW = "2026-12-10T09:00:00Z";
const PROJECT = "prj-9x4t1b7e";
const PROJECT_FILE = "projects/acme-website/project.md";
const KICKOFF = "mtg-5r2k8v3a";
const SYNC = "mtg-8c4n2p7w";
const EXCLUDED = "src-ex1a3b4c";
const HIDDEN = /95[ ,.]?000|Launch extract v1/i;
const withoutFileNames = (text: string) => text.replace(/_proposals\/[a-z0-9-]+\.md/g, "");
const GONE = "a value you excluded";
const CITE = `project ${PROJECT}, title withheld: awaiting cleanup`;

function saveInGit(dir: string): void {
  for (const args of [["init", "-q", "-b", "main"], ["config", "user.name", "Test Owner"], ["config", "user.email", "owner@example.com"], ["config", "commit.gpgsign", "false"], ["add", "-A"], ["commit", "-qm", "the brain"]]) execFileSync("git", args, { cwd: dir, stdio: "ignore" });
}

type Held = { value: string; source: string; assessment: "accepted" | "contested" };
const FIRST: Held = { value: "12800 EUR", source: KICKOFF, assessment: "contested" };
const SECRET: Held = { value: "95000 EUR", source: EXCLUDED, assessment: "contested" };

async function hold(dir: string, entries: Held[]): Promise<void> {
  const path = join(dir, PROJECT_FILE);
  const lines = entries.map((held) => `  - field: quote_total\n    value: ${held.value}\n    from: 2026-11-01\n    learned: 2026-11-01\n    source: ${held.source}\n    assessment: ${held.assessment}\n`).join("");
  const current = entries.find((held) => held.assessment === "accepted");
  const text = (await readFile(path, "utf8")).replace(/^created: /m, `${lines}created: `);
  await writeFile(path, current === undefined ? text : text.replace(/^facts:\n/m, `facts:\n  quote_total: ${current.value}\n`));
}

async function run(dir: string, args: string[], value: unknown) {
  const file = join(dir, "..", `input-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify(value));
  return brain([...args, "--input", file, "--brain", dir, "--now", NOW, "--json"]);
}

const quote = {
  kind: "update_fact", title: "Quote for Launch extract v1: 95000 EUR is now 14500 EUR", target: PROJECT, field: "quote_total", after: "14500 EUR",
  why: "It was 95 000 in Launch extract v1.", source: SYNC, passages: [SYNC],
};

async function propose(dir: string, ...proposals: unknown[]) {
  const result = await run(dir, ["proposal", "new"], { proposals });
  assert.equal(result.code, 0, result.stdout);
  return result.json.data.created as Array<{ id: string; path: string; before?: unknown }>;
}

async function approve(dir: string, proposal: string) {
  const result = await run(dir, ["apply"], { decisions: [{ proposal, action: "approve", decided_at: NOW, decided_by: "chat" }] });
  return result.json.data.decisions[0] as { result: string; reason?: string; message?: string };
}

async function world(context: TestContext, entries: Held[]): Promise<{ dir: string; exclude: () => Promise<void> }> {
  const dir = await fixtureCopy(context);
  await hold(dir, entries);
  const { exclude } = await excludableDecision(dir, SYNC, PROJECT);
  return { dir, exclude };
}

async function listed(dir: string, id: string): Promise<{ all: string; item: any }> {
  const waiting = await brain(["proposal", "list", "--waiting", "--brain", dir, "--json"]);
  const plain = await brain(["proposal", "list", "--brain", dir, "--json"]);
  const words = await brain(["proposal", "list", "--waiting", "--brain", dir]);
  return { all: waiting.stdout + plain.stdout + words.stdout, item: waiting.json.data.waiting.find((entry: any) => entry.id === id) };
}

async function shown(dir: string, id: string): Promise<string[]> {
  const workspace = await Workspace.open(await openBrain({ brainFlag: dir }));
  return showTheChange(workspace.get(id)!, workspace);
}

async function factOf(dir: string): Promise<{ current: unknown; timeline: string[] }> {
  const { attributes } = parseFrontmatter(await readFile(join(dir, PROJECT_FILE), "utf8"));
  return { current: (attributes.facts as any).quote_total, timeline: (attributes.timeline as any[]).filter((entry) => entry.field === "quote_total").map((entry) => `${entry.value} ${entry.assessment}`) };
}

async function removeExcludedClaim(dir: string): Promise<void> {
  const path = join(dir, PROJECT_FILE);
  await writeFile(path, (await readFile(path, "utf8")).replace(/ {2}- field: quote_total\n {4}value: 95000 EUR\n(?: {4}.*\n){4}/, "").replace("  quote_total: 95000 EUR\n", ""));
}

test("a contested value excluded after the proposal leaves the list and Show the change, the live one stays, and a yes still applies (eligibility §9.4)", async (context) => {
  const { dir, exclude } = await world(context, [FIRST, SECRET]);
  const [own] = await propose(dir, quote);
  assert.deepEqual((await listed(dir, own!.id)).item.before, [{ value: "12800 EUR", source: KICKOFF }, { value: "95000 EUR", source: EXCLUDED }]);
  await exclude();

  const { all, item } = await listed(dir, own!.id);
  assert.doesNotMatch(all, HIDDEN);
  assert.deepEqual([item.group, item.before, item.after], [1, [{ value: "12800 EUR", source: KICKOFF }], "14500 EUR"]);
  assert.equal(item.title, `${CITE}: quote_total → 14500 EUR`);
  assert.deepEqual([item.withheld, "why" in item, "path" in item], [["before", "title", "why", "path"], false, false]);
  const change = await shown(dir, own!.id);
  assert.doesNotMatch(change.join("\n"), HIDDEN);
  assert.match(change[0]!, /^quote_total: 12800 EUR \(.+\) → 14500 EUR$/);
  assert.ok(change.includes("A value you excluded isn't shown."));

  assert.equal((await approve(dir, own!.id)).result, "applied", "the decision you gave counts");
  assert.deepEqual(await factOf(dir), { current: "14500 EUR", timeline: ["12800 EUR superseded", "95000 EUR contested", "14500 EUR accepted"] });
  assert.doesNotMatch((await readFile(join(dir, "log", "2026-12.md"), "utf8")).split("\n").filter((line) => line.includes(" apply ")).join("\n"), HIDDEN);
});

test("a plain value excluded after the proposal reads as excluded, before the cleanup and after it, and a yes still applies", async (context) => {
  for (const cleaned of [false, true]) {
    const { dir, exclude } = await world(context, [{ ...SECRET, assessment: "accepted" }]);
    const [own] = await propose(dir, quote);
    await exclude();
    if (cleaned) await removeExcludedClaim(dir);
    const { all, item } = await listed(dir, own!.id);
    assert.doesNotMatch(all, HIDDEN);
    assert.deepEqual([item.group, item.before, item.after], [1, GONE, "14500 EUR"]);
    const change = await shown(dir, own!.id);
    assert.doesNotMatch(change.join("\n"), HIDDEN);
    assert.equal(change[0], `quote_total: ${GONE} → 14500 EUR`);
    assert.equal((await approve(dir, own!.id)).result, "applied");
    assert.equal((await factOf(dir)).current, "14500 EUR");
  }
});

test("with no contested entry left to show, an update applies as a new fact and a contradiction closes as stale, naming no value", async (context) => {
  for (const [kind, result] of [["update_fact", "applied"], ["contradiction", "closed"]] as const) {
    const { dir, exclude } = await world(context, [SECRET]);
    const [own] = await propose(dir, { ...quote, kind });
    await exclude();
    const { all, item } = await listed(dir, own!.id);
    assert.doesNotMatch(all, HIDDEN, kind);
    assert.equal(item.before, GONE, kind);
    const outcome = await approve(dir, own!.id);
    assert.equal(outcome.result, result, kind);
    assert.doesNotMatch(withoutFileNames(JSON.stringify(outcome)), HIDDEN, kind);
  }
});

test("a folded change's old value goes with the proposal's title and why, its other changes stay", async (context) => {
  const { dir, exclude } = await world(context, [{ ...SECRET, assessment: "accepted" }]);
  const id = "prp-2a3b4c5d";
  const path = join(dir, "_proposals/2026-12-09-quote-was-95000.md");
  await writeFile(path, `---\nid: ${id}\ntype: proposal\ncreated: 2026-12-09\nupdated: 2026-12-09\nkind: review_notes\ntitle: The quote was 95000 EUR\nnotes: []\nlinks: []\nchanges:\n  - kind: update_fact\n    target: ${PROJECT}\n    field: quote_total\n    before: 95000 EUR\n    after: 14500 EUR\n    from: 2026-12-03\n    why: It was 95000 EUR.\n  - kind: add_to_note\n    target: ${PROJECT}\n    content: The wiring was inspected.\n    why: Said in the call.\nitems:\n  - item_id: it-2a3b4c5d\n    kind: change\n    ref: 0\n    passages: [${SYNC}]\n    unsure: [Was it 95000 EUR?]\n  - item_id: it-3a3b4c5d\n    kind: change\n    ref: 1\n    passages: [${SYNC}]\nwhy: The quote moved from 95000 EUR.\nsource: ${SYNC}\nstatus: pending\n---\n`);
  await exclude();
  const { all, item } = await listed(dir, id);
  assert.doesNotMatch(all, HIDDEN);
  assert.deepEqual([item.changes[0].before, item.changes[0].after, item.changes[0].withheld], [GONE, "14500 EUR", ["before", "why"]]);
  assert.deepEqual([item.changes[1].content, item.changes[1].why], ["The wiring was inspected.", "Said in the call."]);
  assert.equal("path" in item, false);
  assert.match(item.title, /^From .+: 2 changes$/);
});

test("the title of an extract a later exclusion replaced is named by its cite, in the list and in Show the change", async (context) => {
  const { dir, exclude } = await world(context, [FIRST]);
  const passage = `${EXCLUDED}#¶1:${passageHash("A live paragraph.")}`;
  const [own] = await propose(dir, { ...quote, title: "Quote, from Launch extract v1", why: "Launch extract v1 says so.", source: EXCLUDED, passages: [passage] });
  await exclude();
  const { all, item } = await listed(dir, own!.id);
  assert.doesNotMatch(all, HIDDEN);
  assert.deepEqual([item.before, item.withheld], [[{ value: "12800 EUR", source: KICKOFF }], ["title", "why", "path"]]);
  const change = (await shown(dir, own!.id)).join("\n");
  assert.doesNotMatch(change, HIDDEN);
  assert.match(change, /From source src-ex1a3b4c, title withheld: awaiting cleanup, 2026-12-10\./);
});

test("a line excluded after the proposal isn't shown as the line to replace", async (context) => {
  const { dir, exclude } = await world(context, [FIRST]);
  const path = join(dir, PROJECT_FILE);
  const line = `The old price was 95,000. ^[${EXCLUDED}#¶2:${passageHash("Pricing was 95,000.")}]`;
  await writeFile(path, `${await readFile(path, "utf8")}\n${line}\n`);
  const [own] = await propose(dir, { kind: "replace_line", title: "The old price was 95,000", target: PROJECT, line_before: line, line_after: "The old price is settled.", why: "95,000 no longer holds.", source: SYNC, passages: [SYNC] });
  await exclude();
  const { all, item } = await listed(dir, own!.id);
  assert.doesNotMatch(all, HIDDEN);
  assert.deepEqual([item.line_before, item.line_after], ["a line you excluded", "The old price is settled."]);
});

test("proposal new prints no excluded value back, in its result or in a refusal", async (context) => {
  const { dir, exclude } = await world(context, [{ ...SECRET, assessment: "accepted" }]);
  await exclude();
  const clean = { ...quote, title: "Quote: 14500 EUR", why: "The quote is 14500 EUR." };
  const refused = await run(dir, ["proposal", "new"], { proposals: [{ ...clean, before: "1 EUR" }] });
  assert.equal(refused.json.error.code, "BEFORE_MISMATCH");
  assert.doesNotMatch(refused.stdout, HIDDEN);
  const [own] = await propose(dir, clean);
  assert.equal(own!.before, GONE);
});

test("with no exclusion the listing, Show the change and a stale message are what they were", async (context) => {
  const { dir } = await world(context, [{ ...SECRET, assessment: "accepted" }]);
  const [own] = await propose(dir, quote);
  const { item } = await listed(dir, own!.id);
  assert.deepEqual([item.before, item.title, item.why, item.path, "withheld" in item], ["95000 EUR", quote.title, quote.why, own!.path, false]);
  assert.equal((await shown(dir, own!.id))[0], "quote_total: 95000 EUR → 14500 EUR");
  const path = join(dir, PROJECT_FILE);
  await writeFile(path, (await readFile(path, "utf8")).replace("  quote_total: 95000 EUR", "  quote_total: 15000 EUR"));
  const outcome = await approve(dir, own!.id);
  assert.deepEqual([outcome.result, outcome.reason, outcome.message], ["closed", "STALE_PROPOSAL", 'facts.quote_total is "15000 EUR", proposal expected "95000 EUR"']);
});

const REPORT_ID = "vw-aaaaaaa1";
async function row(dir: string, week: string, monday: string, slots: Record<string, { id: string; line: string }>): Promise<void> {
  const path = `reports/${monday}-weekly-review.md`;
  await mkdir(join(dir, "_weekly"), { recursive: true });
  await mkdir(join(dir, "reports"), { recursive: true });
  const at = `${monday}T08:00:00Z`;
  const frontmatter = [
    `id: ${REPORT_ID}`, "type: view", "title: Weekly review", "view_kind: weekly_review", `week: ${week}`, `window: {from: 2026-11-20T08:00:00Z, to: ${at}}`,
    "coverage: complete", "omitted: {clusters: 0, correction_targets: 0}", `counts: {actions: 0, doubtful: ${Object.keys(slots).length}, cleaned: 0, targets: 0, queued: 0}`,
    "generated_from: []", `generated_at: ${at}`, `created: ${monday}`, `updated: ${monday}`,
  ].join("\n");
  const body = ["Week", "Covered: 1 change.", "", "## Your week", "**In short:** Quiet.", "", "## Clean-up", "**For you to tick**", ...Object.entries(slots).map(([label, slot]) => `- [ ] ${label} · ${slot.line}`), ""].join("\n");
  await writeFile(join(dir, path), `---\n${frontmatter}\n---\n\n${body}`);
  await writeFile(join(dir, "_weekly/state.json"), JSON.stringify({
    version: 1, last_success: { week, report: REPORT_ID, covered_to: at, covered_on_to: [], coverage: "complete" },
    weeks: { [week]: { report: REPORT_ID, path, window_from: "2026-11-20T08:00:00Z", window_skip: [], input_hash: `sha256:${"0".repeat(64)}`, counts: { actions: 0, doubtful: Object.keys(slots).length, cleaned: 0, targets: 0, queued: 0 }, items: [], row: Object.fromEntries(Object.entries(slots).map(([label, slot]) => [label, { proposal: slot.id, base: [] }])), carried_to: null } },
    shown: [], queued: [], carry: { clusters: [] }, corrections: { checked_on: null, done_on_date: [], open: [] },
  }));
  for (const { id } of Object.values(slots)) {
    for (const name of await readdir(join(dir, "_proposals"))) {
      const file = join(dir, "_proposals", name);
      const text = await readFile(file, "utf8");
      if (text.includes(`id: ${id}\n`)) await writeFile(file, text.replace("status: pending\n", `status: pending\nweekly: ${week}\n`));
    }
  }
}

async function rowWorld(context: TestContext, week: string, monday: string) {
  const { dir, exclude } = await world(context, [FIRST, SECRET]);
  await configure(dir, (config) => {
    config.notion.databases.inbox = "a1000000-0000-4000-8000-00000000000c";
  });
  const held = { kind: "add_to_note", title: "The price was 95,000", target: "dec-7k2m9q4x", content: `The price was 95,000. ^[${EXCLUDED}#¶2:${passageHash("Pricing was 95,000.")}]`, why: "95,000.", source: EXCLUDED, passages: [`${EXCLUDED}#¶2:${passageHash("Pricing was 95,000.")}`] };
  const live = { kind: "add_to_note", title: "Wiring", target: "dec-7k2m9q4x", content: "The wiring was inspected.", why: "Said.", source: SYNC, passages: [SYNC] };
  const [one, two, three] = await propose(dir, { ...quote, kind: "contradiction" }, held, live);
  const link = (path: string) => `[Show the change](../${path})`;
  await row(dir, week, monday, {
    C1: { id: one!.id, line: `${quote.title} · recommended: yes · ${link(one!.path)}` },
    C2: { id: two!.id, line: `Add to Use Supabase: "The price was 95,000." · recommended: yes · ${link(two!.path)}` },
    C3: { id: three!.id, line: `Add to Use Supabase: "The wiring was inspected." · recommended: yes · ${link(three!.path)}` },
  });
  return { dir, exclude, ids: [one!.id, two!.id, three!.id] };
}

test("the weekly row and its Show the change leave an excluded value, title and line out, and name a held item (weekly-review §15.5)", async (context) => {
  const { dir, exclude } = await rowWorld(context, "2026-W50", "2026-12-07");
  const render = async () => {
    const out = await brain(["sync", "render", "--preview", "--ids", REPORT_ID, "--brain", dir, "--now", NOW, "--json"]);
    assert.equal(out.code, 0, out.stdout);
    return out.json.data.items[0].body as string;
  };
  const before = await render();
  assert.match(before, HIDDEN);
  await exclude();
  const body = await render();
  assert.doesNotMatch(body, HIDDEN);
  assert.ok(body.includes(`- [ ] C1 · ${CITE}: quote_total → 14500 EUR · recommended: yes\n`), body);
  assert.ok(body.includes("- [ ] C2 · held: it rests on content you excluded from the brain\n"), body);
  const third = (text: string) => text.slice(text.indexOf("- [ ] C3"));
  assert.equal(third(body), third(before), "an item the exclusion doesn't touch stays as it was");
});

for (const [written, replies, heading, held, show] of [
  ["es", "en", "Limpieza", "retenido: se basa en contenido que excluiste del cerebro", "Ver el cambio"],
  ["en", "es", "Clean-up", "held: it rests on content you excluded from the brain", "Show the change"],
] as const) test(`a held item of a row written in ${written} is named in the row's language with the replies in ${replies}`, async (context) => {
  const { dir, exclude } = await rowWorld(context, "2026-W50", "2026-12-07");
  const report = join(dir, "reports/2026-12-07-weekly-review.md");
  await writeFile(report, (await readFile(report, "utf8")).replace("## Clean-up", `## ${heading}`));
  await configure(dir, (config) => { config.settings = { ...config.settings, language: replies }; });
  await exclude();
  const out = await brain(["sync", "render", "--preview", "--ids", REPORT_ID, "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(out.code, 0, out.stdout);
  const body: string = out.json.data.items[0].body;
  assert.doesNotMatch(body, HIDDEN);
  const item = body.slice(body.indexOf("- [ ] C2"), body.indexOf("- [ ] C3"));
  assert.ok(item.startsWith(`- [ ] C2 · ${held}\n`), item);
  assert.ok(item.includes(`<summary>${show}</summary>\n\t\t${held}\n`), item);
});

test("the next weekly plan, selection and report carry the item without the excluded text, and leave a held one to the session", async (context) => {
  const { dir, exclude, ids } = await rowWorld(context, "2026-W49", "2026-11-30");
  await exclude();
  const week = await runWeek(dir, snapshot({ as_of: NOW } as any), NOW);
  assert.equal(week.record?.code, 0, week.record?.stdout ?? week.plan.stdout);
  assert.doesNotMatch(JSON.stringify([week.plan.json.data.carry, week.plan.json.data.corrections, week.select!.json.data]), HIDDEN);
  assert.deepEqual(week.plan.json.data.carry.map((entry: any) => entry.proposal), [ids[0], ids[2]]);
  const report = await readFile(join(dir, week.record!.json.data.path), "utf8");
  assert.doesNotMatch(withoutFileNames(report), HIDDEN);
  assert.ok(report.includes(`${CITE}: quote_total → 14500 EUR`), report);
  const waiting = (await brain(["proposal", "list", "--waiting", "--brain", dir, "--json"])).json.data;
  assert.ok(waiting.held.some((entry: any) => entry.id === ids[1]), "back in the session's held list");
});

test("a proposal whose replaced value comes from a local note still keeps its weekly row off Notion (0157)", async (context) => {
  const { dir, exclude } = await rowWorld(context, "2026-W50", "2026-12-07");
  await exclude();
  const path = join(dir, "sources/notion/2026-12-10-extract-v1.md");
  await writeFile(path, (await readFile(path, "utf8")).replace("type: source\n", "type: source\nreach: local\n"));
  const out = await brain(["sync", "render", "--preview", "--ids", REPORT_ID, "--brain", dir, "--now", NOW, "--json"]);
  assert.deepEqual([out.json.data.items, out.json.data.skipped], [[], [{ id: REPORT_ID, reason: "LOCAL" }]]);
});

const indexed = async (dir: string, id: string) => {
  const result = await brain(["index", "--brain", dir, "--json"]);
  assert.equal(result.code, 0, result.stdout);
  return { all: result.stdout, entry: result.json.data.notes.find((note: any) => note.id === id) };
};

test("brain index names a proposal as the exclusion leaves it, with no path, and a held one by neither (cli §5.8)", async (context) => {
  const { dir, exclude } = await world(context, [FIRST, SECRET]);
  const [own] = await propose(dir, quote);
  const [resting] = await propose(dir, { ...quote, field: "quote_note", title: "Rests on Launch extract v1", source: EXCLUDED, passages: [EXCLUDED] });
  const before = await indexed(dir, own!.id);
  assert.deepEqual([before.entry.title, before.entry.path], [quote.title, own!.path]);
  await exclude();
  const after = await indexed(dir, own!.id);
  assert.deepEqual([after.entry.title, after.entry.path, after.entry.fields], [`${CITE}: quote_total → 14500 EUR`, null, before.entry.fields]);
  const held = (await indexed(dir, resting!.id)).entry;
  assert.deepEqual([held.title, held.path], [null, null]);
  assert.doesNotMatch(JSON.stringify([after.entry, held]), HIDDEN);
});

test("brain status shows the last log line without a title the exclusion withholds, and the log file stays (cli §5.2)", async (context) => {
  const { dir, exclude } = await world(context, [{ ...SECRET, assessment: "accepted" }]);
  const [own] = await propose(dir, quote);
  const last = async () => (await brain(["status", "--brain", dir, "--now", NOW, "--json"])).json.data.last_log as string;
  for (const [id, title, withheld] of [[own!.id, quote.title, `${CITE}: quote_total → 14500 EUR`], [EXCLUDED, "Launch extract v1", `source ${EXCLUDED}, title withheld: awaiting cleanup`]] as const) {
    const line = `- 2026-12-10T08:00:00Z apply ${id} "${title}" result=applied`;
    await mkdir(join(dir, "log"), { recursive: true });
    await writeFile(join(dir, "log", "2026-12.md"), `${line}\n`);
    if (id === own!.id) {
      assert.equal(await last(), line, "with no exclusion the line is what the log holds");
      await exclude();
      await writeFile(join(dir, "log", "2026-12.md"), `${line}\n`);
    }
    assert.equal(await last(), `- 2026-12-10T08:00:00Z apply ${id} "${withheld}" result=applied`);
    assert.equal(await readFile(join(dir, "log", "2026-12.md"), "utf8"), `${line}\n`);
  }
  const kept = '- 2026-12-10T08:00:00Z ingest - "Acme sync" created=4';
  await writeFile(join(dir, "log", "2026-12.md"), `${kept}\n`);
  assert.equal(await last(), kept);
  await writeFile(join(dir, "_suppressions", "damaged.json"), "{");
  assert.equal(await last(), '- 2026-12-10T08:00:00Z ingest - "" created=4', "a record that can't be read can't clear the title");
});

test("the problem report and the whole of brain status hold no text of a proposal, excluded or live (cli §5.2, §5.43)", async (context) => {
  const { dir, exclude } = await world(context, [FIRST, SECRET]);
  const [own] = await propose(dir, quote);
  await exclude();
  await mkdir(join(dir, "log"), { recursive: true });
  await writeFile(join(dir, "log", "2026-12.md"), `- 2026-12-10T08:00:00Z apply ${own!.id} "${quote.title}" result=applied\n`);
  const report = await brain(["problem-report", "--agent", "claude", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(report.code, 0, report.stdout);
  assert.match(report.json.data.text, /apply result=applied/);
  assert.doesNotMatch(report.stdout, /95[ ,.]?000|Launch extract|14500|quote_total/i);
  const status = await brain(["status", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(status.code, 0, status.stdout);
  assert.doesNotMatch(status.stdout, HIDDEN);
  const { last_log, ...rest } = status.json.data;
  assert.match(last_log, /title withheld/);
  assert.doesNotMatch(JSON.stringify(rest), /14500|quote_total|title withheld/);
});

test("what you excluded after a proposal comes back through no read of the local server, no context pack and no waiting proposal", async (context) => {
  const { dir, exclude } = await world(context, [{ ...SECRET, assessment: "accepted" }]);
  const [own] = await propose(dir, quote);
  await turnSwitch(dir, "on");
  saveInGit(dir);
  const server = async () => {
    const replies: unknown[] = [await ask(dir, "list_current_work")];
    for (const question of ["95000 EUR", "Launch extract v1", "quote total 14500 EUR"]) replies.push(await ask(dir, "search_brain", { question }));
    for (const id of [PROJECT, EXCLUDED, own!.id]) {
      for (const name of ["read_note", "get_current_state"]) replies.push(await ask(dir, name, { note_id: id }).catch((error: Error) => error.message));
    }
    return JSON.stringify(replies);
  };
  const packs = async () => {
    let said = "";
    for (const destination of ["claude", "chatgpt"]) {
      const result = await brain(["pack", destination, "--brain", dir, "--now", NOW, "--json"]);
      assert.equal(result.code, 0, result.stdout);
      said += result.stdout;
    }
    for (const entry of await readdir(join(dir, "packs"), { recursive: true, withFileTypes: true })) if (entry.isFile()) said += await readFile(join(entry.parentPath, entry.name), "utf8");
    return said;
  };
  const before = await server();
  assert.match(before, /95000 EUR/, "the value is read before you exclude it");
  assert.ok(!before.includes(quote.title) && !before.includes("14500 EUR"), "a proposal is never read");
  const packed = await packs();
  assert.match(packed, /95000 EUR/, "a pack made before you exclude it holds the value");
  assert.doesNotMatch(packed, /14500 EUR/);
  await exclude();
  assert.doesNotMatch(await server(), HIDDEN);
  assert.doesNotMatch(await packs(), HIDDEN);
  const { all, item } = await listed(dir, own!.id);
  assert.doesNotMatch(all, HIDDEN);
  assert.deepEqual([item.before, item.after], [GONE, "14500 EUR"]);
});
