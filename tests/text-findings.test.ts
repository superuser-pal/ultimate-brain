import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { computeFindings, dayMonth, SIGNALS, type Snapshot } from "../src/lib/assistant-findings.ts";
import { questionOf, type ClosedItem, type ClosedPlan } from "../src/lib/closed-tasks.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { keyLayerLine } from "../src/lib/key-layer-checks.ts";
import { countedTitle } from "../src/lib/proposal-read.ts";
import { scanNotes } from "../src/lib/notes.ts";
import { pastTitle } from "../src/lib/tidy.ts";
import { reconcile, summaryOf, workRecord } from "../src/lib/workflow-model.ts";
import { formatAsOf, formatDay } from "../src/lib/repo-tasks.ts";
import type { Json, Records } from "../src/lib/workflow-store.ts";
import { findingsTexts } from "../src/text/findings.ts";
import { inLanguage, LANGUAGES, type Language } from "../src/text/language.ts";
import { CLEANUP_VERBS, CLEANUP_VERBS_DONE } from "../src/text/words.ts";
import { AS_OF, area, areaPage, areaRow, daysAgo, domain, note, project, projectPage, projectRow, snapshot, task, world } from "./assistant-world.ts";
import { brain } from "./helpers.ts";
import { configure, proposalFiles, readText } from "./weekly-world.ts";

const ENGLISH_GONE = ["Drop folder:"];
const ROOT = join(import.meta.dirname, "..");
const lib = (names: string) => names.split(" ").map((name) => `src/lib/${name}.ts`);
const command = (names: string) => names.split(" ").map((name) => `src/commands/${name}.ts`);
const FILES = [
  ...lib("assistant-findings tidy key-layer-checks key-layer proposal-read workflow-model workflow-store closed-tasks suppressions note-new source-check inputs-ledger inputs-move"),
  ...command("cleanup workflow sync-closed memory"),
];
const NOW = new Date("2026-12-10T09:00:00Z");
const STAMP = "2026-11-09T08:00:00Z";
const both = <T>(make: () => T): T[] => LANGUAGES.map((each) => inLanguage(each, make));

test("no file of the area holds a text of its own", async () => {
  const check = await import(pathToFileURL(join(ROOT, "scripts/language-check.mjs")).href);
  const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
  const rules = { codes: check.personCodes(read("spec/language.md")), names: new Set([...check.manifestNames(JSON.parse(read("notion/manifest.json"))), ...check.commandNames(FILES.map(read))]) };
  const found = FILES.flatMap((path) => check.textsOf(path, read(path), rules).filter(({ kept }: { kept: boolean }) => !kept).map(({ shape, line }: { shape: string; line: number }) => `${path}:${line} ${shape}`));
  assert.deepEqual(found, []);
});

test("the text that moved to the shared words is still there, byte for byte", () => {
  const words = readFileSync(join(ROOT, "src/text/words.ts"), "utf8");
  for (const text of ENGLISH_GONE) assert.ok(words.includes(JSON.stringify(text)), text);
});

test("a clean-up title saved in either language is shown as done, whatever is set", () => {
  for (const written of LANGUAGES) {
    const { tidy } = findingsTexts.all[written];
    const titles = {
      add: [tidy.add_one("Launch", "Sync"), tidy.add_many("question", 2, "Sync")], link: [tidy.link_meeting("Launch", "Sync"), tidy.link_one("A", "B"), tidy.link_many("A", 2)],
      point: [tidy.point(1, "A"), tidy.point(2, "A")], remove: [tidy.remove(1, "tags", "A")], merge: [tidy.merge("decision", "A")], archive: [tidy.archive("A")],
    };
    for (const [key, made] of Object.entries(titles) as Array<[keyof typeof CLEANUP_VERBS, string[]]>) for (const title of made) for (const set of LANGUAGES) {
      const rest = title.slice(CLEANUP_VERBS[key][written].length);
      assert.equal(title, `${CLEANUP_VERBS[key][written]}${rest}`);
      assert.equal(inLanguage(set, () => pastTitle(title)), `${CLEANUP_VERBS_DONE[key][written]}${rest}`);
    }
  }
  assert.equal(pastTitle('Merge the decision "A" into its exact duplicate'), 'Merged the decision "A" into its exact duplicate');
  assert.equal(pastTitle("Fusionar la decisión «A» con su duplicado exacto"), "Hecho: fusionar la decisión «A» con su duplicado exacto");
  for (const other of ["Acme website: Status → Done", "Merged already", "", "archive x"]) assert.equal(pastTitle(other), other);
});

