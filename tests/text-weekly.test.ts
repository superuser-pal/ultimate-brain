import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { area, areaRow, findings, note, project, projectRow, snapshot, task, world } from "./assistant-world.ts";
import { brain } from "./pull-fixture.ts";
import { bodies, configure, readText, runWeek, withDatabases, type Week } from "./weekly-world.ts";
import { runProblemLine } from "../src/lib/run-slot.ts";
import { movedBody, wordCount, writtenIn } from "../src/lib/weekly-record.ts";
import { inLanguage, LANGUAGES } from "../src/text/language.ts";
import { assistantTexts, pageTexts, weeklyTexts } from "../src/text/weekly.ts";
import { WEEKLY, WEEKLY_LABELS } from "../src/text/words.ts";

type Json = Record<string, any>;
type Setting = "en" | "es";

const ENGLISH_GONE = [
  "- ${} still New since ${}.",
  "- ${} with no Area still waiting for Ready since ${}.",
  "${} · [Show the change]()",
  "${} · ${}${} · [Show the change](${})",
  "Partial: ${} check${|s} not done (budget); they come first next week.",
];

const ROOT = join(import.meta.dirname, "..");
const NOW = "2026-11-09T08:00:00Z";
const LATER = "2026-11-09T10:00:00Z";
const READ = "2026-11-10T07:30:00Z";
const NEXT = "2026-11-16T08:00:00Z";
const HEALTH = "area-2m7c4h8n";
const PINE = "prj-9x4t1b7e";
const LENA = "per-3h8w2n6c";
const TASK = "c0000000-0000-4000-8000-000000000051";
const PAGE = "6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f";
const INBOX = "a1000000-0000-4000-8000-00000000000c";
const REPORT = "reports/2026-11-09-weekly-review.md";
const P = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const M = (n: number) => `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const setReplies = (root: string, language: Setting) => configure(root, (config) => { config.settings = { ...config.settings, language }; });

async function made(context: TestContext, replies: Setting, space: Setting, extra: ReturnType<typeof note>[] = []): Promise<string> {
  const root = await world(context, [
    area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }),
    project(PINE, "Pinecrest signage", HEALTH, { notion: P(1) }),
    note({ id: LENA, type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] }),
    note({ id: "dec-2p9f6h1r", type: "decision", title: "Launch in March", created: "2026-11-04", date: "2026-11-04" }),
    note({ id: "que-8d2k4m6p", type: "question", title: "Will Acme sign by 12 Nov?", path: "knowledge/questions/que-8d2k4m6p.md", kind: "question", task: TASK }),
    ...extra,
  ]);
  await bodies(root, {});
  await configure(root, (config) => {
    withDatabases(config);
    config.notion.databases.inbox = INBOX;
    config.settings = { ...config.settings, publish: "auto", cleanup: { auto: "off" } };
    if (space === "es") config.notion.language = "es";
    if (replies === "es") config.settings.language = "es";
  });
  return root;
}

const rows = (space: Setting, asOf = NOW): Json => {
  const word = (english: string, spanish: string) => (space === "es" ? spanish : english);
  return {
    ...snapshot({
      as_of: asOf, areas: [areaRow(1, HEALTH, "Health")],
      projects: [projectRow(1, PINE, "Pinecrest signage", { status: word("Active", "Activo"), last_edited: "2026-09-01T09:00:00Z" })],
      tasks: [task(51, "Will Acme sign by 12 Nov?", { status: word("To Do", "Por hacer"), due: "2026-11-12", kind: word("Question", "Pregunta"), check: "ask Sam" } as never)],
    }),
    inbox_captures: [{ page_id: M(1), brain_status: word("New", "Nuevo"), created: "2026-10-20T09:00:00Z" }],
    meetings_to_review: [{ page_id: M(5), title: "Kickoff", date: "2026-10-28", areas: [] }],
  };
};


const input = async (root: string, value: unknown): Promise<string> => {
  const path = join(dirname(root), "input.json");
  await writeFile(path, JSON.stringify(value));
  return path;
};
const command = async (root: string, args: string[], now = NOW) => brain([...args, "--brain", root, "--now", now, "--json"]);

const REAL = {
  en: { in_short: "One decision this week.", highlights: ["- **Decided:** Launch in March ([Launch in March](../knowledge/decisions/dec-2p9f6h1r.md), 4 Nov)."], focus_first: ["1. Pinecrest signage: nothing done since January."] },
  es: { in_short: "Una decisión esta semana.", highlights: ["- **Decidido:** Lanzar en marzo ([Launch in March](../knowledge/decisions/dec-2p9f6h1r.md), 4 nov)."], focus_first: ["1. Pinecrest signage: nada hecho desde enero."] },
};
const weekOf = async (root: string, replies: Setting, space: Setting, now = NOW): Promise<Week> => {
  const week = await runWeek(root, rows(space, now), now, { publish: true, prose: () => REAL[replies] });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  return week;
};
const render = async (root: string, id: string, now = NOW, items?: Json[]) => {
  const state = items === undefined ? [] : ["--row-state", await input(root, { page: PAGE, items })];
  const run = await command(root, ["sync", "render", "--ids", id, ...state], now);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data;
};
const publish = async (root: string, id: string, now = NOW): Promise<Json> => {
  const item = (await render(root, id, now)).items[0];
  const recorded = await command(root, ["sync", "record", "--input", await input(root, { records: [{ id, notion: PAGE, synced_at: now, published: item.published }] })], now);
  assert.equal(recorded.code, 0, recorded.stdout);
  return item;
};
const lineOf = (text: string, label: string): string => text.split("\n").find((line) => new RegExp(`^- \\[[ x]\\] ${label} · `).test(line)) ?? "";

const REPLIES = {
  en: { title: "Weekly review · 9–15 Nov 2026", row: "Week of 9 Nov 2026", headings: ["Your week", "Clean-up"], bold: ["In short:", "Highlights", "Actions", "Focus first", "Waiting for you:", "Loose ends", "For you to tick", "Needs a place"], note: "\tYour note:", show: "Show the change", status: (value: string) => `Set Pinecrest signage ${value} (`, ends: (from: string, to: string) => [`- 1 Inbox capture still ${from} since 20 Oct.`, `- 1 meeting with no Area still waiting for ${to} since 28 Oct.`] },
  es: { title: "Revisión semanal · 9–15 nov 2026", row: "Semana del 9 nov 2026", headings: ["Tu semana", "Limpieza"], bold: ["En pocas palabras:", "Lo más importante", "Acciones", "Empieza por esto", "Te espera a ti:", "Cabos sueltos", "Para que marques", "Por organizar"], note: "\tTu nota:", show: "Ver el cambio", status: (value: string) => `Cambiar el estado de Pinecrest signage a ${value} (`, ends: (from: string, to: string) => [`- 1 captura sigue en ${from} desde el 20 oct.`, `- 1 reunión sin área sigue sin pasar a ${to} desde el 28 oct.`] },
};
const SPACE = {
  en: { properties: ["Brain ID", "Brain Status", "Kind", "Name"], values: ["New", "Weekly"], hold: "On Hold", from: "New", to: "Ready" },
  es: { properties: ["Estado del cerebro", "ID del cerebro", "Nombre", "Tipo"], values: ["Nuevo", "Semanal"], hold: "En pausa", from: "Nuevo", to: "Listo" },
};

for (const replies of ["en", "es"] as const) for (const space of ["en", "es"] as const) {
  test(`replies in ${replies}, Notion in ${space}: the row is written in the reply language and names Notion's fields and options as the space does`, async (context) => {
    const root = await made(context, replies, space);
    const id = (await weekOf(root, replies, space)).record!.json.data.id;
    const text = await readText(root, REPORT);
    const mine = REPLIES[replies];
    const names = SPACE[space];
    assert.match(text, new RegExp(`^title: ${mine.title}$`, "m"));
    assert.deepEqual([...text.matchAll(/^## (.+)$/gm)].map((found) => found[1]), mine.headings);
    assert.deepEqual([...text.matchAll(/^\*\*([^*]+)\*\*/gm)].map((found) => found[1]), mine.bold);
    assert.ok(lineOf(text, "A2").includes(mine.status(names.hold)), lineOf(text, "A2"));
    for (const line of mine.ends(names.from, names.to)) assert.ok(text.includes(`${line}\n`), `${line}\n${text}`);
    assert.ok(lineOf(text, "C1").includes(`[${mine.show}](../_proposals/`), lineOf(text, "C1"));
    assert.ok(text.split("## ")[2]!.split("\n").every((line) => line.length <= 200));
    assert.ok(wordCount(text.split("## ")[1]!) <= 450);

    const item = (await render(root, id)).items[0];
    assert.deepEqual(Object.keys(item.properties).sort(), names.properties);
    const values = Object.values(item.properties as Record<string, Json>);
    assert.deepEqual(values.filter((entry) => entry.type === "select").map((entry) => entry.value).sort(), names.values);
    assert.equal(values.find((entry) => entry.type === "title")!.value, mine.row);
    assert.equal(item.body.split("\n").filter((line: string) => line === mine.note).length, 3, item.body);
    assert.ok(item.body.includes(`<summary>${mine.show}</summary>`));
    const other = REPLIES[replies === "en" ? "es" : "en"];
    for (const word of [...other.headings, ...other.bold, other.show, other.note.trim()]) assert.equal(item.body.includes(word), false, word);
  });
}

test("no Clean-up line passes 200 characters in either language when the titles are long", async (context) => {
  const long = note({ id: "mtg-4k7m2p9x", type: "meeting", title: `Harbor ${"with a very long name that never ends ".repeat(6)}`.trim(), created: "2026-11-05", date: "2026-11-05", projects: [PINE] });
  for (const replies of LANGUAGES) {
    const root = await made(context, replies, "en", [long]);
    await weekOf(root, replies, "en");
    const text = await readText(root, REPORT);
    const lines = text.split("\n").filter((line) => /^- \[[ x]\] [ACU]\d/.test(line)).map((line) => line.replace(/\]\([^)]*\)/g, "]()"));
    const advised = lines.filter((line) => line.includes(replies === "es" ? "recomendado: sí" : "recommended: yes"));
    assert.ok(advised.some((line) => line.includes("Harbor") && line.includes("…") && line.length > 195), text);
    for (const line of lines) assert.ok(line.length <= 200, `${line.length}: ${line}`);
  }
});

