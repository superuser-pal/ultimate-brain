import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { test } from "node:test";

import ts from "typescript";

import { questionsMarkdown } from "../src/lib/audit.ts";
import { notionManifest } from "../src/lib/notion-manifest.ts";
import { atClock, clock, dayMonth, dayMonthYear, dayRange, DAY_MONTH, monthRead, utc, weekdayDay } from "../src/text/dates.ts";
import { inLanguage, language, type Language, LANGUAGES, languageOf, staysEnglish, texts } from "../src/text/language.ts";
import * as words from "../src/text/words.ts";
import { DEFAULT_TITLES, MINUTES_PREFIXES, NOTE_HEADINGS, NOTION_TEXT, PHRASES, readPattern, said, SELECTION, spellings, TEST_QUESTIONS, WEEKLY, WHAT_CHANGED, wordRead, type Word, type Words } from "../src/text/words.ts";

const ROOT = join(import.meta.dirname, "..");
const isWord = (value: unknown): value is Word => typeof value === "object" && value !== null && "en" in value && "es" in value;
const GROUPS = (Object.entries(words) as Array<[string, unknown]>).filter((entry): entry is [string, Words] => typeof entry[1] === "object" && entry[1] !== null && !Array.isArray(entry[1]) && Object.values(entry[1]).every(isWord));

test("outside a command the language is English; inside, it lasts to the end of the work and stays apart from another's", async () => {
  assert.equal(language(), "en");
  const told = (chosen: "en" | "es") => inLanguage(chosen, async () => { const first = language(); await pause(5); return [first, language(), inLanguage("en", language), language()]; });
  assert.deepEqual(await Promise.all([told("es"), told("en")]), [["es", "es", "en", "es"], ["en", "en", "en", "en"]]);
  assert.equal(language(), "en");
  assert.throws(() => inLanguage("es", () => { throw new Error("stopped"); }), /stopped/);
  assert.equal(language(), "en");
});

test("only settings.language es is Spanish", () => {
  assert.equal(languageOf({ settings: { language: "es" } }), "es");
  for (const config of [{}, { settings: null }, { settings: "es" }, { settings: { language: "en" } }, { settings: { language: "ES" } }, { notion: { language: "es" } }]) assert.equal(languageOf(config), "en");
});

test("a catalog gives the texts of the running language", () => {
  const backup = texts({ none: "no backup", ahead: (n: number) => `${n} change${n === 1 ? "" : "s"}` }, { none: "sin copia", ahead: (n) => (n === 1 ? "1 cambio" : `${n} cambios`) });
  assert.deepEqual([backup().none, backup().ahead(1), backup().ahead(2)], ["no backup", "1 change", "2 changes"]);
  assert.deepEqual(inLanguage("es", () => [backup().none, backup().ahead(1), backup().ahead(2)]), ["sin copia", "1 cambio", "2 cambios"]);
  assert.equal(inLanguage("es", () => staysEnglish("save my changes")), "save my changes");
});

