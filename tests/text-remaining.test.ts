import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { parseQuestions, questionsMarkdown } from "../src/lib/audit.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { checkNotionSpace } from "../src/lib/notion-check.ts";
import { settledLines } from "../src/lib/notion-settle.ts";
import { taskLines } from "../src/lib/notion-tasks.ts";
import { pdfDocumentMarkdown } from "../src/lib/pdf-document.ts";
import { withPublishLock, withRecordsLock } from "../src/lib/records-lock.ts";
import { inLanguage, type Language, LANGUAGES } from "../src/text/language.ts";
import * as catalogs from "../src/text/remaining.ts";
import { fixtureClone, tempRepo } from "./fixture-templates.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const ENGLISH_GONE = ["Repo tasks · ${}", "${|${}\n\n}## Merged from ${}\n${|\n${}\n}"];

const ROOT = join(import.meta.dirname, "..");
const NOW = "2026-12-14T09:00:00Z";
const CARLOS = "knowledge/people/carlos-ruiz.md";
const MARIA = "knowledge/people/maria-lopez.md";
const SYNC = "mtg-8c4n2p7w";
const CONVERTED = [
  "commands/config", "commands/index", "commands/problem-report", "lib/apply", "lib/cleanup-row", "lib/kept-orphans", "lib/log-find", "lib/notion-check",
  "lib/pdf-document", "lib/proposals", "lib/records-lock", "lib/sync-snapshot", "lib/task-sends", "lib/views-write", "lib/whole-links", "lib/workflow-adopt",
];
const WITH_WORDS_ONLY = ["commands/repo", "lib/audit"];
const SAME_IN_BOTH = new Set(["noteTexts.linked.aliases", "settingsTexts.set"]);

const source = (path: string) => readFile(join(ROOT, "src", `${path}.ts`), "utf8");

async function speak(dir: string, reply: Language, space: Language = reply): Promise<void> {
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  const { language: _reply, ...settings } = config.settings ?? {};
  const { language: _space, ...notion } = config.notion ?? {};
  await writeFile(path, `${JSON.stringify({ ...config, settings: { ...settings, ...(reply === "es" ? { language: "es" } : {}) }, notion: { ...notion, ...(space === "es" ? { language: "es" } : {}) } }, null, 2)}\n`);
}

let inputs = 0;
async function run(dir: string, args: string[], input?: unknown) {
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(dir, "..", `input-${inputs++}.json`);
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  return brain([...args, ...extra, "--brain", dir, "--now", NOW, "--json"]);
}

async function done(dir: string, args: string[], input?: unknown): Promise<any> {
  const result = await run(dir, args, input);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  return result.json.data;
}

const attributesOf = async (dir: string, path: string): Promise<Record<string, unknown>> => parseFrontmatter(await readFile(join(dir, path), "utf8")).attributes;
const approve = (dir: string, proposal: string) => done(dir, ["apply"], { decisions: [{ proposal, action: "approve", note: "yes", decided_at: NOW, decided_by: "chat" }] });

test("each file of this row that says something to a person takes it from src/text and holds no text of its own", async () => {
  for (const path of CONVERTED) assert.match(await source(path), /from "\.\.\/text\/remaining\.ts"/, path);
  for (const path of WITH_WORDS_ONLY) assert.match(await source(path), /from "\.\.\/text\/words\.ts"/, path);
  for (const path of [...CONVERTED, ...WITH_WORDS_ONLY, "lib/problem-report"]) assert.doesNotMatch(await source(path), /[áéíóúñü¿¡«»]/i, path);
  assert.match(execFileSync(process.execPath, ["--experimental-strip-types", "scripts/language-check.mjs", "hardcoded"], { cwd: ROOT, encoding: "utf8" }), /^language OK/);
});

function shown(entry: unknown): string {
  if (typeof entry !== "function") return String(entry);
  return String(entry(...Array.from({ length: entry.length }, (_, index) => Object.assign([`<${index}>`], { toString: () => `<${index}>` }))));
}

function leaves(value: unknown, path: string, found: Array<[string, string]> = []): Array<[string, string]> {
  if (typeof value !== "object" || value === null) found.push([path, shown(value)]);
  else for (const [key, inside] of Object.entries(value)) leaves(inside, `${path}.${key}`, found);
  return found;
}