test("a clean-up title leaves room for a name of 50 letters in the 120 a title may have, in both languages", () => {
  const name = "n".repeat(50);
  for (const { tidy } of Object.values(findingsTexts.all)) {
    for (const title of [tidy.add_many("decision", 12, name), tidy.link_many(name, 12), tidy.point(12, name), tidy.remove(12, "questions", name), tidy.merge("question", name), tidy.archive(name)]) assert.ok(title.length <= 120, `${title.length}: ${title}`);
  }
});

test("a proposal's title, its counts and a date follow the language", () => {
  assert.deepEqual(both(() => countedTitle("Harbor sync", 2, 1, 0)), ["From Harbor sync: 2 changes and 1 new note", "De Harbor sync: 2 cambios y 1 nota nueva"]);
  assert.deepEqual(both(() => countedTitle("Harbor sync", 1, 2, 3, "From", "Tiles")), ["From Harbor sync, Tiles: 1 change, 2 new notes and 3 links", "De Harbor sync, Tiles: 1 cambio, 2 notas nuevas y 3 enlaces"]);
  for (const each of LANGUAGES) assert.equal(inLanguage(each, () => countedTitle("n".repeat(200), 1, 1, 1)).length, 120);
  assert.deepEqual(both(() => dayMonth("2026-01-05T10:00:00Z")), ["5 Jan", "5 ene"]);
});