test("a missing key, an extra key and a wrong placeholder each fail the type check, and a full catalog passes", async (context) => {
  const folder = await mkdtemp(join(tmpdir(), "language-types-"));
  context.after(() => rm(folder, { recursive: true, force: true }));
  const ENGLISH = "{ next: { one: \"first\", two: \"second\" }, line: (n: number) => `${n} left`, list: [\"a\", \"b\"] }";
  const spanish = { full: "{ next: { one: \"primero\", two: \"segundo\" }, line: (n) => `quedan ${n}`, list: [\"a\", \"b\"] }" } as Record<string, string>;
  spanish["missing key"] = spanish.full!.replace(", two: \"segundo\"", "");
  spanish["missing text"] = spanish.full!.replace("line: (n) => `quedan ${n}`, ", "");
  spanish["extra key"] = spanish.full!.replace("two: ", "three: \"tercero\", two: ");
  spanish["wrong placeholder"] = spanish.full!.replace("(n)", "(n: string)");
  spanish["extra placeholder"] = spanish.full!.replace("(n)", "(n, more)");
  spanish["text for a function"] = spanish.full!.replace("(n) => `quedan ${n}`", "\"quedan\"");
  spanish["short list"] = spanish.full!.replace("[\"a\", \"b\"]", "[\"a\"]");
  const files = await Promise.all(Object.entries(spanish).map(async ([name, es]) => {
    const path = join(folder, `${name.replaceAll(" ", "-")}.mts`);
    await writeFile(path, `import { texts } from ${JSON.stringify(join(ROOT, "src/text/language.ts").replaceAll("\\", "/"))};\nexport const made = texts(${ENGLISH}, ${es});\n`);
    return { name, path };
  }));
  const options = ts.parseJsonConfigFileContent(JSON.parse(await readFile(join(ROOT, "tsconfig.json"), "utf8")), ts.sys, ROOT).options;
  const program = ts.createProgram(files.map(({ path }) => path), options);
  const failing = files.filter(({ path }) => program.getSemanticDiagnostics(program.getSourceFile(path)).length > 0).map(({ name }) => name);
  assert.deepEqual(failing.sort(), Object.keys(spanish).filter((name) => name !== "full").sort());
});

test("every word is read whatever language it was written in and whatever is set: all four pairs", () => {
  assert.ok(GROUPS.length >= 14, `only ${GROUPS.length} groups found`);
  for (const [name, group] of GROUPS) {
    for (const [key, word] of Object.entries(group)) {
      for (const written of LANGUAGES) {
        const text = inLanguage(written, () => said(word));
        assert.equal(text, word[written]);
        for (const set of LANGUAGES) {
          assert.equal(inLanguage(set, () => wordRead(group, text)), key, `${name}.${key} written in ${written}, read in ${set}`);
          for (const form of ["NFC", "NFD"]) {
            assert.equal(inLanguage(set, () => wordRead(group, text.normalize(form))), key, `${name}.${key} in ${form}`);
            assert.match(text.normalize(form), new RegExp(`^${inLanguage(set, () => readPattern(word))}$`), `${name}.${key} in ${form}`);
          }
        }
      }
      for (const spelling of word.also ?? []) assert.equal(wordRead(group, spelling), key, `${name}.${key}: ${spelling}`);
    }
  }
});

test("no spelling belongs to two words of a group", () => {
  for (const [name, group] of GROUPS) {
    const read = Object.entries(group).flatMap(([key, word]) => spellings(word).map((spelling) => [key, wordRead(group, spelling)]));
    for (const [key, found] of read) assert.equal(found, key, name);
  }
});

test("a word is read without its accents, in any case and spacing, and a near one is not", () => {
  for (const text of ["Solo la reunión", "solo la reunion", "Sólo la  reunión", " SOLO LA REUNIÓN ", "Solo la reunio\u0301n", "meeting only"]) assert.equal(wordRead(SELECTION, text), "meeting_only", text);
  for (const text of ["Solo reunión", "la reunión", "Meeting", ""]) assert.equal(wordRead(SELECTION, text), undefined, text);
  assert.equal(wordRead(DEFAULT_TITLES, "Nueva página"), "new_page");
  const token = new RegExp(`^${readPattern(SELECTION.meeting_only, SELECTION.use_in_brain)}\\s*:`, "i");
  for (const text of ["Meeting only: [s1.i1]", "Sólo la reunion: [s1.i1]", "usar en el cerebro: [s1.i1]"]) assert.match(text, token);
  assert.doesNotMatch("Solo la reunión del lunes: x", token);
});