test("every text has its Spanish, with the same values in it", () => {
  for (const [name, catalog] of Object.entries(catalogs)) {
    const { en, es } = (catalog as typeof catalogs.noteTexts).all;
    const [english, spanish] = [leaves(en, name), leaves(es, name)];
    assert.deepEqual(spanish.map(([path]) => path), english.map(([path]) => path));
    english.forEach(([path, text], at) => {
      const translated = spanish[at]![1];
      if (!SAME_IN_BOTH.has(path)) assert.notEqual(translated, text, path);
      assert.doesNotMatch(translated, /undefined|\bNaN\b/, path);
      if (path === "checkTexts.part") return;
      const values = (written: string) => [...new Set(written.match(/<\d>/g) ?? [])].sort();
      assert.deepEqual(values(translated), values(text), path);
    });
  }
});

test("a text that counts has its singular and its plural", () => {
  const { proposal, linked, excluded } = catalogs.noteTexts.all.es;
  assert.equal(proposal.add("Acme", `1 ${linked.deciders(1)}, 2 ${linked.people(2)}`), "Acme: añadir 1 persona que decide, 2 personas");
  assert.deepEqual([1, 3].map((n) => excluded.title("Acme sync", n)), ["Limpieza de lo excluido: Acme sync: 1 elemento", "Limpieza de lo excluido: Acme sync: 3 elementos"]);
  assert.match(catalogs.documentTexts.all.es.garbled(1), /^Aquí falta 1 línea que no se pudo leer .*; el cerebro la conserva\.$/);
  assert.match(catalogs.documentTexts.all.es.garbled(2), /^Aquí faltan 2 líneas que no se pudieron leer .*; el cerebro las conserva\.$/);
  assert.deepEqual([1, 2].map((n) => catalogs.indexTexts.all.es.updated(n)), ["index.md actualizado (1 nota)\n", "index.md actualizado (2 notas)\n"]);
  assert.deepEqual([1, 2].map((n) => catalogs.checkTexts.all.es.yours(n, "x")), ["1 elemento tuyo: x", "2 elementos tuyos: x"]);
  const parts = (each: Language) => (["database", "page", "views", "sections", "view_tab"] as const).map((kind) => catalogs.checkTexts.all[each].part(kind, "x"));
  assert.deepEqual(parts("en"), ["the database x", "the page x", "the views of x", "the sections of x", "the tab of x"]);
  assert.deepEqual(parts("es"), ["la base de datos x", "la página x", "las vistas de x", "las secciones de x", "la pestaña de x"]);
});

test("before something of your Notion goes, the Spanish line says whether it holds something of yours, or couldn't be read", () => {
  const AREAS = "a1000000-0000-4000-8000-000000000001";
  const config = { modules: {}, notion: { databases: { areas: AREAS } } };
  const lines = (views: unknown) => {
    const input = { format: 1, databases: [{ id: AREAS, title: "Areas", properties: [{ id: "a", name: "Name", type: "title" }] }], pages: [{ page: "home", views, sections: [] }] };
    return inLanguage("es", () => checkNotionSpace(input, config, ["home.areas"])).lines;
  };
  const last = (views: unknown) => lines(views).at(-1);
  assert.equal(last([{ name: "My clients", tab: "Areas" }]), "Quitar home.areas: antes hay que preguntarte, porque contiene esta vista tuya: My clients");
  assert.equal(last([{ name: "My clients", tab: "Areas" }, { name: "Mine", tab: "Areas" }]), "Quitar home.areas: antes hay que preguntarte, porque contiene estas vistas tuyas: My clients, Mine");
  assert.equal(last(null), "Quitar home.areas: antes hay que preguntarte, porque no se pudo leer lo que contiene");
  assert.equal(last([]), "Quitar home.areas: no contiene nada tuyo");
  assert.ok(lines([]).includes("areas: falta Summary (clave areas.summary): quedan en pausa la publicación y la lectura de Summary"), lines([]).join("\n"));
  assert.ok(lines(null).some((line) => line.startsWith("Sin comprobar: ") && line.includes("las vistas de home")), lines(null).join("\n"));
});

const QUESTIONS = { job: "Plan the launch", questions: [{ question: "Which provider?", answer: "Supabase", note: "dec-7k2m9q4x" }, { question: "Who develops it?", answer: "Carlos Ruiz", note: "per-9t2c6m4a" }] };
const WRITTEN_BEFORE = [
  "# Test questions", "", "For: Plan the launch. Written on 2026-12-14 by \"Audit my knowledge\"; the next audit asks them again.", "",
  "## 1. Which provider?", "", "- Answer: Supabase", "- Note: dec-7k2m9q4x", "", "## 2. Who develops it?", "", "- Answer: Carlos Ruiz", "- Note: per-9t2c6m4a", "",
].join("\n");

