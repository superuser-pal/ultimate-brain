import assert from "node:assert/strict";
import { appendFile, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { COMMANDS } from "../src/cli.ts";
import { scanNotes } from "../src/lib/notes.ts";
import { FIXED_SWITCHES } from "../src/lib/switches.ts";
import { language } from "../src/text/language.ts";
import { statusTexts } from "../src/text/status.ts";
import { area, areaRow, note, project, projectRow, snapshot, world } from "./assistant-world.ts";
import { fixtureClone } from "./fixture-templates.ts";
import { agreeAllNotes, brain } from "./helpers.ts";
import { speakMadeUp, unmarked } from "./made-up-language.ts";
import { bodies, configure, readText, runWeek, withDatabases } from "./weekly-world.ts";

const ROOT = join(import.meta.dirname, "..");
const NOW = "2026-12-14T09:00:00Z";
const MONDAY = "2026-11-09T08:00:00Z";
const PAGE = "6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f";

const RUNS = [
  "views", "index", "index --check", "lint", "status", "status-line", "config get settings", "config set settings.publish \"ask\"", "config unset settings.publish",
  "modules", "modules off planning", "modules on planning", "schedule list", "schedule show", "schedule remove catch-up", "run-due", "switch", "switch on gmail", "switch off gmail",
  "database list", "factory list", "repo health", "migration show", "memory review", "audit repos", "audit questions read",
  "recall --list", "recall --search zanzibar", "reflect --candidates", "proposal list --waiting", "proposal list", "proposal backlog",
  "query --candidates Acme", "query --read dec-7k2m9q4x", "cleanup plan", "weekly corrections list", "weekly checked", "sync tracked", "sync closed", "sync wording",
  "recover", "upgrade --dry-run", "pack chatgpt", "mine dec-7k2m9q4x", "area read area-2m7c4h8n", "source cleanup-plan --page c5000000-0000-4000-8000-000000000001",
  "inputs list", "id new area",
];

const REFUSALS = {
  "schedule pause": "SCHEDULE_NOT_SET", "schedule resume": "SCHEDULE_NOT_SET", "schedule test": "SCHEDULE_NOT_SET", "schedule sign-in": "SCHEDULE_NOT_SET", "schedule install catch-up --at 07:30 --agent claude --model claude-sonnet-5-5": "AGENT_NOT_FOUND",
  "switch check claude-desktop": "SWITCH_OFF",
};

const STAYS: ReadonlyArray<{ of: RegExp; line: RegExp; why: string }> = [
  { of: /./, line: /^(?:error|warning):$/, why: "a mark, not a sentence" },
  { of: /^lint$/, line: /^\S* (?:error|warning|info) [a-z-]+: /, why: "a finding of brain lint, which the agent words itself" },
  { of: /^schedule show$/, line: /^- Drop folder:$/, why: "the line of AGENTS.md, as it is there" },
  { of: /^proposal list/, line: /^(?:\d+ )?(?:pending |applied |rejected )?[a-z]+(?:_[a-z]+)*(?: |$)/, why: "a proposal's status and kind, as codes, before its title" },
];

const NOT_RUN_HERE: Readonly<Record<string, readonly string[]>> = {
  "it takes an input the agent writes, and its area's test reads what it says": [
    "note new", "proposal new", "proposal revise", "proposal settle", "source extract-plan", "source cleanup-propose", "source check", "source extract", "source forget", "minutes check", "minutes row",
    "report new", "report fix", "repo kit check", "repo kit write", "repo new", "question drop", "apply", "assistant findings", "assistant dismiss",
    "sync snapshot", "sync plan", "sync apply", "sync render", "sync tasks", "sync sends", "sync record", "sync closed-question", "sync closed-record", "weekly corrections done", "weekly mark-checked", "cleanup ticks",
    "workflow new", "workflow set", "workflow resolve", "workflow item put", "workflow item claim", "workflow artifact put", "workflow op state", "workflow reconcile", "workflow adopt preview", "workflow adopt apply", "workflow publish-history",
    "factory add", "factory set", "factory archive", "factory overview", "area brief", "database add", "database connect", "database ignore", "database change", "database remove", "pull rule", "pull plan", "pull record",
    "inputs close", "inputs finish", "inputs move", "migration record", "notion check", "audit questions write", "log",
  ],
  "it needs something made first, and its area's test makes it": [
    "init", "link", "repo add", "repo changes", "repo record", "repo refresh", "repo show", "repo tasks", "repo unlink", "source full-text", "source diff", "cleanup apply", "cleanup undo", "workflow find", "workflow show", "workflow render", "workflow summary",
    "factory read", "database known", "database show", "secrets scan", "secrets allow", "skills own", "skills changes", "skills looked", "skills product", "skills check", "memory retire", "memory keep", "memory review-on", "ack", "schedule dismiss", "status-line on", "status-line off",
  ],
  "it reaches Notion or this computer's secure store": ["sync pull", "sync publish", "weekly snapshot", "schedule token set", "schedule token remove", "notion token set", "notion token remove"],
  "it prints data, or English for the agent, the log or the product's author": ["log find", "sync properties", "problem-report", "run-due reply"],
};

const flat = (value: unknown): string[] => typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(flat) : value !== null && typeof value === "object" ? Object.values(value).flatMap(flat) : [];
const APPS = [...FIXED_SWITCHES.map((each) => each.label), "Claude Code", "Codex"];
const plain = (line: string): string => line.replace(/^[-*#>\s]+/, "").replace(/\s*\^\[.*$/, "");

async function contentOf(root: string): Promise<string[]> {
  const notes = (await scanNotes(root)).notes;
  const config = JSON.parse(await readFile(join(root, "brain.json"), "utf8"));
  return [...notes.flatMap((each) => [...flat(each.attributes), ...each.body.split("\n").map(plain)]), config.owner.name, ...APPS].filter((each) => /\p{L}/u.test(each));
}

const kept = (command: string, line: string): boolean => STAYS.some((each) => each.of.test(command) && each.line.test(line));
const leftIn = (command: string, text: string, content: readonly string[]): string[] => unmarked(text, content).filter((line) => !kept(command, line));

async function spanishBrain(context: TestContext): Promise<{ root: string; home: string }> {
  const root = await realpath(await fixtureClone(context));
  const home = join(root, "..", "home");
  await mkdir(join(home, "drop"), { recursive: true });
  const path = join(root, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, JSON.stringify({ ...config, settings: { ...config.settings, language: "es" }, notion: { ...config.notion, language: "es" } }, null, 2));
  await appendFile(join(root, "AGENTS.md"), "\nDrop folder: ~/drop\n");
  await agreeAllNotes(root);
  return { root, home };
}

const catalogs = await speakMadeUp();

test("every catalog speaks the made-up language, and a text that comes from none is found", () => {
  assert.ok(catalogs.length > 50, `${catalogs.length} catalogs`);
  assert.equal(language(), "en");
  const said = statusTexts.all.es;
  assert.match(flat(said).join("\n"), /⟦/);
  const marked = flat(said).find((text) => /\p{L}{3,}/u.test(text))!;
  assert.deepEqual(unmarked(marked, []), []);
  assert.deepEqual(unmarked(`${marked}\nNothing to decide.\n${marked} until Monday`, []), ["Nothing to decide.", "until Monday"]);
  assert.deepEqual(unmarked("Acme website: launch moved", ["Acme website"]), [": launch moved"]);
  assert.deepEqual(unmarked("Listo\n`brain status`\n[x](../projects/a.md)", []), []);
});

test("every command is run here in the made-up language, or says why not", () => {
  const named = COMMANDS.map((command) => command.name);
  const run = new Set([...RUNS, ...Object.keys(REFUSALS), "weekly plan", "weekly evidence", "weekly select", "weekly record"].flatMap((line) => named.filter((name) => line === name || line.startsWith(`${name} `)).sort((a, b) => b.length - a.length).slice(0, 1)));
  const excused = Object.values(NOT_RUN_HERE).flat();
  assert.deepEqual(named.filter((name) => !run.has(name) && !excused.includes(name)), [], "run it here, or give the reason");
  assert.deepEqual(excused.filter((name) => run.has(name) || !named.includes(name)), [], "no longer true");
  assert.equal(new Set(excused).size, excused.length);
});

test("what the main commands print to a person comes from the catalogs", async (context) => {
  const { root, home } = await spanishBrain(context);
  const content = await contentOf(root);
  const left: string[] = [];
  let said = 0;
  for (const line of RUNS) {
    const run = await brain([...line.split(" "), "--brain", root, "--now", NOW], home);
    assert.equal(run.code, 0, `${line}: ${run.stderr}`);
    const text = `${run.json === undefined ? run.stdout : ""}${run.stderr}`;
    if (text.includes("⟦")) said += 1;
    left.push(...leftIn(line, text, content).map((each) => `${line}: ${each}`));
  }
  assert.deepEqual(left, []);
  assert.ok(said >= 30, `${said} of ${RUNS.length} commands said something`);
});

test("a refusal a person meets comes from the catalogs", async (context) => {
  const { root, home } = await spanishBrain(context);
  for (const [line, code] of Object.entries(REFUSALS)) {
    const args = [...line.split(" "), "--brain", root, "--now", NOW];
    const run = await brain(args, home);
    assert.equal((await brain([...args, "--json"], home)).json.error?.code, code, line);
    assert.match(run.stderr, /^error: ⟦/, line);
    assert.deepEqual(leftIn(line, run.stderr, APPS), [], line);
  }
});

test("the briefs and the weekly row the brain writes come from the catalogs, the note's own words aside", async (context) => {
  const { root, home } = await spanishBrain(context);
  assert.equal((await brain(["views", "--brain", root, "--now", NOW], home)).code, 0);
  const brief = (await readText(root, "projects/acme-website/brief.md")).split("\n---\n").slice(1).join("\n");
  assert.match(brief, /⟦|Decisiones/);
  assert.deepEqual(leftIn("views", brief, [...await contentOf(root), "Launch date", "Ruiz", "López"]).filter((line) => !/^- \[/.test(line)), []);

  const HEALTH = "area-2m7c4h8n";
  const PINE = "prj-9x4t1b7e";
  const week = await world(context, [
    area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }), project(PINE, "Pinecrest signage", HEALTH, { notion: "b0000000-0000-4000-8000-000000000001" }),
    note({ id: "per-3h8w2n6c", type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] }), note({ id: "dec-2p9f6h1r", type: "decision", title: "Launch in March", created: "2026-11-04", date: "2026-11-04" }),
  ]);
  await bodies(week, {});
  await configure(week, (config) => {
    withDatabases(config);
    config.notion.language = "es";
    config.settings = { ...config.settings, language: "es", publish: "auto", cleanup: { auto: "off" } };
  });
  const mine = { in_short: "Una decisión esta semana.", highlights: ["- **Decidido:** Lanzar en marzo ([Launch in March](../knowledge/decisions/dec-2p9f6h1r.md), 4 nov)."], focus_first: ["1. Pinecrest signage: nada hecho desde enero."] };
  const rows = { ...snapshot({ as_of: MONDAY, areas: [areaRow(1, HEALTH, "Health")], projects: [projectRow(1, PINE, "Pinecrest signage", { status: "Activo", last_edited: "2026-09-01T09:00:00Z" })] }), inbox_captures: [{ page_id: PAGE, brain_status: "Nuevo", created: "2026-10-20T09:00:00Z" }], meetings_to_review: [] };
  const done = await runWeek(week, rows, MONDAY, { publish: true, prose: () => mine });
  assert.equal(done.record!.code, 0, done.record!.stdout);
  const report = (await readText(week, "reports/2026-11-09-weekly-review.md")).split("\n---\n").slice(1).join("\n");
  assert.match(report, /^## /m);
  assert.deepEqual(leftIn("weekly record", report, [...await contentOf(week), ...flat(mine).map(plain), "Lanzar en marzo", "En pausa"]), []);
});

test("no file of the program waits for its translation", async () => {
  const listed = JSON.parse(await readFile(join(ROOT, "scripts", "language-english.json"), "utf8")) as Array<Record<string, string>>;
  assert.deepEqual(listed.filter((entry) => entry.waits_for !== undefined), []);
});