test("Listo in the minutes' notice is never the status, and the status is never the notice", () => {
  const notice = inLanguage("es", () => said(SELECTION.notice));
  assert.match(notice, /Para confirmar, cambia su estado a Listo\.$/);
  const manifest = notionManifest();
  const statuses = manifest.databases.flatMap(({ properties }) => properties).flatMap(({ options }) => options ?? []).flatMap(({ labels }) => Object.values(labels));
  assert.ok(statuses.includes("Ready"));
  for (const status of ["Listo", "Ready"]) for (const [name, group] of GROUPS) {
    assert.equal(wordRead(group, status), undefined, `${name} reads ${status}`);
    for (const word of Object.values(group)) assert.doesNotMatch(status, new RegExp(`^${readPattern(word)}$`, "i"));
  }
  for (const text of [notice, SELECTION.notice.en, "Listo para confirmar", "Para confirmar, cambia su estado a Listo."]) assert.ok(!statuses.includes(text), text);
  assert.equal(wordRead(SELECTION, notice), "notice");
  assert.equal(wordRead(SELECTION, "Listo para confirmar"), undefined);
  assert.equal(notice.replace(new RegExp(readPattern(SELECTION.notice), "i"), ""), "", "a reader takes the whole sentence out, the words of its choice included");
});

const PLACES: ReadonlyArray<{ name: string; word: Word; line: (written: string) => string; reader: string; ordinary: readonly string[] }> = [
  { name: "File", word: WHAT_CHANGED.file, line: (written) => `${written}: plan.pdf`, reader: `^${readPattern(WHAT_CHANGED.file)}: (.+)$`, ordinary: ["Archivo plan.pdf", "Archivos: plan.pdf", "Archivado: plan.pdf", "Files: plan.pdf", "Mi archivo: plan.pdf"] },
  { name: "Dropped or Altered", word: WHAT_CHANGED.dropped, line: (written) => `${written}: Hiring (section 3)`, reader: `^${readPattern(WHAT_CHANGED.dropped, WHAT_CHANGED.altered)}: [^\\n]*\\S[^\\n]*$`, ordinary: ["Descartado", "Descartada: Hiring", "Descartado : Hiring", "Dropped: ", "Cambiado: Hiring", "Quedó descartado: Hiring"] },
  { name: "Altered or Dropped", word: WHAT_CHANGED.altered, line: (written) => `${written}: depot count 9 → 11`, reader: `^${readPattern(WHAT_CHANGED.dropped, WHAT_CHANGED.altered)}: [^\\n]*\\S[^\\n]*$`, ordinary: ["Modificado", "Modificada: depots", "Con cambios: depots"] },
  { name: "Done by the brain", word: NOTION_TEXT.done_by_the_brain, line: (written) => `${written}, 2026-12-22: FAQ`, reader: `^${readPattern(NOTION_TEXT.done_by_the_brain)}, `, ordinary: ["Hecho por el cerebro del equipo, 2026-12-22", "Hecho, 2026-12-22", "Hecho por el cerebro", "Completado por el cerebro del equipo, 2026-12-22", "Completado, 2026-12-22", "No completado por el cerebro, 2026-12-22", "Completado por el cerebro"] },
  { name: "Repo tasks", word: NOTION_TEXT.repo_tasks, line: (written) => `${written} · acme-api`, reader: `^${readPattern(NOTION_TEXT.repo_tasks)} · \\S`, ordinary: ["Tareas del repo", "Repo tasks", "Tareas · acme-api", "Tareas del repositorio · acme-api"] },
  { name: "Split into", word: NOTE_HEADINGS.split_into, line: (written) => `## ${written}`, reader: `^## ${readPattern(NOTE_HEADINGS.split_into)}$`, ordinary: ["## Dividida en dos fases", "Dividida en", "### Dividida en", "## Split into phases"] },
  { name: "Merged from", word: NOTE_HEADINGS.merged_from, line: (written) => `## ${written} Carlos Ruiz`, reader: `^## ${readPattern(NOTE_HEADINGS.merged_from)} \\S`, ordinary: ["## Texto fusionado", "Texto fusionado de Carlos Ruiz", "## Texto de Carlos Ruiz"] },
];