test("the schema takes the labels and the fixed lines of the catalog, and no others", () => {
  const items = JSON.parse(readFileSync(join(ROOT, "spec/schemas/weekly.schema.json"), "utf8")).$defs.recordInput.properties;
  const either = (key: "nothing_new" | "no_problem") => LANGUAGES.map((language) => weeklyTexts.all[language][key].slice(2, -1)).join("|");
  const labels = LANGUAGES.flatMap((language) => Object.values(WEEKLY_LABELS).map((label) => label[language])).join("|");
  assert.equal(items.highlights.items.pattern, `^- \\*\\*(${labels}):\\*\\* [^\\n]+$|^- (${either("nothing_new")})\\.$`);
  assert.equal(items.focus_first.items.pattern, `^[1-3]\\. [^\\n]+$|^- (${either("no_problem")})\\.$`);
});

test("a Pregunta due this week reaches the row, and the same week in either space gives the same row but for Notion's own names", async (context) => {
  const texts: string[] = [];
  for (const space of ["en", "es"] as const) {
    const root = await made(context, "en", space);
    const week = await weekOf(root, "en", space);
    const first = week.select!.json.data.items[0];
    assert.deepEqual([first.category, first.expectation], ["expectation", { question: "que-8d2k4m6p", task: TASK, due: "2026-11-12", check: "ask Sam" }]);
    const text = await readText(root, REPORT);
    assert.match(lineOf(text, "A1"), /Did this happen by 12 Nov\? \[Will Acme sign by 12 Nov\?\]/);
    texts.push(text.replace(/^id: .*$/m, ""));
  }
  const [english, spanish] = texts as [string, string];
  assert.equal(spanish.replace("signage En pausa", "signage On Hold").replace("still Nuevo since", "still New since").replace("waiting for Listo since", "waiting for Ready since"), english);
});