test("the test questions of either language, and those written before this release, are read with the setting at the other", () => {
  assert.equal(questionsMarkdown(QUESTIONS, "2026-12-14"), WRITTEN_BEFORE);
  const spanish = inLanguage("es", () => questionsMarkdown(QUESTIONS, "2026-12-14"));
  assert.match(spanish, /^# Preguntas de prueba\n\nPara: Plan the launch\. Escritas el 2026-12-14 con «Audita mi conocimiento»;/);
  assert.match(spanish, /\n- Respuesta: Supabase\n- Nota: dec-7k2m9q4x\n/);
  const wanted = { job: QUESTIONS.job, written: "2026-12-14", questions: QUESTIONS.questions.map((entry, at) => ({ n: at + 1, ...entry })) };
  for (const setting of LANGUAGES) for (const text of [WRITTEN_BEFORE, spanish, spanish.replaceAll("\n", "\r\n")]) assert.deepEqual(inLanguage(setting, () => parseQuestions(text)), wanted, setting);
  assert.throws(() => parseQuestions(spanish.replace("- Respuesta:", "- Contestación:")), { code: "TEST_QUESTIONS_UNREADABLE" });
});

const split = (hub_body = "Developer at Acme.") => ({
  kind: "split_note", title: "Split Carlos Ruiz", target: "per-9t2c6m4a", hub_body,
  split_into: [{ id: "ref-6w2m8k4q", type: "reference", title: "Auth migration plan", frontmatter: { summary: "The plan to move Acme's auth.", origin: "learned", sources: [SYNC] }, body: "Carlos owns the plan ([Carlos Ruiz](../people/carlos-ruiz.md))." }],
  why: "The note covers a person and a plan.", source: "agent:brain-reflect/20261214T090000Z", passages: [SYNC],
});

test("a note is split under the heading of your language, and a note split in either language can't be handed in with its list", async (context) => {
  for (const [written, heading] of [["en", "## Split into"], ["es", "## Dividida en"]] as const) {
    const dir = await fixtureCopy(context);
    await speak(dir, written);
    const { created } = await done(dir, ["proposal", "new"], { proposals: [split()] });
    await approve(dir, created[0].id);
    const { body } = parseFrontmatter(await readFile(join(dir, CARLOS), "utf8"));
    assert.ok(body.includes(`${heading}\n\n- [Auth migration plan](../references/auth-migration-plan.md)`), body);
    for (const setting of LANGUAGES) {
      await speak(dir, setting);
      const refused = await run(dir, ["proposal", "new"], { proposals: [{ ...split(body), split_into: [{ ...split().split_into[0], id: "ref-8p3r7t2v", title: "Another" }] }] });
      assert.equal(refused.json.error.code, "INPUT_INVALID", `${written} read in ${setting}`);
      assert.deepEqual(refused.json.error.details[0], { pointer: "/proposals/0/hub_body", message: `holds "${heading}": the CLI writes that list` });
      assert.deepEqual((await run(dir, ["lint"])).json.data.issues.filter((issue: { severity: string }) => issue.severity === "error"), []);
    }
  }
});

test("a merge names the merged note in your language, and in English byte for byte", async (context) => {
  for (const [reply, heading] of [["en", "Merged from"], ["es", "Texto fusionado de"]] as const) {
    const dir = await fixtureCopy(context);
    await speak(dir, reply, reply === "en" ? "es" : "en");
    const kept = parseFrontmatter(await readFile(join(dir, MARIA), "utf8")).body.replace(/\s+$/, "");
    const { created } = await done(dir, ["proposal", "new"], { proposals: [{ kind: "merge", title: "Merge Carlos into María", target: "per-9t2c6m4a", merge_into: "per-3h8w2n6c", why: "One person.", source: SYNC, passages: [SYNC] }] });
    await approve(dir, created[0].id);
    const { body } = parseFrontmatter(await readFile(join(dir, MARIA), "utf8"));
    assert.ok(body.includes(`\n\n## ${heading} Carlos Ruiz\n\n`), body);
    assert.ok(body.trim().startsWith(kept.trim().split("\n")[0]!));
  }
});

test("a proposal's reason and grouped title are in your language", async (context) => {
  const dir = await fixtureCopy(context);
  await speak(dir, "es");
  const link = (field: string, after: string) => ({ kind: "add_link", title: "x", target: "con-1s6t8e2b", field, after, why: "Said.", source: SYNC, passages: [SYNC] });
  const grouped = await done(dir, ["proposal", "new"], { proposals: [link("aliases", "RLS policies"), link("projects", "prj-9x4t1b7e")] });
  assert.match(String((await attributesOf(dir, grouped.created[0].path)).title), /: añadir 1 proyecto \(.+\), 1 alias \(RLS policies\)$/);
  const review = await done(dir, ["proposal", "new"], { proposals: [{ kind: "review_notes", source: SYNC, notes: ["dec-7k2m9q4x"], note_passages: { "dec-7k2m9q4x": [SYNC] } }] });
  assert.equal((await attributesOf(dir, review.created[0].path)).why, "Lo que llegó de Acme sync");
  const backlog = await done(dir, ["proposal", "backlog"]);
  for (const row of backlog.created) assert.match(String((await attributesOf(dir, row.path)).why), /^Notas de .+ que esperan tu revisión$/);
});

async function linkedBrain(context: TestContext): Promise<string> {
  const dir = await fixtureClone(context);
  const repo = await tempRepo(context);
  const kit = {
    kit_version: 1, name: "acme-api", placement: { area: "area-2m7c4h8n", projects: ["prj-9x4t1b7e"] }, knowledge: { patterns: ["docs/**"], never_read: [".env*"] },
    tasks: { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "checklist" } }, methodology: { summary: "Small PRs.", files: ["AGENTS.md"] },
  };
  await repo.commit("2026-11-01T10:00:00Z", { "docs/a.md": "# A\n", "TASKS.md": "- [ ] First\n", "AGENTS.md": "# Agents\n", "brain-kit.json": `${JSON.stringify(kit, null, 2)}\n` });
  await done(dir, ["repo", "add", "acme-api", "--path", repo.root, "--kit"]);
  return dir;
}