test("a word that is ordinary text elsewhere is read only in its place, and never as another word", () => {
  for (const { name, word, line, reader, ordinary } of PLACES) {
    for (const written of LANGUAGES) assert.match(line(word[written]), new RegExp(reader), `${name} in ${written}`);
    for (const text of ordinary) assert.doesNotMatch(text, new RegExp(reader), `${name}: ${text}`);
    for (const other of PLACES) if (other.reader !== reader) for (const written of LANGUAGES) assert.doesNotMatch(other.line(other.word[written]), new RegExp(reader), `${name} reads ${other.name}`);
  }
});

test("test-questions.md is put together from its words byte for byte, and its line is read in either language", () => {
  const { title, for: job, written_on, written_by, answer, note } = TEST_QUESTIONS;
  const head = (each: Language) => inLanguage(each, () => `${said(job)}: Plan the launch. ${said(written_on)} 2026-12-14 ${said(written_by)}`);
  assert.equal(`# ${title.en}`, "# Test questions");
  assert.equal(head("en"), questionsMarkdown({ job: "Plan the launch", questions: [] }, "2026-12-14").split("\n")[2]);
  assert.equal(head("es"), "Para: Plan the launch. Escritas el 2026-12-14 con «Audita mi conocimiento»; la próxima auditoría las vuelve a hacer.");
  assert.deepEqual([answer.en, note.en], ["Answer", "Note"]);
  const reader = new RegExp(`^${readPattern(job)}: (.+)\\. ${readPattern(written_on)} (\\d{4}-\\d{2}-\\d{2}) ${readPattern(written_by)}$`);
  for (const each of LANGUAGES) assert.deepEqual(reader.exec(head(each))?.slice(1), ["Plan the launch", "2026-12-14"]);
  for (const text of ["Para: Plan the launch.", "Para mañana: Plan the launch. Escritas el 2026-12-14", "For: Plan the launch. Written on Monday"]) assert.doesNotMatch(text, reader);
});