async function findingsIn(context: TestContext): Promise<(chosen: Language) => ReturnType<typeof computeFindings>> {
  const root = await world(context, [
    domain("dom-aaaaaaa1", "Work"), area("area-aaaaaaa1", "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(1) }), area("area-aaaaaaa2", "Garden", { notion: areaPage(2) }),
    project("prj-aaaaaaa1", "Acme website", "area-aaaaaaa1", { notion: projectPage(1), created: daysAgo(40), updated: daysAgo(30) }),
    project("prj-aaaaaaa2", "Website Acme", "area-aaaaaaa1", { notion: projectPage(2), created: daysAgo(3), updated: daysAgo(3) }),
    note({ id: "ref-aaaaaaa1", type: "reference", path: "knowledge/references/price-list.md", title: "Price list", origin: "learned", created: daysAgo(3) }),
  ]);
  const { notes } = await scanNotes(root);
  const config = JSON.parse(await readText(root, "brain.json"));
  const snap = snapshot({
    tasks: [task(1, "Send the quote", { due: daysAgo(3), projects: [projectPage(1)], areas: [areaPage(1)] }), task(2, "Buy tape", { areas: [areaPage(1)] })],
    projects: [projectRow(1, "prj-aaaaaaa1", "Acme website"), projectRow(2, "prj-aaaaaaa2", "Website Acme")], areas: [areaRow(1, "area-aaaaaaa1", "Clients"), areaRow(2, "area-aaaaaaa2", "Garden")],
  }) as unknown as Snapshot;
  return (chosen) => inLanguage(chosen, () => computeFindings({ snapshot: snap, notes, config, dismissals: [], scope: null, exclude: new Set(), limit: 50, numberFrom: 1 }));
}

test("a finding is said in Spanish, and its key, evidence, order and values stay the same", async (context) => {
  const inBoth = await findingsIn(context);
  const [english, spanish] = [inBoth("en"), inBoth("es")];
  const data = (result: typeof english) => result.findings.map(({ key, signal, category, evidence, recommendations }) => ({ key, signal, category, evidence, recommendations: recommendations.map(({ action, value }) => ({ action, value })) }));
  assert.deepEqual(data(spanish), data(english));
  const of = (result: typeof english, signal: string) => { const found = result.findings.find((each) => each.signal === signal); assert.ok(found, signal); return found; };
  assert.deepEqual([of(english, "task_overdue"), of(spanish, "task_overdue")].map(({ text }) => `${text.subject} · ${text.evidence}`), ['"Send the quote" (task in Acme website) · due 3 Nov, 3 days late', "«Send the quote» (tarea de Acme website) · fecha límite 3 nov, 3 días de atraso"]);
  assert.deepEqual(of(spanish, "task_overdue").recommendations.map(({ label }) => label).slice(0, 2), ["ponle una nueva fecha límite", "cambia su estado a Done"]);
  assert.match(of(spanish, "project_duplicate").text.subject, /^(Acme website y Website Acme|Website Acme y Acme website) \(proyectos\)$/);
  assert.equal(of(spanish, "area_no_domain").text.evidence, "sin dominio");
  for (const [index, finding] of spanish.findings.entries()) assert.notEqual(finding.text.evidence, english.findings[index]!.text.evidence);
  assert.equal(spanish.findings.length, english.findings.length);
  assert.equal(AS_OF.slice(0, 10), "2026-11-06");
});

test("every signal has its label in both languages, and «y» becomes «e» before its own sound", () => {
  for (const signal of SIGNALS) assert.notEqual(findingsTexts.all.es.signals[signal], findingsTexts.all.en.signals[signal]);
  const { subject } = findingsTexts.all.es;
  assert.deepEqual([subject.pair("Casa", "Ibiza"), subject.pair("Casa", "Hielo"), subject.pair("Casa", "Jardín")], ["Casa e Ibiza", "Casa y Hielo", "Casa y Jardín"]);
});

test("the key layer's line counts and warns in both languages", () => {
  const layer = { areas: 1, projects: 2, people: 1, rules: 3, memories: 2, checks: [{ check: "project-idle" as const }, { check: "memory-old" as const }, { check: "memory-old" as const }] };
  assert.deepEqual(both(() => keyLayerLine(layer)), [
    'Key layer: 1 Area, 2 projects, 1 person, 3 rules, 2 memories; 1 idle project, 2 memories to confirm: say "show my key layer".',
    "Lo esencial: 1 área, 2 proyectos, 1 persona, 3 reglas, 2 memorias; 1 proyecto sin movimiento, 2 memorias por confirmar: di «muestra lo esencial».",
  ]);
  assert.deepEqual(both(() => keyLayerLine(null)), ["Key layer: couldn't be read.", "Lo esencial: no se pudo leer."]);
});

test("the question about closed tasks is asked in both languages", () => {
  const item = (n: number, state: "done" | "wont_do", agent = false): ClosedItem => ({ page_id: `c0000000-0000-4000-8000-00000000000${n}`, title: `Task ${n}`, state, status: state === "done" ? "Done" : "Won't Do", last_edited: STAMP, projects: ["prj-x"], area: null, agent, offer: null });
  const read = [item(1, "wont_do"), item(2, "wont_do"), item(3, "done", true)];
  const plan: ClosedPlan = { as_of: STAMP, start: false, bookmark: null, read, left: 0, left_out: { factory: 0, tracked_question: 0, document_asked: 0, offered: 0 }, reopened: [], gone: [], bookmark_after: { at: STAMP, passed: [] } };
  const judged = { items: [{ page_id: read[0]!.page_id, keep: "Too expensive" }, { page_id: read[1]!.page_id, why: true }, { page_id: read[2]!.page_id, keep: "The tiler is free" }] };
  assert.deepEqual(both(() => questionOf(plan, judged, [], 1).text.trimEnd().split("\n")), [[
    "3 tasks you closed have something to keep:", '  a) Task 1 (Won\'t Do): "Too expensive" → a decision on prj-x', "  b) Task 2 (Won't Do): no reason given. Why?", '  c) Task 3 (Done, by an agent): "The tiler is free"', "  Take in all, all except …, or none?",
  ], [
    "3 tareas que cerraste tienen algo que guardar:", "  a) Task 1 (Won't Do): «Too expensive» → una decisión sobre prj-x", "  b) Task 2 (Won't Do): no diste el motivo. ¿Por qué?", "  c) Task 3 (Done, por un agente): «The tiler is free»", "  ¿Las proceso todas, todas menos … o ninguna?",
  ]]);
});

function connected(): Records {
  const item = { id: "wi-1", title: "Choose the tiles", scope: "Pick one", acceptance: [{ text: "One is chosen", met_at: null, evidence: null }], status: "in_progress", approved_at: STAMP, accepted: null, claim: null, depends_on: [], progress: [{ at: STAMP, text: "Two samples ordered" }], declined: null, notion: { page: projectPage(9), title: "Choose the tiles", status: "Doing", read_at: STAMP }, publication: { state: "published", at: STAMP, error: null } };
  const workflow = { id: "wf-1", state: "connected", folder: { name: "house" }, settings: { work_type: "general", logging: "tasks_only" }, status_map: { todo: "To Do", in_progress: "Doing", waiting: "Waiting On", review: "Doing", done: "Done", dropped: "Won't Do" }, status_read: {}, outside: [], needs_you: [] };
  return { id: "wf-1", workflow, items: new Map([[item.id, item]]), artifacts: new Map(), ops: new Map(), adoption: null } as unknown as Records;
}

test("a workflow asks, sums up and records its work in both languages", () => {
  const empty = { read_at: STAMP, destination: { workflow: "Connected", work_type: "general", logging_level: "Tasks only", log_artifacts: [] }, tasks: [] } as Json;
  const told = both(() => {
    const records = connected();
    reconcile(records, empty, new Map(), NOW, false, {});
    const [head, ...summary] = summaryOf(records, NOW).markdown.split("\n");
    return { question: records.workflow.needs_you[0].question, head, at: formatAsOf(NOW), day: formatDay(new Date(STAMP)), summary, record: workRecord(records, records.items.get("wi-1")!, new Map()) };
  });
  assert.equal(told[0]!.question, '"Choose the tiles" was deleted in Notion: drop it, or create it again?');
  assert.equal(told[1]!.question, "«Choose the tiles» se borró en Notion: ¿la descarto o la creo otra vez?");
  assert.equal(told[0]!.head, "Updated 10 Dec 2026, 09:00 UTC · house · Connected");
  assert.equal(told[1]!.head, `Actualizado: ${told[1]!.at} UTC · house · Conectado`);
  assert.deepEqual(told[0]!.summary, ["1 open (1 in progress) · 0%", `Needs you: 1: ${told[0]!.question}`, ""]);
  assert.deepEqual(told[1]!.summary, ["1 abierta (1 en curso) · 0%", `Te necesita: 1: ${told[1]!.question}`, ""]);
  assert.equal(told[0]!.record, "Scope: Pick one\nAcceptance:\n- [ ] One is chosen\nProgress:\n- 9 Nov: Two samples ordered\n");
  assert.equal(told[1]!.record, `Alcance: Pick one\nCriterios de aceptación:\n- [ ] One is chosen\nAvance:\n- ${told[1]!.day}: Two samples ordered\n`);
});

test("a clean-up applied in Spanish saves its title in Spanish, and is undone after the setting changes", async (context) => {
  const root = await world(context, [note({ id: "dec-9q3t6w2y", type: "decision", title: "Old vendor shortlist", date: "2026-08-01", lifecycle: "draft", created: "2026-08-01" })]);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
  const save = () => { git("add", "-A"); git("commit", "-q", "-m", "state"); };
  const run = (...args: string[]) => brain([...args, "--brain", root, "--now", STAMP]);
  const speak = (chosen: Language | undefined) => configure(root, (config) => { config.settings = { ...config.settings, language: chosen }; });
  await speak("es");
  git("init", "-q"); git("config", "user.email", "t@example.com"); git("config", "user.name", "T"); git("config", "commit.gpgsign", "false");
  save();
  assert.equal((await run("cleanup", "plan")).stdout, "stale_draft  Archivar el borrador «Old vendor shortlist»\n");
  const applied = await run("cleanup", "apply");
  assert.equal(applied.stdout, "hecho  Archivar el borrador «Old vendor shortlist»\n");
  assert.match(git("log", "-1", "--format=%B"), /^Clean-up: Archivar el borrador «Old vendor shortlist»\n\nOp: op-[0-9a-f]{8}\nCleanup: prp-/);
  const saved = parseFrontmatter(await readText(root, `_proposals/${(await proposalFiles(root))[0]!}`)).attributes as Record<string, string>;
  await speak(undefined);
  save();
  const undone = await run("cleanup", "undo", saved.id!);
  assert.equal(undone.stdout, "Undone: Archivar el borrador «Old vendor shortlist» (1 file restored)\n");
  await speak("es");
  save();
  const again = await run("cleanup", "undo", saved.id!);
  assert.equal(again.code, 4);
  assert.match(again.stderr, /ya estaba deshecho/);
  assert.equal((await run("cleanup", "plan")).stdout, "No hay nada que limpiar.\n1 sin ofrecer (los deshiciste o los rechazaste antes)\n");
});