test("a repo's tasks in Notion follow the space's language, and what you are shown follows yours", async (context) => {
  const dir = await linkedBrain(context);
  const HEADING = { en: "Repo tasks · acme-api", es: "Tareas del repo · acme-api" };
  const FIRST = { en: /^As of /, es: /^Datos del / };
  for (const reply of LANGUAGES) for (const space of LANGUAGES) {
    await speak(dir, reply, space);
    const { toggle } = await done(dir, ["repo", "tasks", "acme-api"]);
    assert.equal(toggle.heading, HEADING[space], `${reply}, ${space}`);
    assert.match(toggle.markdown, FIRST[space]);
    const printed = await brain(["repo", "tasks", "acme-api", "--brain", dir, "--now", NOW]);
    const [heading, first] = printed.stdout.split("\n");
    assert.equal(heading, HEADING[reply]);
    assert.match(first!, FIRST[reply]);
  }
});

test("a Document's own lines follow the language it is given, your language when none is", () => {
  const text = "Budget\n";
  const spanish = catalogs.documentTexts.all.es.no_tables;
  assert.ok(pdfDocumentMarkdown(text, "markitdown 0.1.8", "", "es").startsWith(`${spanish}\n`));
  assert.ok(inLanguage("es", () => pdfDocumentMarkdown(text, "markitdown 0.1.8")).startsWith(`${spanish}\n`));
  assert.ok(inLanguage("es", () => pdfDocumentMarkdown(text, "markitdown 0.1.8", "", "en")).startsWith("> Converted by MarkItDown, which doesn't keep a PDF's tables"));
});