test("Repo tasks is the manifest's label, in each language it has", () => {
  const labels = [...JSON.stringify(notionManifest()).matchAll(/\{"en":"Repo tasks · <repo>"(?:,"es":"([^"]+)")?\}/g)];
  assert.ok(labels.length > 0);
  assert.equal(`${NOTION_TEXT.repo_tasks.en} · <repo>`, "Repo tasks · <repo>");
  for (const [, es] of labels) if (es !== undefined) assert.equal(`${NOTION_TEXT.repo_tasks.es} · <repo>`, es);
});

test("no phrase is another one in either language, and stopping a scheduled job starts with no other phrase's words", () => {
  const { stop_the_catch_up, stop_the_weekly_review, ...others } = PHRASES;
  const plain = (phrase: Word | ((name: string) => Word)) => typeof phrase === "function" ? phrase("x") : phrase;
  for (const each of LANGUAGES) {
    const all = Object.values(PHRASES).map((phrase) => plain(phrase)[each].toLowerCase());
    assert.equal(new Set(all).size, all.length, each);
    for (const stop of [stop_the_catch_up, stop_the_weekly_review]) for (const other of Object.values(others)) assert.notEqual(stop[each].split(" ")[0], plain(other)[each].split(" ")[0], `${stop[each]}: ${plain(other)[each]}`);
  }
  assert.deepEqual([stop_the_catch_up.es, stop_the_weekly_review.es], ["quita Ponte al día del horario", "quita la revisión semanal del horario"]);
});

test("an earlier spelling of a phrase belongs to that phrase alone", () => {
  const all = Object.values(PHRASES).flatMap((phrase) => spellings(typeof phrase === "function" ? phrase("x") : phrase)).map((spelling) => spelling.toLowerCase());
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.includes("qué necesita mi decisión") && all.includes("aplica las migraciones de notion"));
});

test("a Spanish phrase that is near another request is named in the skill that owns it", async () => {
  const owners: ReadonlyArray<readonly [Word, string]> = [
    [PHRASES.what_needs_my_decision, "brain-apply/SKILL.md"],
    [PHRASES.apply_notion_migrations, "brain-notion-change/SKILL.md"],
    [PHRASES.show_my_key_layer, "brain-query/SKILL.md"],
    [PHRASES.show_my_key_layer, "brain-query/references/key-layer.md"],
    [PHRASES.let_skill_run("brain-catch-up"), "brain-setup/references/own-skills.md"],
  ];
  for (const [phrase, file] of owners) assert.ok((await readFile(join(ROOT, "brain", file), "utf8")).includes(`«${phrase.es}»`), `${file}: ${phrase.es}`);
});

test("a pattern takes the longest spelling first and escapes what a word holds", () => {
  assert.equal(new RegExp(`^${readPattern(MINUTES_PREFIXES.waiting_on)}`).exec("En espera del equipo")![0], "En espera del");
  assert.match("Proposed refresh · based on Notion", new RegExp(`^${readPattern(NOTION_TEXT.proposed_refresh)}$`));
  assert.equal(readPattern({ en: "a.b", es: "¿a?" }), "(?:a\\.b|¿[aá]\\u0301?\\?)");
});

test("the English words are today's, byte for byte", () => {
  assert.deepEqual([SELECTION.meeting_only.en, SELECTION.use_in_brain.en, WEEKLY.your_note.en, WEEKLY.clean_up.en, NOTION_TEXT.example.en], ["Meeting only", "Use in brain", "Your note", "Clean-up", "Example · "]);
  assert.equal(PHRASES.switch_on("Slack").en, "switch on Slack");
});

test("dates are the same everywhere, in both languages", () => {
  const evening = new Date(2026, 11, 3, 19, 5);
  const both = (make: () => string) => LANGUAGES.map((each) => inLanguage(each, make));
  assert.deepEqual(both(() => dayMonth("2026-12-03")), ["3 Dec", "3 dic"]);
  assert.deepEqual(both(() => dayMonthYear("2026-01-31")), ["31 Jan 2026", "31 ene 2026"]);
  assert.deepEqual(both(() => dayRange("2026-12-07", "2026-12-13")), ["7–13 Dec 2026", "7–13 dic 2026"]);
  assert.deepEqual(both(() => dayRange("2026-11-30", "2026-12-06")), ["30 Nov–6 Dec 2026", "30 nov–6 dic 2026"]);
  assert.deepEqual(both(() => dayRange("2026-12-28", "2027-01-03")), ["28 Dec 2026–3 Jan 2027", "28 dic 2026–3 ene 2027"]);
  assert.deepEqual(both(() => `${weekdayDay(evening)} ${atClock(evening)}`), ["Thu 3 Dec at 19:05", "jue 3 dic a las 19:05"]);
  assert.deepEqual(both(() => atClock(new Date(2026, 11, 3, 1, 30))), ["at 01:30", "a la 01:30"]);
  assert.equal(clock(utc(new Date("2026-12-03T07:30:00Z"))), "07:30");
  assert.equal(weekdayDay("2026-12-03"), "Thu 3 Dec");
  assert.throws(() => dayMonth("3 Dec"), /not a YYYY-MM-DD date/);
});

test("a month is read in either language, whatever is set", () => {
  const months = LANGUAGES.map((each) => Array.from({ length: 12 }, (_, index) => inLanguage(each, () => dayMonth(`2026-${String(index + 1).padStart(2, "0")}-05`))));
  for (const set of LANGUAGES) for (const written of months) inLanguage(set, () => written.forEach((text, index) => {
    assert.match(text, new RegExp(`^${DAY_MONTH}$`));
    assert.equal(monthRead(text.split(" ")[1]!), index + 1);
  }));
  assert.equal(monthRead("Smarch"), undefined);
});