for (const [written, now] of [["es", "en"], ["en", "es"]] as const) {
  test(`a row written in ${written}, ticked and with a note, is applied with the replies in ${now}, and keeps its language`, async (context) => {
    const root = await made(context, written, written);
    const id = (await weekOf(root, written, written)).record!.json.data.id;
    const first = await publish(root, id);
    await setReplies(root, now);
    assert.deepEqual((await command(root, ["sync", "render", "--changed"], READ)).json.data.items.filter((item: Json) => item.id === id), [], "a change of language alone sends nothing");

    const note = written === "es" ? "todavía no" : "not yet";
    const items = [{ label: "A1", ticked: false, note }, { label: "A2", ticked: false, note }, { label: "C1", ticked: true, note: "" }];
    const mine = REPLIES[written];
    const read = await command(root, ["cleanup", "ticks", "--attended", "--input", await input(root, { week: "2026-W46", page: PAGE, read_at: READ, items })], READ);
    assert.equal(read.code, 0, read.stdout);
    const results = Object.fromEntries(read.json.data.results.map((entry: Json) => [entry.label, entry]));
    assert.equal(results.C1.result, "applied");
    assert.deepEqual([results.A2.result, results.A2.note], ["ask", note], "a note is asked about, never taken as a yes");
    assert.notEqual(results.A1.result, "applied");
    assert.match(await readText(root, `knowledge/people/${LENA}.md`), /^aliases:(?: \[Lena\]|\n {2}- Lena)$/m);
    assert.match(await readText(root, `knowledge/people/${LENA}.md`), /Lena/);
    assert.equal(writtenIn(await readText(root, REPORT)), written);
    assert.ok(first.body.includes(`## ${mine.headings[1]}`));
  });
}

