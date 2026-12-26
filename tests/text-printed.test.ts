import assert from "node:assert/strict";
import { appendFile, mkdir, readFile, realpath, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { OUTCOMES } from "../src/lib/inputs-ledger.ts";
import { minutesCheckText } from "../src/lib/minutes-check.ts";
import { decisionLine, decisionPrintedTexts, inputsPrintedTexts, proposalPrintedTexts, sourcePrintedTexts, writePrintedTexts } from "../src/text/findings.ts";
import { inLanguage, LANGUAGES, type Language } from "../src/text/language.ts";
import { minutesTexts } from "../src/text/minutes.ts";
import { printedTexts } from "../src/text/printed.ts";
import { areaPrintedTexts } from "../src/text/written.ts";
import { agreeAllNotes, brain, fixtureCopy } from "./helpers.ts";

const ENGLISH_GONE = ["skipped notes[${}]: ${}\n", "skipped proposals[${}]: ${}${| (${})}\n"];
const ROOT = join(import.meta.dirname, "..");
const FILES = [
  ...["area", "audit", "inputs", "apply", "mine", "note", "proposal", "query", "recall", "reflect", "source", "views", "lint", "minutes"].map((name) => `src/commands/${name}.ts`),
  "src/lib/minutes-check.ts",
];
const NOW = "2026-12-14T09:00:00Z";
const AREA = "area-2m7c4h8n";
const PAGE = "c5000000-0000-4000-8000-000000000001";
const TRANSCRIPT = "The plan is public.\n\nThe launch is in May.";

test("no file whose printed lines moved holds a text of its own", async () => {
  const check = await import(pathToFileURL(join(ROOT, "scripts/language-check.mjs")).href);
  const read = (path: string) => readFile(join(ROOT, path), "utf8");
  const rules = { codes: check.personCodes(await read("spec/language.md")), names: new Set(check.manifestNames(JSON.parse(await read("notion/manifest.json")))) };
  const found = [];
  for (const path of FILES) {
    const source = await read(path);
    assert.ok(check.usesCatalog(source), path);
    for (const name of check.commandNames([source])) rules.names.add(name);
    for (const { shape, line, kept } of check.textsOf(path, source, rules)) if (!kept) found.push(`${path}:${line} ${shape}`);
  }
  assert.deepEqual(found, []);
});

test("the two lines that were cut in another place read as they did", () => {
  assert.equal(ENGLISH_GONE.length, 2);
  assert.equal(writePrintedTexts.all.en.skipped("notes", 3, "same content as ref-1"), "skipped notes[3]: same content as ref-1\n");
  assert.equal(writePrintedTexts.all.en.skipped("proposals", 0, "no change (prp-1)"), "skipped proposals[0]: no change (prp-1)\n");
});

type Outputs = Map<string, string>;

async function play(context: TestContext, language: Language, json: boolean): Promise<Outputs> {
  const dir = await realpath(await fixtureCopy(context));
  const home = join(dir, "..", "home");
  await mkdir(join(home, "drop"), { recursive: true });
  const configPath = join(dir, "brain.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  if (language === "es") config.settings = { ...config.settings, language };
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
  await appendFile(join(dir, "AGENTS.md"), "\nDrop folder: ~/drop\n");
  await agreeAllNotes(dir);

  const outputs: Outputs = new Map();
  const steady = (text: string) => [["BRAIN", dir], ["HOME", home]].reduce((said, [name, path]) => said.replaceAll(JSON.stringify(path).slice(1, -1), name!).replaceAll(path!, name!), text)
    .replaceAll("\\\\", "/").replace(/\b(led|per)-[0-9a-z]{8}\b/g, "$1-ID");
  const run = async (name: string, ...args: string[]): Promise<string> => {
    const result = await brain([...args, "--brain", dir, "--now", NOW, ...(json ? ["--json"] : [])], home);
    assert.ok(result.code <= 1, `${name}: ${result.stderr}${result.stdout}`);
    outputs.set(name, steady(result.stdout));
    return result.stdout;
  };
  const file = async (name: string, content: unknown): Promise<string> => {
    const path = join(home, name);
    await writeFile(path, typeof content === "string" ? content : JSON.stringify(content));
    await utimes(path, new Date(NOW), new Date(NOW));
    return path;
  };

  await brain(["views", "--brain", dir, "--now", NOW], home);
  await run("views", "views");
  await run("lint", "lint");
  await run("audit repos", "audit", "repos");
  await run("audit questions read, none", "audit", "questions", "read");
  const questions = await file("questions.json", { job: "Plan the launch", questions: [{ question: "Which provider?", answer: "Supabase", note: "dec-7k2m9q4x" }] });
  await run("audit questions write, dry run", "audit", "questions", "write", "--dry-run", "--input", questions);
  await run("audit questions write", "audit", "questions", "write", "--input", questions);
  await run("audit questions read", "audit", "questions", "read");
  await run("query --candidates", "query", "--candidates", "Which provider does the Acme website use?");
  await run("query --read", "query", "--read", "dec-7k2m9q4x");
  await run("recall --list", "recall", "--list");
  await run("recall --search", "recall", "--search", "zanzibar");
  await run("reflect", "reflect", "--candidates");
  await run("proposal list", "proposal", "list", "--status", "closed");
  await run("proposal list --waiting", "proposal", "list", "--waiting", "--target", "dec-0000000z");
  await run("proposal new", "proposal", "new", "--dry-run", "--input", await file("proposals.json", { proposals: [] }));
  await run("proposal settle", "proposal", "settle", "--input", await file("settle.json", { settled: [] }));
  await run("note new", "note", "new", "--dry-run", "--input", await file("note.json", { notes: [{ type: "person", title: "Marta Gil", frontmatter: { summary: "A supplier." }, body: "" }] }));
  await run("mine", "mine", "dec-7k2m9q4x");
  await run("apply", "apply");
  await run("apply, unknown", "apply", "--input", await file("decisions.json", { decisions: [{ proposal: "prp-7k2m9q4x", action: "approve", decided_at: NOW, decided_by: "chat" }] }));
  await run("proposal settle, unknown", "proposal", "settle", "--input", await file("settle-one.json", { settled: [{ proposal: "prp-7k2m9q4x", result: "applied" }] }));
  await run("source cleanup-plan", "source", "cleanup-plan", "--page", PAGE);
  await run("source forget", "source", "forget", "--from", "slack", "--dry-run");
  const transcript = await file("Launch plan.txt", TRANSCRIPT);
  await run("source extract-plan", "source", "extract-plan", "--page", PAGE, "--summary", await file("summary.md", "## [s1] Plan\n- [s1.i1] The plan “plan is public”\n"), "--transcript", transcript);
  await run("minutes check", "minutes", "check", "--page", PAGE, "--minutes", await file("minutes.md", "## Plan\nNothing here\n"), "--transcript", transcript);
  await run("minutes row", "minutes", "row", "--file", await file("2026-12-10 Launch.txt", TRANSCRIPT));

  const listed = await run("inputs list", "inputs", "list", "--file", transcript);
  const ledger = /led-[0-9a-z]{8}/.exec(listed)![0];
  await run("inputs finish, open", "inputs", "finish", "--run", ledger);
  await run("inputs close", "inputs", "close", "--rest", "--run", ledger, "--deferred", "question", "--code", "LEFT_BY_USER");
  await run("inputs finish", "inputs", "finish", "--run", ledger);
  await file(join("drop", "old.txt"), "An old list.");
  await run("inputs move", "inputs", "move", "old.txt", "--skipped");
  await run("inputs move, again", "inputs", "move", "old.txt", "--skipped");

  await run("area read", "area", "read", AREA);
  const brief = await file("brief.json", { highlights: ["The site moved."], recommendation: null });
  await run("area brief", "area", "brief", AREA, "--by", "session", "--input", brief);
  await run("area brief, again", "area", "brief", AREA, "--by", "session", "--input", brief);

  const version = (id: string, more: string) => `---\nid: ${id}\ntype: source\ntitle: Ops plan\nkind: document\nfile_name: ops-plan.pdf\nsource_key: file:sha256:${id.slice(-1).repeat(64)}\nnotion: ${PAGE}\ncaptured: 2026-12-01T09:00:00Z\ncreated: 2026-12-01\nupdated: 2026-12-01\n${more}---\nThe pilot covers 9 depots.\n`;
  await writeFile(join(dir, "sources/notion/ops-plan-1.md"), version("src-1a1a1a1a", ""));
  await writeFile(join(dir, "sources/notion/ops-plan-2.md"), version("src-2b2b2b2b", "replaces: src-1a1a1a1a\n"));
  await run("source diff", "source", "diff", "src-2b2b2b2b");
  await run("source check", "source", "check", "--input", await file("check.json", { original: "src-1a1a1a1a", file: null, title: "Ops plan (changed)", text: "The pilot covers 11 depots.", changes: ["Altered: depot count 9 → 11"], document_asked: false }));
  return outputs;
}

const PRINTED: Readonly<Record<string, readonly [en: string, es: string]>> = {
  "views": ["Views are current.\n", "Las vistas están al día.\n"],
  "lint": ["skills.lock.json:1 info skills-unpinned: skills are not pinned; run brain upgrade to pin them\n0 errors, 0 warnings\n", "skills.lock.json:1 info skills-unpinned: skills are not pinned; run brain upgrade to pin them\n0 errores, 0 avisos\n"],
  "audit repos": ["No unmapped repo beside your linked repos (none is linked).\n", "No hay repos que el cerebro no conozca junto a tus repos enlazados (no hay ninguno enlazado).\n"],
  "audit questions read, none": ["No test questions yet.\n", "Todavía no hay preguntas de prueba.\n"],
  "audit questions write, dry run": ["Would write 1 test question to test-questions.md.\n", "Se escribiría 1 pregunta de prueba en test-questions.md.\n"],
  "audit questions write": ["Wrote 1 test question to test-questions.md.\n", "1 pregunta de prueba escrita en test-questions.md.\n"],
  "audit questions read": ["1 test question from 2026-12-14.\n", "1 pregunta de prueba del 2026-12-14.\n"],
  "query --candidates": ["10 candidates.\n", "10 notas candidatas.\n"],
  "query --read": ["1 read, 0 withheld.\n", "1 nota leída, 0 ocultas.\n"],
  "recall --list": ["0 memories, 1 rule in My rules.\n", "0 memorias, 1 regla en «My rules».\n"],
  "recall --search": ["0 results.\n", "0 resultados.\n"],
  "reflect": ["2 clusters.\n", "2 grupos de notas.\n"],
  "proposal list": ["No proposals.\n", "No hay propuestas.\n"],
  "proposal list --waiting": ["Nothing waiting for your decision.\n", "No hay nada que espere tu decisión.\n"],
  "proposal new": ["Nothing to write.\n", "No hay nada que escribir.\n"],
  "proposal settle": ["Nothing to settle.\n", "No hay nada que registrar.\n"],
  "note new": ["would create knowledge/people/marta-gil.md\n", "se crearía knowledge/people/marta-gil.md\n"],
  "mine": ["Nothing to mark.\n", "No hay nada que marcar.\n"],
  "apply": ["Nothing to apply.\n", "No hay nada que aplicar.\n"],
  "apply, unknown": ["failed prp-7k2m9q4x approve (UNKNOWN_ID)\n", "con error: prp-7k2m9q4x, aprobada (no existe esa propuesta, o la nota que cambia)\n"],
  "proposal settle, unknown": ["failed prp-7k2m9q4x (UNKNOWN_ID)\n", "con error: prp-7k2m9q4x (no existe esa propuesta, o la nota que cambia)\n"],
  "source cleanup-plan": ["0 note(s), 0 Task(s), 0 Document(s) affected\n", "afecta a 0 notas, 0 tareas y 0 Documentos\n"],
  "source forget": ["dry run: 0 items forgotten\n", "simulación: 0 elementos olvidados\n"],
  "source extract-plan": ["1 paragraph(s) would enter the extract; write required\n", "1 párrafo entraría en el extracto; hay que escribirlo\n"],
  "minutes check": ["Minutes check: 0 of 0 items pass (0 needed) · 0 follow-ups\nnot ok\nNOT_LEAN: the minutes are in the legacy shape, not the lean shape with a For the brain toggle\n", "Revisión de las notas: pasan 0 de 0 elementos (se necesitan 0) · 0 acciones rápidas\nno pasan la revisión\nNOT_LEAN: the minutes are in the legacy shape, not the lean shape with a For the brain toggle\n"],
  "minutes row": ["meeting row: Launch (2026-12-10)\n", "fila de la reunión: Launch (2026-12-10)\n"],
  "inputs list": ["led-ID: 1 input to take in\ninp-8dbd9363e99d file file:sha256:8e943e78a395c66090565efdc1e12f8800b07863c4caf043616945251bdd99b8\n", "led-ID: 1 entrada por procesar\ninp-8dbd9363e99d file file:sha256:8e943e78a395c66090565efdc1e12f8800b07863c4caf043616945251bdd99b8\n"],
  "inputs finish, open": ["Incomplete.\nopen: inp-8dbd9363e99d file file:sha256:8e943e78a395c66090565efdc1e12f8800b07863c4caf043616945251bdd99b8\n", "Incompleto.\nsin cerrar: inp-8dbd9363e99d file file:sha256:8e943e78a395c66090565efdc1e12f8800b07863c4caf043616945251bdd99b8\n"],
  "inputs close": ["inp-8dbd9363e99d deferred\n0 open\n", "inp-8dbd9363e99d aplazada\n0 sin cerrar\n"],
  "inputs finish": ["Complete: 0 in, 0 left, 1 skipped, 0 failed\n", "Completo: 0 procesadas, 0 por procesar, 1 omitida, 0 con fallos\n"],
  "inputs move": ["old.txt moved to skipped/old.txt\n", "old.txt se movió a skipped/old.txt\n"],
  "inputs move, again": ["Nothing to move: skipped/old.txt is already there\n", "No hay nada que mover: skipped/old.txt ya está ahí\n"],
  "area read": ["Clients: changed since no read yet · 0 changes · 1 projects\nWaiting on you: 1 proposal waiting\nNext deadline: Acme website · 28 Feb\nGoals: Grow consulting to 10k EUR per month · 68%\n", "Clients: todavía sin lectura · 0 cambios · 1 proyecto\nTe espera a ti: 1 propuesta pendiente\nPróxima fecha límite: Acme website · 28 feb\nObjetivos: Grow consulting to 10k EUR per month · 68%\n"],
  "area brief": ["areas/briefs/clients.read.md\n", "areas/briefs/clients.read.md\n"],
  "area brief, again": ["Clients: unchanged, the read of 2026-12-14T09:00:00Z stays\n", "Clients: sin cambios, se conserva la lectura del 2026-12-14T09:00:00Z\n"],
  "source diff": ["no lines changed\n", "no cambió ninguna línea\n"],
  "source check": ["checked row: Ops plan (changed) (changed from c5000000-0000-4000-8000-000000000001)\n", "fila por revisar: Ops plan (changed) (original: c5000000-0000-4000-8000-000000000001)\n"],
};

type Data = Record<string, any>;
const TRANSLATED_ELSEWHERE: Readonly<Record<string, (reply: Data) => void>> = {
  "recall --list": ({ data }) => { delete data.style; },
  "minutes row": ({ data }) => { data.body = data.body.replace("Transcripción", "Transcript"); },
  "area read": ({ data, warnings }) => { delete data.lines; for (const warning of warnings) delete warning.message; },
  "area brief": ({ data, warnings }) => { delete data.markdown; for (const warning of warnings) delete warning.message; },
  "area brief, again": ({ data, warnings }) => { delete data.markdown; for (const warning of warnings) delete warning.message; },
};

test("each command prints its line in the language set, and with --json gives the same bytes in both", async (context) => {
  const [en, es, enJson, esJson] = [await play(context, "en", false), await play(context, "es", false), await play(context, "en", true), await play(context, "es", true)];
  assert.deepEqual(Object.fromEntries([...en].map(([name, said]) => [name, [said, es.get(name)]])), PRINTED);
  for (const [name, english] of enJson) {
    const same = TRANSLATED_ELSEWHERE[name];
    const bytes = (reply: string) => { if (same === undefined) return reply; const read = JSON.parse(reply); same(read); return JSON.stringify(read); };
    assert.equal(bytes(esJson.get(name)!), bytes(english), name);
  }
});

test("every result, answer, reason and outcome that these lines print has its Spanish words, and its code in English", async () => {
  const source = (await Promise.all(["apply", "cleanup-row", "notion-change"].map((name) => readFile(join(ROOT, `src/lib/${name}.ts`), "utf8")))).join("\n");
  const thrown = [...source.matchAll(/(?:ItemFailure\(|CleanupSkip\(|reason: )"([A-Z_]+)"/g)].map(([, code]) => code!);
  const { en, es } = decisionPrintedTexts.all;
  assert.deepEqual(Object.keys(es.reasons).sort(), [...new Set(thrown)].sort());
  assert.deepEqual(Object.keys(inputsPrintedTexts.all.es.outcomes), [...OUTCOMES]);
  for (const group of ["results", "actions", "reasons"] as const) for (const [code, said] of Object.entries(en[group])) assert.equal(said, code);
  for (const [code, said] of Object.entries(inputsPrintedTexts.all.en.outcomes)) assert.equal(said, code);
  for (const words of [es.results, es.actions, es.reasons, inputsPrintedTexts.all.es.outcomes]) for (const [code, said] of Object.entries(words)) assert.ok(said !== code && !/[A-Z_]{3}/.test(said), code);
  assert.deepEqual(both(() => decisionLine({ result: "closed", proposal: "prp-1", action: "approve", reason: "STALE_PROPOSAL" })), ["closed prp-1 approve (STALE_PROPOSAL)\n", "cerrada: prp-1, aprobada (algo cambió desde que se propuso)\n"]);
});

const both = (make: () => string): string[] => LANGUAGES.map((each) => inLanguage(each, make));

test("a count is said in the singular and in the plural, in both languages", () => {
  const said: ReadonlyArray<readonly [() => string, string, string]> = [
    [() => printedTexts().audit.no_repos(false), "No unmapped repo beside your linked repos.\n", "No hay repos que el cerebro no conozca junto a tus repos enlazados.\n"],
    [() => printedTexts().audit.repos(1, "  a"), "1 repo on disk the brain doesn't map:\n  a\n", "1 repo en el disco que el cerebro no conoce:\n  a\n"],
    [() => printedTexts().audit.repos(2, "  a\n  b"), "2 repos on disk the brain doesn't map:\n  a\n  b\n", "2 repos en el disco que el cerebro no conoce:\n  a\n  b\n"],
    [() => printedTexts().audit.wrote(2, "q.md", true), "Would write 2 test questions to q.md.\n", "Se escribirían 2 preguntas de prueba en q.md.\n"],
    [() => printedTexts().audit.wrote(2, "q.md", false), "Wrote 2 test questions to q.md.\n", "2 preguntas de prueba escritas en q.md.\n"],
    [() => printedTexts().audit.questions(2, "D", 1), "2 test questions from D; 1 no longer has its note.\n", "2 preguntas de prueba del D; 1 ya no tiene su nota.\n"],
    [() => printedTexts().audit.questions(3, "D", 2), "3 test questions from D; 2 no longer have their note.\n", "3 preguntas de prueba del D; 2 ya no tienen su nota.\n"],
    [() => printedTexts().query.read(2, 1), "2 read, 1 withheld.\n", "2 notas leídas, 1 oculta.\n"],
    [() => printedTexts().query.candidates(1), "1 candidate.\n", "1 nota candidata.\n"],
    [() => printedTexts().recall.list(1, 2), "1 memory, 2 rules in My rules.\n", "1 memoria, 2 reglas en «My rules».\n"],
    [() => printedTexts().recall.nothing, "Nothing to recall.\n", "No hay nada que recordar.\n"],
    [() => printedTexts().recall.results(1), "1 result.\n", "1 resultado.\n"],
    [() => printedTexts().reflect.clusters(1, 2), "1 cluster, 2 held.\n", "1 grupo de notas, 2 sin ofrecer.\n"],
    [() => printedTexts().lint.none, "No issues.\n", "No hay problemas.\n"],
    [() => printedTexts().lint.counts("x", 1, 1), "x\n1 errors, 1 warnings\n", "x\n1 error, 1 aviso\n"],
    [() => writePrintedTexts().created("a.md", false), "created a.md\n", "creado a.md\n"],
    [() => writePrintedTexts().marked("dec-1", "title, area"), "marked dec-1: title, area\n", "marcado dec-1: title, area\n"],
    [() => writePrintedTexts().skipped("notes", 0, writePrintedTexts().same_content("ref-1")), "skipped notes[0]: same content as ref-1\n", "omitido notes[0]: tiene el mismo contenido que ref-1\n"],
    [() => writePrintedTexts().withheld_match("person", "per-1"), "matches person per-1, whose name the brain withholds; not created again", "coincide con la persona per-1, cuyo nombre retiene el cerebro; no se crea otra vez"],
    [() => writePrintedTexts().withheld_match("org", "org-1"), "matches org org-1, whose name the brain withholds; not created again", "coincide con la organización org-1, cuyo nombre retiene el cerebro; no se crea otra vez"],
    [() => proposalPrintedTexts().held(1), "1 held: it rests on content you excluded from the brain\n", "1 oculta: se basa en contenido que excluiste del cerebro\n"],
    [() => proposalPrintedTexts().held(2), "2 held: they rest on content you excluded from the brain\n", "2 ocultas: se basan en contenido que excluiste del cerebro\n"],
    [() => inputsPrintedTexts().list("led-1", 2, "", inputsPrintedTexts().not_listed("inbox")), "led-1: 2 inputs to take in\nnot listed: inbox\n", "led-1: 2 entradas por procesar\nno se pudo leer la lista de: inbox\n"],
    [() => inputsPrintedTexts().complete(1, 2, 3, 1), "Complete: 1 in, 2 left, 3 skipped, 1 failed\n", "Completo: 1 procesada, 2 por procesar, 3 omitidas, 1 con fallos\n"],
    [() => sourcePrintedTexts().extract(2, false), "2 paragraph(s) would enter the extract; write not required\n", "2 párrafos entrarían en el extracto; no hace falta escribirlo\n"],
    [() => sourcePrintedTexts().blocked("CODE s1 x"), "blocked: CODE s1 x\n", "bloqueado: CODE s1 x\n"],
    [() => sourcePrintedTexts().affected(1, 2, 1), "1 note(s), 2 Task(s), 1 Document(s) affected\n", "afecta a 1 nota, 2 tareas y 1 Documento\n"],
    [() => sourcePrintedTexts().forgotten(1, 1, false), "1 item forgotten, 1 already\n", "1 elemento olvidado, 1 ya lo estaba\n"],
    [() => sourcePrintedTexts().forgotten(2, 3, false), "2 items forgotten, 3 already\n", "2 elementos olvidados, 3 ya lo estaban\n"],
    [() => areaPrintedTexts().read("Clients", true, "D", 1, 2, ""), "Clients: changed since D · 1 changes · 2 projects\n", "Clients: con cambios desde el D · 1 cambio · 2 proyectos\n"],
    [() => areaPrintedTexts().read("Clients", false, "D", 0, 1, ""), "Clients: unchanged since D · 0 changes · 1 projects\n", "Clients: sin cambios desde el D · 0 cambios · 1 proyecto\n"],
    [() => minutesTexts().check(1, 1, 1, 1), "Minutes check: 1 of 1 items pass (1 needed) · 1 follow-ups", "Revisión de las notas: pasa 1 de 1 elemento (se necesita 1) · 1 acción rápida"],
    [() => minutesTexts().check(9, 10, 9, 2), "Minutes check: 9 of 10 items pass (9 needed) · 2 follow-ups", "Revisión de las notas: pasan 9 de 10 elementos (se necesitan 9) · 2 acciones rápidas"],
  ];
  for (const [make, english, spanish] of said) assert.deepEqual(both(make), [english, spanish]);
});

test("the minutes' result is said in the language set, and why they can't be read stays English", () => {
  const check = { ok: true, shape: "lean" as const, items: 1, passing: 1, needed: 1, failures: [], follow_ups: 0, problems: [{ code: "NO_ITEMS", reason: "no item" }] };
  assert.deepEqual(both(() => minutesCheckText(check)), [
    "Minutes check: 1 of 1 items pass (1 needed) · 0 follow-ups\nok\nNO_ITEMS: no item\n",
    "Revisión de las notas: pasa 1 de 1 elemento (se necesita 1) · 0 acciones rápidas\ncorrectas\nNO_ITEMS: no item\n",
  ]);
});

test("each reason a proposal is skipped has its text in both languages", () => {
  const [english, spanish] = LANGUAGES.map((each) => proposalPrintedTexts.all[each].skip);
  assert.deepEqual(Object.keys(english!).sort(), ["ALREADY_ANSWERED", "ALREADY_LINKED", "DUPLICATE_PENDING", "NOTHING_TO_REVIEW", "NO_CHANGE", "SOURCE_EXCLUDED"]);
  for (const [reason, said] of Object.entries(english!)) assert.notEqual(spanish![reason as keyof typeof english], said);
});