test("what config, index and problem-report print is in your language, and the report for the project stays English", async (context) => {
  const dir = await realpath(await fixtureClone(context));
  await speak(dir, "es");
  const say = async (...args: string[]) => brain([...args, "--brain", dir, "--now", NOW]);
  assert.match((await say("config", "set", "settings.publish", '"ask"')).stdout, /^settings\.publish: .* → "?ask"?\n/);
  assert.match((await say("config", "unset", "settings.publish")).stdout, /^settings\.publish: "?ask"? → quitado\n/);
  assert.match((await say("config", "unset", "settings.publish")).stdout, /^settings\.publish: ya no estaba\n/);
  assert.match((await say("index")).stdout, /^index\.md (actualizado \(\d+ notas\)|ya estaba al día)\n/);
  assert.match((await say("index", "--check")).stdout, /^index\.md está al día\n/);
  const folder = await mkdtemp(join(tmpdir(), "text-remaining-"));
  context.after(() => rm(folder, { recursive: true, force: true, maxRetries: 10 }));
  await mkdir(folder, { recursive: true });
  const [clean, not] = [join(folder, "clean.txt"), join(folder, "not.txt")];
  await writeFile(clean, "Setup report\nstep prerequisites: done\n");
  await writeFile(not, "Setup report\nmail x@example.invalid\n");
  assert.equal((await say("problem-report", "--check", clean)).stdout, "No se encontró nada privado.\n");
  assert.match((await say("problem-report", "--check", not)).stderr, /El texto todavía contiene algo privado, así que no se ofrece enviarlo: línea 2 \(correo\)/);
  const reported = async (chosen: Language) => {
    const its = await realpath(await fixtureClone(context));
    await speak(its, chosen);
    await done(its, ["views"]);
    return done(its, ["problem-report", "--agent", "claude", "--code", "INPUT_INVALID"]);
  };
  const [{ text, title }, english] = [await reported("es"), await reported("en")];
  assert.match(text, / · views stale 0 · /);
  assert.match(text, /^Ultimate Brain problem report\n/);
  assert.equal(text, english.text);
  assert.equal(title, english.title);
});

test("two runs that meet are told so in your language", async (context) => {
  const dir = await fixtureCopy(context);
  const met = (language: Language, hold: typeof withPublishLock) => inLanguage(language, () => hold(dir, async () => hold(dir, async () => "both ran").catch((error: Error) => error.message)));
  const records: typeof withPublishLock = (root, work) => withRecordsLock(root, "sends", work);
  assert.equal(await met("en", withPublishLock), "Another brain sync publish is writing to Notion: run the command again once it ends");
  assert.equal(await met("es", withPublishLock), "Otro brain sync publish está escribiendo en Notion: ejecuta el comando otra vez cuando termine");
  assert.equal(await met("es", records), "Otro comando del cerebro está escribiendo sends: ejecuta el comando otra vez");
});

test("what a read or a publication left unsure, and a task's Scope still to write, are told in Spanish", async (context) => {
  const settled = settledLinesIn("es");
  assert.equal(settled, "per-3h8w2n6c: una escritura sin confirmar queda para la próxima ejecución (no se pudo leer Notion)\n");
  assert.match(settledLinesIn("en"), /^per-3h8w2n6c: a write not confirmed is left for the next run/);
  const reply = { settled: [], items: [], records: [], warnings: [], bodies: [{ write: "w-1", key: "k", note: SYNC, page_id: "p" }] };
  assert.equal(inLanguage("es", () => taskLines(reply)), `${SYNC}: falta escribir en una sesión el Alcance de una tarea creada en Notion (después, brain sync sends --body-written w-1)\n`);
  assert.equal(taskLines(reply), `${SYNC}: the Scope of a task made in Notion waits to be written in a session (brain sync sends --body-written w-1 once it is)\n`);
  const dir = await fixtureCopy(context);
  await speak(dir, "es");
  const refused = await run(dir, ["sync", "pull", "--output", join(dir, "..", "pulled")]);
  assert.equal(refused.json.error.code, "NOTION_TOKEN_NOT_IN_USE");
  assert.match(refused.json.error.message, /^Este cerebro no tiene guardado un token de Notion, así que el programa no lee Notion: /);
});

function settledLinesIn(each: Language): string {
  return inLanguage(each, () => settledLines([{ write: "w-1", id: "per-3h8w2n6c", result: "left", reason: "NOT_READ" }]));
}

test("brain-repos names a Project page's first two toggles as the space does, in both languages", async () => {
  const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const { pages } = JSON.parse(await read("notion/manifest.json")) as { pages: { kind: string; database?: string; sections?: { labels: Record<Language, string> }[] }[] };
  const [brief, decisions] = pages.find(({ kind, database }) => kind === "template" && database === "projects")!.sections!.map(({ labels }) => labels);
  const skill = await read("brain/brain-repos/SKILL.md");
  assert.ok(skill.includes(`first append empty "${brief!.en}" and "${decisions!.en}" toggle headings ("${brief!.es}" and "${decisions!.es}" when`));
});