test("a rerun of the week after a change of language writes the row, its title and its name again in the new one, with the tick kept", async (context) => {
  const root = await made(context, "es", "es");
  const id = (await weekOf(root, "es", "es")).record!.json.data.id;
  await publish(root, id);
  const before = lineOf(await readText(root, REPORT), "C1").match(/_proposals\/[^)]+/)![0];
  await setReplies(root, "en");
  await writeFile(join(root, "knowledge/decisions/dec-6r2w8k4m.md"), "---\nid: dec-6r2w8k4m\ntype: decision\ntitle: Move the demo to Friday\nsummary: Synthetic.\nlifecycle: reviewed\ndate: 2026-11-09\ncreated: 2026-11-09\nupdated: 2026-11-09\n---\n");
  const again = await weekOf(root, "en", "es", LATER);
  assert.equal(again.record!.json.data.id, id, "one report for the week");
  const text = await readText(root, REPORT);
  assert.match(text, /^title: Weekly review · 9–15 Nov 2026$/m);
  assert.deepEqual([...text.matchAll(/^## (.+)$/gm)].map((found) => found[1]), REPLIES.en.headings);
  assert.ok(lineOf(text, "C1").includes(before), "the label keeps its item");
  const item = (await render(root, id, LATER, [{ label: "C1", ticked: true, note: "vale" }])).items[0];
  assert.match(item.body, /^- \[x\] C1 · /m);
  assert.match(item.body, /^\tYour note: vale$/m);
  assert.equal(item.properties.Nombre?.value ?? "Week of 9 Nov 2026", "Week of 9 Nov 2026");
});

test("highlights are taken with either language's labels and months, never a mix, and in their order", async (context) => {
  const link = "[Launch in March](../knowledge/decisions/dec-2p9f6h1r.md)";
  const line = (label: string, month: string) => `- **${label}:** Lanzar (${link}, 4 ${month}).`;
  const attempt = async (root: string, highlights: string[], focus_first: string[]) => (await runWeek(root, rows("en"), NOW, { prose: () => ({ in_short: "Lanzar.", highlights, focus_first }) })).record!.json;
  for (const language of LANGUAGES) for (const good of [Object.values(WEEKLY_LABELS).map((label) => line(label[language], language === "es" ? "nov" : "Nov")), [weeklyTexts.all[language].nothing_new]]) {
    const run = await attempt(await made(context, "es", "en"), good, [weeklyTexts.all[language].no_problem]);
    assert.equal(run.ok, true, JSON.stringify(run.error));
  }
  const root = await made(context, "es", "en");
  const refused = async (highlights: string[]) => { const run = await attempt(root, highlights, REAL.es.focus_first); assert.equal(run.ok, false); return run.error.message; };
  assert.match(await refused([line("Decidido", "nov"), line("Next", "nov")]), /another language/);
  assert.match(await refused([line("Siguiente", "nov"), line("Decidido", "nov")]), /Decidido comes after Siguiente/);
  assert.match(await refused([line("Resuelto", "nov")]), /must match pattern/);
  assert.match(await refused([line("Decidido", "").replace(", 4 ", "")]), /carries no date/);
});

test("the items that move to the next week leave their line in the earlier report's own language", async (context) => {
  for (const [written, now, line] of [
    ["es", "en", "Pasó a la semana del 16 nov 2026: 1 acción y 1 elemento de limpieza."],
    ["en", "es", "Moved to Week of 16 Nov 2026: 1 action and 1 clean-up item."],
  ] as const) {
    const root = await made(context, written, "en");
    await weekOf(root, written, "en");
    const body = await readText(root, REPORT);
    const moved = inLanguage(now, () => movedBody(body, new Set(["A1", "A2", "C1"]), "2026-W47", 1, 1));
    assert.ok(moved.split("\n").includes(line), moved);
    assert.equal(/^- \[ \] [AC]\d/m.test(moved), false);
    for (const heading of [REPLIES[written].bold[2], REPLIES[written].bold[6]]) assert.equal(moved.includes(`**${heading}**`), false, `${heading} has nothing left under it`);
  }
  const root = await made(context, "es", "en");
  const id = (await weekOf(root, "es", "en")).record!.json.data.id;
  await publish(root, id);
  await setReplies(root, "en");
  const next = { ...rows("en", NEXT), weekly_rows: [{ page: PAGE, week: "2026-W46", brain_status: "New" }] };
  const week = await runWeek(root, next, NEXT, { publish: true, prose: () => ({ ...REAL.en, highlights: ["- Nothing new this week."] }) });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  assert.match(await readText(root, REPORT), /^Pasó a la semana del 16 nov 2026: /m);
  assert.match(await readText(root, "reports/2026-11-16-weekly-review.md"), /^## Clean-up$/m);
});

test("one and many, and what a line says when Notion or a run failed, in Spanish", () => {
  inLanguage("es", () => {
    const say = weeklyTexts();
    assert.equal(runProblemLine([1, 2, 3, 4, 5].map((n) => ({ key: `run-problem:${n}`, message: `Falló ${n}.` }))), "Ejecuciones programadas: falló 1; falló 2; falló 3; y 2 más.");
    assert.equal(say.header.line("9 nov 2026", say.header.first, false), "Semana del 9 nov 2026 · primera revisión, últimos 7 días · Notion sin leer: solo el cerebro");
    assert.deepEqual([1, 2].map((n) => say.header.covered(n, n, n)), ["Incluye 1 cambio de 1 reunión y 1 fuente.", "Incluye 2 cambios de 2 reuniones y 2 fuentes."]);
    assert.deepEqual([1, 2].map((n) => say.week.waiting(n, "")), [1, 2].map((n) => `**Te espera a ti:** ${n === 1 ? "1 decisión espera" : "2 decisiones esperan"} en la sesión: di *qué necesita mi decisión* en Claude Code o Codex.`));
    assert.equal(say.ask.and(["Lena", "Irene"]), "Lena e Irene");
    assert.equal(say.ask.and(["Lena", "Hielo"]), "Lena y Hielo");
    const review = assistantTexts();
    assert.equal(review.missing(1, 0), " 1 proyecto aún no está en el cerebro: sincroniza.");
    assert.equal(review.missing(1, 2), " 1 proyecto y 2 áreas aún no están en el cerebro: sincroniza.");
    assert.equal(review.not_mapped("due", ["Atrasado"]), "Las tareas no tienen una fecha límite asignada: no se revisaron Atrasado.");
    assert.equal(pageTexts().digest("Email", "Ana", "4 nov", 1, null), "*Correo · Ana · 4 nov · 1 palabra*");
  });
});

test("the assistant's report names what it didn't check in the reply language", async (context) => {
  const lines = {
    en: "Notion read live: 1 task, 1 project, 1 area. Tasks has no due mapped: overdue tasks not checked.",
    es: "Notion leído ahora: 1 tarea, 1 proyecto, 1 área. Las tareas no tienen una fecha límite asignada: no se revisaron tareas atrasadas.",
  };
  for (const replies of LANGUAGES) {
    const root = await made(context, replies, "en");
    await configure(root, (config) => { config.notion.tasks.properties = { ...config.notion.tasks.properties, due: "" }; });
    const run = await findings(root, rows("en"));
    assert.equal(run.code, 0, run.stdout);
    assert.deepEqual(run.json.data.skipped_signals, [{ signal: "task_overdue", reason: "NOT_MAPPED", property: "due" }]);
    assert.equal(run.json.data.report.split("\n")[1], lines[replies]);
  }
});

test("the files that write the weekly review take their texts from the catalog and hold none of their own", () => {
  const files = ["weekly-record", "weekly-additions", "weekly-select", "weekly-corrections", "weekly-plan", "sync", "assistant-report", "run-slot"].map((name) => `src/lib/${name}.ts`);
  for (const path of [...files, "src/commands/weekly.ts"]) assert.match(readFileSync(join(ROOT, path), "utf8"), /from "\.\.\/text\/weekly\.ts"/, path);
  const run = (mode: string) => execFileSync(process.execPath, ["--experimental-strip-types", "scripts/language-check.mjs", mode], { cwd: ROOT, encoding: "utf8" });
  assert.match(run("hardcoded"), /^language OK/);
  assert.equal(ENGLISH_GONE.length, 5);
});

test("the run says how to decide a row that holds only Actions, or only clean-up items (CC-702)", () => {
  const skill = readFileSync(join(ROOT, "brain/brain-weekly-review/SKILL.md"), "utf8");
  assert.match(skill, /when the row has an Action or clean-up item: `To decide: tick what you agree with in the row,/);
});

test("no skill names the note line in one language only, and the note is what follows its first colon", () => {
  const skills = join(ROOT, "brain");
  const files = readdirSync(skills, { recursive: true, encoding: "utf8" }).map((file) => file.replaceAll("\\", "/")).filter((file) => file.endsWith(".md") && !/^brain-howto\/references\//.test(file));
  const naming = files.filter((file) => readFileSync(join(skills, file), "utf8").includes(`${WEEKLY.your_note.en}:`));
  for (const file of ["brain-weekly-review/SKILL.md", "brain-weekly-review/references/row.md", "brain-catch-up/SKILL.md", "brain-catch-up/references/weekly-ticks.md", "brain-catch-up/references/unattended.md"]) assert.ok(naming.includes(file), file);
  assert.deepEqual(naming.filter((file) => !readFileSync(join(skills, file), "utf8").includes(`${WEEKLY.your_note.es}:`)), []);
  assert.match(readFileSync(join(skills, "brain-weekly-review/references/row.md"), "utf8"), /`note`: whatever follows the \*\*first colon\*\* of the note line/);
});
