import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { DEFAULT_TITLES, isNoText } from "../src/lib/default-title.ts";
import { readSummary } from "../src/lib/lean-minutes.ts";
import { checkMinutes } from "../src/lib/minutes-check.ts";
import { meetingRow, nameAndDate } from "../src/lib/minutes-row.ts";
import { ReadyRows } from "../src/lib/ready-inputs.ts";
import { controlLike, DEPENDS, endsInControl, extractBody, holdsControl, planExtract, SELECTION_LINE, selectionOf, TOKEN, TRACK } from "../src/lib/selection.ts";
import { inLanguage, LANGUAGES } from "../src/text/language.ts";
import { MINUTES, MINUTES_PREFIXES, SCOPE, SELECTION } from "../src/text/words.ts";
import { brain, fixtureCopy } from "./helpers.ts";
import { toSpanish } from "./spanish-minutes.ts";

const ENGLISH_GONE = ["use in brain", "a selection token in a subject title is not a control: ${}", "<details><summary>Transcript</summary>\n\n${}\n\n</details>"];

const ROOT = join(import.meta.dirname, "..");
const read = (path: string): string => readFileSync(join(ROOT, path), "utf8");
const FIXTURES = "tests/fixtures/minutes-0079";
const TRANSCRIPT = "El plan es público.\n\nLa cifra secreta es zebra95.";
const PRIVATE = /zebra95/;
const planOf = (minutes: string) => planExtract(readSummary(minutes), TRANSCRIPT);

const inline = (lines: string, title = "Presupuesto"): string => `## [s1] Plan\n- [s1.i1] El plan “plan es público”\n\n## [s2] ${title}\n${lines}\n`;
const lean = ({ toggle = "[s2.i1] “cifra secreta”", line = "- La cifra [s2.i1]", title = "## Presupuesto [s2]", above = "" }): string =>
  `## Plan [s1]\n- El plan [s1.i1]\n\n${title}\n${line}\n\n<details>\n<summary>Para el cerebro</summary>\n${above}\n[s1] Selección: Usar en el cerebro\n[s1.i1] “plan es público”\n${toggle}\n</details>\n`;

function keepsOut(minutes: string, name: string): void {
  for (const language of LANGUAGES) {
    const plan = inLanguage(language, () => planOf(minutes));
    assert.ok(!plan.ok || !PRIVATE.test(extractBody(plan)), `${name} lets the private passage in with the setting at ${language}:\n${minutes}`);
  }
}

function isReadAsExcluded(minutes: string, name: string): void {
  keepsOut(minutes, name);
  const plan = planOf(minutes);
  assert.equal(plan.ok, true, `${name}: ${JSON.stringify(plan.problems)}`);
  assert.deepEqual(plan.copied.map((entry) => entry.n), [1], name);
}

test("the files of this area take their words from src/text and hold no text of their own", () => {
  assert.equal(ENGLISH_GONE.length, 3);
  for (const path of ["src/lib/selection.ts", "src/lib/minutes-row.ts", "src/lib/minutes-check.ts"]) assert.match(read(path), /from "\.\.\/text\/minutes\.ts"/, path);
  for (const path of ["src/lib/lean-minutes.ts", "src/lib/default-title.ts"]) assert.match(read(path), /from "\.\.\/text\/words\.ts"/, path);
  for (const path of ["selection", "lean-minutes", "minutes-check", "minutes-row", "default-title"]) assert.doesNotMatch(read(`src/lib/${path}.ts`), /reuni[oó]n|cerebro|título|página/i, path);
  assert.match(execFileSync(process.execPath, ["--experimental-strip-types", "scripts/language-check.mjs", "hardcoded"], { cwd: ROOT, encoding: "utf8" }), /^language OK/);
});

const CONTROLS = [
  { label: "Selección", out: "Solo la reunión", back: "Usar en el cerebro", toggle: "Para el cerebro", depends: "depende de" },
  { label: "Selection", out: "Meeting only", back: "Use in brain", toggle: "For the brain", depends: "depends on" },
];
const inToggle = (minutes: string, toggle: string): string => minutes.replace("Para el cerebro", toggle);

const WRITTEN_RIGHT = ["Solo la reunión", "solo la reunion", "SOLO LA REUNIÓN", "Sólo la reunión", "Solo la reunio\u0301n", "Solo la\u00a0reunión", "Meeting only", "MEETING ONLY"];

test("a passage marked with either form stays out, wherever the form may be written and whatever the setting", () => {
  for (const form of WRITTEN_RIGHT) {
    for (const label of ["Selección", "Seleccion", "Selection"]) {
      isReadAsExcluded(inline(`${label}: ${form}\n- [s2.i1] La cifra “cifra secreta”`), `inline ${label}: ${form}`);
      isReadAsExcluded(lean({ toggle: `[s2] ${label}: ${form}\n[s2.i1] “cifra secreta”` }), `lean ${label}: ${form}`);
    }
    isReadAsExcluded(inline(`- [s2.i1] ${form}: La cifra “cifra secreta”`), `inline item ${form}`);
    isReadAsExcluded(lean({ toggle: `${form}: [s2.i1] “cifra secreta”` }), `before the id: ${form}`);
    isReadAsExcluded(lean({ toggle: `[s2.i1] → ${form}: “cifra secreta”` }), `after the id: ${form}`);
  }
});

test("a control is read the same with its accents composed or decomposed, whether the whole page is read or one reader alone, with either line ending", () => {
  const forms = (text: string) => ["NFC", "NFD"].map((form) => text.normalize(form));
  for (const { label, out, back, toggle, depends } of CONTROLS) {
    for (const written of forms(out)) assert.equal(selectionOf(written), "meeting only", JSON.stringify(written));
    for (const written of forms(back)) assert.equal(selectionOf(written), "use", JSON.stringify(written));
    for (const written of forms(`${label}: ${out}`)) assert.equal(selectionOf(SELECTION_LINE.exec(written)?.[1] ?? ""), "meeting only", JSON.stringify(written));
    for (const written of forms(out)) {
      assert.match(`${written}: x`, TOKEN);
      assert.ok(controlLike(written) && holdsControl(written) && endsInControl(`Dinero ${written}`), JSON.stringify(written));
    }
    for (const written of forms(`(${depends} [s2])`)) assert.match(written, DEPENDS);
    const minutes = [
      inline(`${label}: ${out}\n- [s2.i1] La cifra “cifra secreta”`), inline(`- [s2.i1] ${out}: La cifra “cifra secreta”`),
      inToggle(lean({ toggle: `[s2] ${label}: ${out}\n[s2.i1] “cifra secreta”` }), toggle), inToggle(lean({ toggle: `${out}: [s2.i1] “cifra secreta”` }), toggle), inToggle(lean({ toggle: `[s2.i1] ${out}: “cifra secreta”` }), toggle),
    ];
    for (const page of minutes) for (const ending of ["\n", "\r\n"]) for (const written of forms(page)) isReadAsExcluded(written.replaceAll("\n", ending), `${out}, ${JSON.stringify(ending)}`);
    for (const page of [inline("- [s2.i1] La cifra “cifra secreta”", `Dinero ${out}`), inline(`- [s2.i1] «${out}»: La cifra “cifra secreta”`)]) for (const ending of ["\n", "\r\n"]) for (const written of forms(page)) {
      assert.equal(planOf(written.replaceAll("\n", ending)).ok, false, written);
    }
  }
  for (const word of [MINUTES_PREFIXES.track.es, MINUTES_PREFIXES.track.en]) for (const written of forms(`${word} — x`)) assert.match(written, TRACK);
});

test("a transcript with decomposed accents stops minutes that leave a passage out, never lets it in", () => {
  const minutes = lean({ toggle: "[s2] Selección: Solo la reunión\n[s2.i1] “cifra única”" });
  const transcript = "El plan es público.\n\nLa cifra única es zebra95.";
  assert.equal(planExtract(readSummary(minutes), transcript).ok, true);
  assert.equal(planExtract(readSummary(minutes), transcript.normalize("NFD")).ok, false);
});

test("an exception inside an excluded subject works in either form, and brings in only its own passage", () => {
  for (const out of ["Solo la reunión", "Meeting only"]) for (const back of ["Usar en el cerebro", "usar en el cerebro", "Use in brain"]) {
    const plan = planOf(inline(`Selección: ${out}\n- [s2.i1] La cifra “cifra secreta”`).replace("## [s1] Plan\n- [s1.i1]", `## [s1] Plan\nSelección: ${out}\n- [s1.i1] ${back}:`));
    assert.equal(plan.ok, true, JSON.stringify(plan.problems));
    assert.deepEqual(plan.copied.map((entry) => entry.n), [1], `${out} with ${back}`);
  }
  assert.deepEqual(["Usar en el cerebro", "Use in brain", "Solo la reunión", "Meeting only", "Usar en cerebro", "Reunión"].map(selectionOf), ["use", "use", "meeting only", "meeting only", null, null]);
});

const NEAR_MISSES = [
  "Solo reunión", "Solo la reunon", "Solo la reuinón", "Sola la reunión", "Slo la reunión", "Solo l reunión", "Solo la reunióm", "Sololareunión", "Solo-la-reunión", "Solo_la_reunión",
  "Solo la reunìon", "Solo la Reunıón", "S\u043elo la reunión", "*Solo* la reunión", "~~Solo la reunión~~", "🔒 Solo la reunión", "«Solo la reunión»", "Solo la reunión.", "Solo la reunión (privado)",
  "Solo en la reunión", "Solo para la reunión", "Solo de la reunión", "Solo esta reunión", "Solo nuestra reunión", "Solo las reuniones", "Solamente la reunión", "Únicamente la reunión",
  "Exclusivamente la reunión", "Nada más la reunión", "No usar en el cerebro",
];
const PLACES: Readonly<Record<string, (form: string) => string>> = {
  "an item with a colon": (form) => inline(`- [s2.i1] ${form}: La cifra “cifra secreta”`),
  "an item with a dash": (form) => inline(`- [s2.i1] ${form} — La cifra “cifra secreta”`),
  "an item with nothing between": (form) => inline(`- [s2.i1] ${form} La cifra “cifra secreta”`),
  "an item in brackets": (form) => inline(`- [s2.i1] La cifra (${form}) “cifra secreta”`),
  "an item after its quote": (form) => inline(`- [s2.i1] La cifra “cifra secreta” ${form}`),
  "a Selection line": (form) => inline(`Selección: ${form}\n- [s2.i1] La cifra “cifra secreta”`),
  "a misspelled Selection line": (form) => inline(`Selecion: ${form}\n- [s2.i1] La cifra “cifra secreta”`),
  "a Selection line with a dash": (form) => inline(`Selección - ${form}\n- [s2.i1] La cifra “cifra secreta”`),
  "a Selection heading": (form) => inline(`### Selección: ${form}\n- [s2.i1] La cifra “cifra secreta”`),
  "a line of its own": (form) => inline(`${form}\n- [s2.i1] La cifra “cifra secreta”`),
  "a title, in brackets": (form) => inline("- [s2.i1] La cifra “cifra secreta”", `Presupuesto (${form})`),
  "a title, after a dash": (form) => inline("- [s2.i1] La cifra “cifra secreta”", `Presupuesto — ${form}`),
  "a misspelled Selection line inside a Scope": (form) => inline(`- [s2.i1] La cifra “cifra secreta”\n<details><summary>Alcance</summary>\nNotas: una\nSelecion: ${form}\n</details>`),
  "the toggle's Selection line": (form) => lean({ toggle: `[s2] Selección: ${form}\n[s2.i1] “cifra secreta”` }),
  "the toggle's Selection line, misspelled": (form) => lean({ toggle: `[s2] Selecion: ${form}\n[s2.i1] “cifra secreta”` }),
  "the toggle's Selection line with no id": (form) => lean({ toggle: `Selecion: ${form}\n[s2.i1] “cifra secreta”` }),
  "a misspelled Selection line inside a readable Scope": (form) => lean({ line: `- La cifra [s2.i1]\n<details><summary>Alcance</summary>\nNotas: una\nSelecion: ${form}\n</details>` }),
  "a line of the toggle": (form) => lean({ toggle: `${form}\n[s2.i1] “cifra secreta”` }),
  "a quote entry, before the id": (form) => lean({ toggle: `${form}: [s2.i1] “cifra secreta”` }),
  "a quote entry, after the id": (form) => lean({ toggle: `[s2.i1] → ${form}: “cifra secreta”` }),
  "a quote entry with no colon": (form) => lean({ toggle: `[s2.i1] ${form} “cifra secreta”` }),
  "a quote entry, after the quote": (form) => lean({ toggle: `[s2.i1] “cifra secreta” ${form}` }),
  "a readable line": (form) => lean({ line: `- ${form}: La cifra [s2.i1]` }),
  "a readable title": (form) => lean({ title: `## Presupuesto (${form}) [s2]` }),
  "a readable heading": (form) => lean({ line: `### Selección: ${form}\n- La cifra [s2.i1]` }),
};

test("neither form, nor a near miss of «Solo la reunión», lets the private passage in, in any place it may be written", () => {
  for (const [place, make] of Object.entries(PLACES)) {
    for (const form of [...NEAR_MISSES, "Solo la reunión", "Meeting only", "🔒 Meeting only"]) keepsOut(make(form), `${place}, ${form}`);
  }
  for (const label of ["Privado", "Confidencial", "Secreto", "Excluir", "Omitir", "Fuera del cerebro", "Usar en el cerbero", "Solo para nosotros", "Solo la junta"]) {
    assert.equal(planOf(inline(`- [s2.i1] ${label}: La cifra “cifra secreta”`)).ok, false, label);
  }
});

const FIGURE = "- [s2.i1] La cifra “cifra secreta”";
const ENDS: Readonly<Record<string, (form: string) => string>> = {
  "the end of a title": (form) => inline(FIGURE, `Presupuesto ${form}`),
  "the end of a title, after a comma": (form) => inline(FIGURE, `Presupuesto, ${form}.`),
  "the end of a title, before a bracket": (form) => inline(FIGURE, `Presupuesto ${form} (privado)`),
  "the end of a title, before a comma": (form) => inline(FIGURE, `Presupuesto ${form}, privado`),
  "the end of a readable title": (form) => lean({ title: `## Presupuesto ${form} [s2]` }),
  "the end of a readable title, before a bracket": (form) => lean({ title: `## Presupuesto ${form} (privado) [s2]` }),
  "the end of an item's words": (form) => inline(`- [s2.i1] La cifra ${form} “cifra secreta”`),
  "the end of an item's words, before a comma": (form) => inline(`- [s2.i1] La cifra ${form}, de Ana “cifra secreta”`),
  "the end of an item": (form) => inline(`- [s2.i1] “cifra secreta” La cifra ${form}`),
  "the end of a readable line": (form) => lean({ line: `- La cifra ${form} [s2.i1]` }),
  "the end of a readable line, before a comma": (form) => lean({ line: `- La cifra ${form}, de Ana [s2.i1]` }),
  "the end of a quote entry's words": (form) => lean({ toggle: `[s2.i1] La cifra ${form} “cifra secreta” de Ana` }),
  "the end of a line of its own": (form) => inline(`Este tema es ${form} (privado)\n${FIGURE}`),
  "the end of a readable line of its own": (form) => lean({ line: `Este tema es ${form}\n- La cifra [s2.i1]` }),
};

function oneSlipFrom(phrase: string): string[] {
  const each = [...phrase].map((letter, at) => ({ letter, before: phrase.slice(0, at), after: phrase.slice(at + 1) })).filter(({ letter }) => letter !== " ");
  const swaps = each.filter(({ letter, after }) => after !== "" && after[0] !== letter).map(({ letter, before, after }) => `${before}${after[0]}${letter}${after.slice(1)}`);
  return [...new Set([
    ...each.flatMap(({ letter, before, after }) => [`${before}${after}`, `${before}${letter}${letter}${after}`, `${before}x${after}`]),
    ...swaps, ...[...phrase.matchAll(/ /g)].map(({ index }) => `${phrase.slice(0, index)}${phrase.slice(index + 1)}`),
    phrase.replaceAll(" ", ""), phrase.normalize("NFD").replace(/\p{M}/gu, ""),
  ])].filter((form) => form !== phrase);
}

test("one slip in any of the four phrases stops the input in every place a control can stand", () => {
  const places = Object.entries({ ...PLACES, ...ENDS });
  for (const phrase of CONTROLS.flatMap(({ out, back }) => [out, back])) {
    const slips = oneSlipFrom(phrase);
    assert.ok(slips.length > 3 * phrase.replaceAll(" ", "").length, phrase);
    for (const form of slips) for (const [place, make] of places) {
      const minutes = make(form);
      if (selectionOf(form) === null) assert.equal(planOf(minutes).ok, false, `${place}, ${form}`);
      else keepsOut(minutes, `${place}, ${form}`);
    }
  }
});

test("each phrase and its shortened and joined forms stop the input at the end of a title, an item or a line", () => {
  for (const form of [...CONTROLS.flatMap(({ out, back }) => [out, back]), "Solo reunión", "Sololareunión", "Solo la reuinón", "Solo la renuión", "Solo la reunino", "Meeting olny", "SOLO LA REUNIÓN 🔒", "Solo la reu nión", "Usar en el cere bro"]) {
    for (const [place, make] of Object.entries(ENDS)) assert.equal(planOf(make(form)).ok, false, `${place}, ${form}`);
  }
  for (const text of ["El plan de la reunión", "Lo que dijo la reunión", "Solo la región", "Solo la unión", "Con la reunión", "Toda la reunión", "Use of the brain", "How the brain is used", "Cómo usar el cerebro", "Planning meeting one", "Members only", "Board meetings only"]) {
    for (const [place, make] of Object.entries(ENDS)) if (!place.includes("line of its own")) assert.equal(planOf(make(text)).ok, true, `${place}, ${text}: ${JSON.stringify(planOf(make(text)).problems)}`);
  }
});

test("a control between two quotes, two slips after a quote, or joined and misspelled in quotation marks stops the input in both shapes", () => {
  const stops = (rest: string) => {
    for (const minutes of [inline(`- [s2.i1] ${rest}`), lean({ toggle: `[s2.i1] ${rest}` })]) assert.equal(planOf(minutes).ok, false, minutes);
  };
  for (const form of ["Solo para la reunión", "Solamente la reunión", "Solo la reunión", "Meeting only"]) {
    stops(`“cifra secreta” ${form} “La cifra” de Ana`);
    stops(`“cifra secreta” Nota. ${form} “La cifra” de Ana`);
  }
  for (const form of ["Metng only", "Meting onl", "Solo la renon"]) stops(`“cifra secreta” ${form}`);
  for (const form of ["Sololareuinón", "Usarenelcerebor", "Meetngonly"]) stops(`La cifra «${form}» “cifra secreta” de Ana`);
});

test("an item whose whole text before its quote is two letters from a phrase stops the input, and a longer sentence with it does not", () => {
  const item = (text: string) => planOf(inline(`- [s2.i1] ${text} “cifra secreta”`)).ok;
  assert.equal(item("Use in Brazil"), false);
  assert.equal(item("The use in Brazil"), true);
  assert.equal(item("Use in Brussels"), true);
});

test("a looser form of «Solo la reunión» at the end of a title, an item or a line stops the input, and a title's reason says how to write it either way", () => {
  for (const form of [
    "Solo en la reunión", "Solo para la reunión", "Solo de la reunión", "Solo esta reunión", "Solo para esta reunión", "Solo en esta reunión", "Solo nuestra reunión", "Solo las reuniones", "Solamente la reunión",
    "solamente la reunion", "Únicamente la reunión", "Exclusivamente la reunión", "Nada más la reunión", "No usar en el cerebro", "No usar en mi cerebro",
  ]) for (const [place, make] of Object.entries(ENDS)) {
    const { ok, problems } = planOf(make(form));
    assert.equal(ok, false, `${place}, ${form}`);
    if (place.includes("title")) assert.ok(problems.some(({ reason }) => /write .*Selección: Solo la reunión .*; to keep it, take those words out of the title/.test(reason)), JSON.stringify(problems));
  }
  for (const [place, make] of Object.entries(ENDS)) if (place !== "the end of a readable line of its own") assert.equal(planOf(make("en la reunión solo de Ana")).ok, true, place);
});

test("the English notice with its second sentence missing is still the notice", () => {
  for (const notice of ["All subjects included unless marked Meeting only.", "> All subjects included unless marked “Meeting only”"]) for (const minutes of [inline(FIGURE), lean({})]) {
    assert.deepEqual(planOf(`${notice}\n\n${minutes}`).copied.map((entry) => entry.n), [1, 2], notice);
  }
});

test("a dependency written nearly right stops the input instead of being lost", () => {
  for (const written of ["(depende del [s2])", "(dependen de [s2])", "(depende de [s2]).", "(depende de s2)", "(depende de la [s2])"]) {
    assert.equal(planOf(`## [s1] Plan\n- [s1.i1] El plan “plan es público” ${written}\n\n## [s2] Otro\nSelección: Solo la reunión\n- [s2.i1] La cifra “cifra secreta”\n`).ok, false, written);
  }
});

test("ordinary Spanish that holds the words of a control is not stopped", () => {
  for (const text of [
    "Selección de proveedor", "La reunión solo duró diez minutos", "Solo la versión corta se publica", "Comparte notas de solo la reunión con Bob", "Nadie usa el cerebro", "Solo faltan dos firmas",
    "Solución: comprar otra llave", "Reunión con Acme el lunes", "Sección 3 cerrada", "Elección del local", "El plan depende del proveedor (depende de Ana)",
  ]) {
    for (const minutes of [inline(`- [s2.i1] ${text} “cifra secreta”`), inline("- [s2.i1] La cifra “cifra secreta”", text), lean({ line: `- **Decidido:** ${text} [s2.i1]` }), lean({ title: `## ${text} [s2]` })]) {
      const plan = planOf(minutes);
      assert.equal(plan.ok, true, `${text}: ${JSON.stringify(plan.problems)}`);
    }
  }
});

const READ_MARKS: readonly (readonly [string, string])[] = [["“", "”"], ["\"", "\""], ["«", "»"], ["« ", " »"], ["„", "“"], ["„", "”"], ["‹", "›"]];
const UNREAD_MARKS: readonly (readonly [string, string])[] = [["‘", "’"], ["'", "'"], ["<<", ">>"], ["«", "”"], ["”", "”"], ["»", "«"], ["«", ""], ["", "»"], ["「", "」"], ["“un \"", "\" dos”"], ["\"un \"", "\" dos\""],
  ["❝", "❞"], ["❛", "❜"], ["❮", "❯"], ["״", "״"], ["〃", "〃"], ["˝", "˝"], ["⹂", "⹂"], ["⸂", "⸃"], ["《", "》"], ["〈", "〉"], ["⟨", "⟩"], ["⟪", "⟫"], ["『", "』"], ["〝", "〞"], ["﹁", "﹂"], ["＂", "＂"], ["｢", "｣"], ["‟", "”"], ["″", "″"], ["ʺ", "ʺ"], ["´", "´"], ["`", "`"]];

test("a quote is read the same in every kind of quotation mark, in both languages", () => {
  for (const { label, out, toggle } of CONTROLS) for (const [open, close] of READ_MARKS) {
    const quote = `${open}cifra secreta${close}`;
    const says = `${open}…${close} with ${out}`;
    for (const minutes of [inline(`- [s2.i1] La cifra ${quote}`), inToggle(lean({ toggle: `[s2.i1] ${quote}` }), toggle)]) {
      const plan = planOf(minutes);
      assert.deepEqual([plan.ok, plan.copied.map((entry) => entry.n)], [true, [1, 2]], `${says}: ${JSON.stringify(plan.problems)}`);
    }
    isReadAsExcluded(inline(`${label}: ${out}\n- [s2.i1] La cifra ${quote}`), says);
    isReadAsExcluded(inline(`- [s2.i1] ${out}: La cifra ${quote}`), says);
    isReadAsExcluded(inToggle(lean({ toggle: `[s2] ${label}: ${out}\n[s2.i1] ${quote}` }), toggle), says);
    isReadAsExcluded(inToggle(lean({ toggle: `${out}: [s2.i1] ${quote}` }), toggle), says);
  }
});

const SHARED = "El plan es público.\n\nLa cifra secreta es zebra95.\n\nOtra frase privada.";

test("a passage to leave out is never lost because of its quotation marks, even when an included item cites it too", () => {
  for (const { label, out, toggle } of CONTROLS) for (const [open, close] of [...READ_MARKS, ...UNREAD_MARKS]) for (const beside of ["“frase privada” ", "«frase privada» y ", "\"frase privada\", "]) {
    const quotes = `${beside}${open}cifra secreta${close}`;
    const shares = "- [s1.i2] Otra cosa “secreta es”";
    for (const minutes of [
      `## [s1] Plan\n- [s1.i1] El plan “plan es público”\n${shares}\n\n## [s2] Presupuesto\n${label}: ${out}\n- [s2.i1] La cifra ${quotes}\n`,
      inToggle(lean({ toggle: `[s1.i2] “secreta es”\n[s2] ${label}: ${out}\n[s2.i1] ${quotes}` }).replace("- El plan [s1.i1]", "- El plan [s1.i1]\n- Otra cosa [s1.i2]"), toggle),
      inToggle(lean({ line: "", toggle: `[s1.i2] “secreta es”\n${out}: [s2.i1] ${quotes}` }).replace("- El plan [s1.i1]", "- El plan [s1.i1]\n- Otra cosa [s1.i2]"), toggle),
    ]) for (const language of LANGUAGES) assert.equal(inLanguage(language, () => planExtract(readSummary(minutes), SHARED)).ok, false, minutes);
  }
});

test("a passage between the straight marks of two quotes is not lost, even when both quotes are placed", () => {
  for (const quotes of ["“frase\" cifra secreta \"privada”", "\"frase \"cifra secreta\" privada\""]) {
    const minutes = `## [s1] Plan\n- [s1.i1] El plan “plan es público”\n- [s1.i2] Otra cosa “secreta es”\n\n## [s2] Presupuesto\nSelección: Solo la reunión\n- [s2.i1] La cifra ${quotes}\n`;
    const plan = planExtract(readSummary(minutes), SHARED);
    assert.equal(plan.ok, false, quotes);
    assert.deepEqual(plan.problems.map((problem) => problem.code), ["SELECTION_UNMAPPABLE"], quotes);
  }
});

test("an apostrophe or a word in single quotation marks in an item to leave out is not a lost quote", () => {
  for (const text of ["Ana's figure", "La cifra 'grande' de Ana"]) isReadAsExcluded(inline(`Selección: Solo la reunión\n- [s2.i1] ${text} “cifra secreta”`), text);
});

test("a control in quotation marks is read on a Selection line, and stops the input anywhere else", () => {
  for (const { label, out, back } of CONTROLS) {
    for (const [open, close] of [["“", "”"], ["\"", "\""], ["«", "»"], ["« ", " »"]] as const) {
      isReadAsExcluded(inline(`${label}: ${open}${out}${close}\n- [s2.i1] La cifra “cifra secreta”`), `${open}${out}${close}`);
      isReadAsExcluded(lean({ toggle: `[s2] ${label}: ${open}${out}${close}\n[s2.i1] “cifra secreta”` }), `${open}${out}${close}`);
      assert.equal(selectionOf(`${open}${back}${close}`), "use");
    }
    for (const [open, close] of [...READ_MARKS, ...UNREAD_MARKS.slice(0, 9), ["`", "`"], ["*«", "»*"]] as const) for (const [place, make] of Object.entries(PLACES)) {
      for (const form of [out, `${out}.`, ...(open === "" || close === "" ? [] : [out.slice(0, -1), out.replace(" ", "")])]) keepsOut(make(`${open}${form}${close}`), `${place}, ${open}${form}${close}`);
    }
    for (const title of [`Presupuesto «${out}»`, `Presupuesto “${out}”`, `Presupuesto "${out}"`, `«Presupuesto» ${out}`]) {
      assert.equal(planOf(inline("- [s2.i1] La cifra “cifra secreta”", title)).ok, false, title);
      assert.equal(planOf(lean({ title: `## ${title} [s2]` })).ok, false, title);
    }
  }
  assert.equal(planOf(inline("- [s2.i1] Ana dijo “solo la reunión del lunes cuenta” “cifra secreta”")).ok, true, "a longer quote that holds the words is a quote");
});

test("the reason of a control in quotation marks holds the line and what to write, in the control's own language", () => {
  const says = (minutes: string, ...words: string[]) => {
    const { problems } = planOf(minutes);
    assert.ok(problems.some((problem) => words.every((word) => problem.reason.includes(word))), `${words.join(" and ")} in ${JSON.stringify(problems)}`);
  };
  for (const { label, out, toggle } of CONTROLS) {
    says(inline(`- [s2.i1] «${out}»: La cifra “cifra secreta”`), `[s2.i1] «${out}»: La cifra`, `write [s2.i1] ${out}: …`);
    says(lean({ toggle: `[s2.i1] "${out}": “cifra secreta”` }), `[s2.i1] "${out}"`, `write ${out}: [s2.i1] "…"`);
    says(lean({ toggle: `"${out}": [s2.i1] “cifra secreta”` }), `"${out}": [s2.i1]`, `write ${out}: [s2.i1] "…"`);
    says(lean({ line: `- La cifra "${out}" [s2.i1]` }), `La cifra "${out}"`, `write ${out}: [s2.i1] "…"`);
    says(inline("- [s2.i1] La cifra “cifra secreta”", `Dinero "${out}"`), `Dinero "${out}"`, `write ${label}: ${out} on the line under it`);
    says(lean({ title: `## Dinero "${out}" [s2]` }), `Dinero "${out}"`, `write [s2] ${label}: ${out} in the ${toggle} toggle`);
  }
  says(lean({ toggle: "[s2] Selección: Solo la reunión\n[s2.i1] “plan es público” “cifra secreta" }), "“cifra secreta", "write each of its quotes as \"…\"");
});

test("a title that ends in the control stops the input and says what to write; its words elsewhere in a title are the title", () => {
  const titled = (title: string) => [inline("- [s2.i1] La cifra “cifra secreta”", title), lean({ title: `## ${title} [s2]` }), lean({ title: `## [s2] ${title}` })];
  for (const { label, out } of CONTROLS) {
    for (const title of [`Dinero ${out}`, `Dinero ${out.toLowerCase()}`, `Dinero ${out}.`, `Dinero - ${out}`, `Dinero, ${out}`, `Dinero *${out}*`, `Dinero ${out.replaceAll(" ", "\u00a0")}`, `Dinero ${out.replaceAll(" ", "-")}`]) for (const minutes of titled(title)) {
      keepsOut(minutes, title);
      const { problems } = planOf(minutes);
      assert.ok(problems.some((problem) => problem.reason.includes(`${label}: ${out}`)), `${title}: ${JSON.stringify(problems)}`);
    }
  }
  for (const title of ["Dinero Solo la reunion", "Dinero Sólo la reunión", "Dinero Solo la reunon", "Money Meetng only", "Money Meeting ony"]) for (const minutes of titled(title)) assert.equal(planOf(minutes).ok, false, title);
  for (const title of [
    "The meeting only covered prices", "Why the meeting only lasted an hour", "Planning meeting one", "Board meetings only", "Members only", "Meeting on Monday", "Notes on how the brain is used",
    "La reunión solo duró una hora", "Lo que solo la reunión de marzo decidió", "Resumen de toda la reunión", "Después de la reunión", "Solo para socios",
  ]) for (const minutes of titled(title)) {
    const plan = planOf(minutes);
    assert.deepEqual([plan.ok, plan.copied.map((entry) => entry.n)], [true, [1, 2]], `${title}: ${JSON.stringify(plan.problems)}`);
  }
});

test("Meeting only misspelled with no colon stops the input, and ordinary words near it do not", () => {
  for (const form of ["Meetng only", "Metting only", "Meeting onl", "Meeting olny", "Meeitng only", "Meetin only", "meeting-onyl", "Meetng only,"]) {
    for (const [place, make] of Object.entries(PLACES).filter(([name]) => ["an item with nothing between", "a line of its own", "a line of the toggle", "a quote entry with no colon"].includes(name))) {
      keepsOut(make(form), `${place}, ${form}`);
      assert.equal(planOf(make(form)).ok, false, `${place}, ${form}`);
    }
  }
  for (const text of [
    "Meetings only on Fridays from May", "Melting only the chocolate", "Meeting on Monday", "Meeting one was short", "Meeting Ana on Friday", "Meeting early next week", "Getting only two quotes", "Setting only the date",
    "Betting only on Acme", "Letting only Ana sign", "Meeting our deadline", "Meeting nobody", "The meeting only lasted an hour", "Greeting only the guests", "Heating only the hall",
  ]) for (const minutes of [inline(`- [s2.i1] ${text} “cifra secreta”`), inline("- [s2.i1] La cifra “cifra secreta”", text), lean({ line: `- ${text} [s2.i1]` }), lean({ title: `## ${text} [s2]` })]) {
    const plan = planOf(minutes);
    assert.deepEqual([plan.ok, plan.copied.map((entry) => entry.n)], [true, [1, 2]], `${text}: ${JSON.stringify(plan.problems)}`);
  }
});

const HELP_LINES = [
  "To leave a subject out, change its line to Selection: Meeting only. To leave one item out, write Meeting only: at its start. Nothing is added to the brain until you set Reviewed.",
  ...["Reviewed", "Ready"].map((status) => `Tick the quick follow-ups you've done: the ones left unticked become Tasks when you set ${status}. To leave a subject out, open For the brain and change its line to Selection: Meeting only. To leave one item out, write Meeting only: at the start of its quote line there. Nothing is added to the brain until you set ${status}.`),
  "Marca las acciones rápidas que ya hiciste: las que queden sin marcar serán tareas. Para dejar fuera un tema, abre Para el cerebro y cambia su línea a Selección: Solo la reunión. Para dejar fuera un punto, escribe Solo la reunión: al principio de su línea de citas. Nada entra en el cerebro hasta que la marques como Listo.",
];

test("the Meetings template's own help line stops nothing, beside the notice or alone, and a real control under it still works", () => {
  for (const help of HELP_LINES) for (const above of [help, `> *${help}*`, `${SELECTION.notice.en}\n${help}`, `${SELECTION.notice.es} ${help}`]) {
    for (const minutes of [inline("- [s2.i1] La cifra “cifra secreta”"), lean({})]) {
      const plan = planOf(`${above}\n\n${minutes}`);
      assert.deepEqual([plan.ok, plan.copied.map((entry) => entry.n)], [true, [1, 2]], `${above}: ${JSON.stringify(plan.problems)}`);
    }
    isReadAsExcluded(`${above}\n\n${inline("Selección: Solo la reunión\n- [s2.i1] La cifra “cifra secreta”")}`, above);
    isReadAsExcluded(`${above}\n\n${lean({ toggle: "[s2] Selection: Meeting only\n[s2.i1] “cifra secreta”" })}`, above);
  }
});

test("a dependency written in quotation marks stops the input", () => {
  for (const { label, out, depends } of CONTROLS) for (const [open, close] of READ_MARKS) {
    const minutes = `## [s1] Plan\n- [s1.i1] El plan “plan es público” (${depends} ${open}[s2]${close})\n\n## [s2] Otro\n${label}: ${out}\n- [s2.i1] La cifra “cifra secreta”\n`;
    assert.equal(planOf(minutes).ok, false, minutes);
  }
});

const NOTICES: Readonly<Record<string, string>> = {
  English: SELECTION.notice.en,
  Spanish: SELECTION.notice.es,
  "both, on one line": `${SELECTION.notice.en} ${SELECTION.notice.es}`,
  "both, on two lines": `${SELECTION.notice.es}\n${SELECTION.notice.en}`,
  "in quotation marks": SELECTION.notice.es.replace("Solo la reunión", "«Solo la reunión»"),
  "English, in quotation marks": SELECTION.notice.en.replace("Meeting only", "“Meeting only”"),
  "with an icon": `💡 ${SELECTION.notice.es}`,
  "wrapped in a quote": SELECTION.notice.es.replace("como Solo", "como\n> Solo").replace(/^/, "> "),
  "in bold": SELECTION.notice.es.replace("Solo la reunión", "**Solo la reunión**"),
  "edited: excepto, Márcalo, Ready": "Se incluyen todos los temas excepto los marcados como «Solo la reunión». Márcalo como Ready para confirmar.",
  "edited: no accents": "Se incluyen todos los temas salvo los marcados como solo la reunion. Marcala como listo para confirmar",
  "edited: the end in bold, no comma": "Se incluyen todos los temas salvo los marcados como Solo la reunión. Para confirmar cambia el estado a **Listo**.",
  "edited: the end wrapped, Ready": "> Se incluyen todos los temas salvo los marcados como Solo la reunión. Para confirmar, cambia su\n> estado a «Ready»",
  "edited: the end as it was before": "Se incluyen todos los temas salvo los marcados como Solo la reunión. Márcala como Listo para confirmar.",
  "edited: a colon": "Se incluyen todos los temas salvo los marcados como: Solo la reunión. Ponla en Listo para confirmar.",
  "edited: the first sentence alone": "Se incluyen todos los temas salvo los marcados como Solo la reunión.",
  "edited: the end rewritten": "Se incluyen todos los temas salvo los marcados como Solo la reunión. Cuando termines, avísame.",
};

test("the notice is never read as a selection, in either language, in both together or edited by a person", () => {
  for (const [name, notice] of Object.entries(NOTICES)) {
    for (const minutes of [`${notice}\n\n${inline("- [s2.i1] La cifra “cifra secreta”")}`, lean({ above: notice }), lean({ toggle: `[s2.i1] “cifra secreta”\n${notice}` })]) {
      const plan = planOf(minutes);
      assert.equal(plan.ok, true, `${name}: ${JSON.stringify(plan.problems)}`);
      assert.deepEqual(plan.copied.map((entry) => entry.n), [1, 2], `${name}: both subjects are included`);
    }
  }
});

test("a real «Solo la reunión» beside the notice still keeps its subject out", () => {
  for (const [name, notice] of Object.entries(NOTICES)) for (const form of ["Solo la reunión", "Meeting only"]) {
    const says = `${name}, with ${form}`;
    isReadAsExcluded(inline(`Selección: ${form}\n${notice}\n- [s2.i1] La cifra “cifra secreta”`), says);
    isReadAsExcluded(inline(`${notice}\nSelección: ${form}\n- [s2.i1] La cifra “cifra secreta”`), says);
    isReadAsExcluded(lean({ above: notice, toggle: `[s2] Selección: ${form}\n${notice}\n${form}: [s2.i1] “cifra secreta”` }), says);
    keepsOut(inline(`${notice} ${form}\n- [s2.i1] La cifra “cifra secreta”`), `${says}, on the notice's line`);
    keepsOut(inline(`${notice} Selección: ${form}\n- [s2.i1] La cifra “cifra secreta”`), `${says}, a Selection line on the notice's line`);
  }
});

test("a notice edited to name a subject stops the input", () => {
  for (const notice of [
    "Se incluyen todos los temas salvo Presupuesto, marcado como Solo la reunión. Para confirmar, cambia su estado a Listo.",
    "Se incluyen todos los temas salvo los marcados como Solo la reunión: Presupuesto.",
    "Se incluyen todos los temas salvo los marcados como Solo la reunión y Presupuesto.",
  ]) assert.equal(planOf(`${notice}\n\n${inline("- [s2.i1] La cifra “cifra secreta”")}`).ok, false, notice);
});

test("Spanish minutes give the same plan as the English ones, and pass the agent's check, with the setting in either language", () => {
  const transcript = read(`${FIXTURES}/transcript.md`);
  for (const name of ["lean-summary", "divided-summary"]) {
    const english = read(`${FIXTURES}/${name}.md`);
    const spanish = toSpanish(english);
    assert.match(spanish, /<summary>Para el cerebro<\/summary>/);
    for (const language of LANGUAGES) inLanguage(language, () => {
      assert.deepEqual(checkMinutes(spanish, transcript, false), checkMinutes(english, transcript, false));
      const readable = readSummary(spanish).readable!;
      assert.deepEqual(readable.map((item) => item.prefix), readSummary(english).readable!.map((item) => item.prefix));
      assert.equal(readable.find((item) => item.id === "s1.i4")?.text, "En espera de Ben: confirm the soil delivery date by Wednesday");
    });
  }
  assert.equal(readSummary(toSpanish(read(`${FIXTURES}/lean-summary.md`)).replace("En espera de Ben", "En espera del proveedor")).readable!.find((item) => item.id === "s1.i4")?.name, "proveedor");
});

test("the program writes the extract of Spanish minutes without the private passage, with the setting in either language", async (context) => {
  for (const language of LANGUAGES) {
    const dir = await fixtureCopy(context);
    const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
    config.settings = { ...config.settings, language };
    await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
    const [summary, transcript] = [join(dir, "..", "summary.md"), join(dir, "..", "transcript.md")];
    await writeFile(transcript, TRANSCRIPT);
    const extract = async (minutes: string) => {
      await writeFile(summary, minutes);
      return brain(["source", "extract-plan", "--page", "7a7b0000-0000-4000-8000-0000000000cd", "--summary", summary, "--transcript", transcript, "--brain", dir, "--json"]);
    };
    for (const form of ["Solo la reunión", "Meeting only"]) {
      const { json } = await extract(lean({ above: SELECTION.notice.es, toggle: `[s2] Selección: ${form}\n[s2.i1] “cifra secreta”` }));
      assert.equal(json.data.ok, true, JSON.stringify(json.data.problems));
      assert.match(json.data.body, /plan es público/);
      assert.doesNotMatch(json.data.body, PRIVATE);
      assert.equal(json.data.selection.find((entry: { id: string }) => entry.id === "s2").effective, "meeting only", "what is stored stays in English");
    }
    const { json } = await extract(lean({ toggle: "[s2] Selección: Solo la reunon\n[s2.i1] “cifra secreta”" }));
    assert.deepEqual([json.data.ok, json.data.body], [false, null]);
  }
});

const ADDED = ["Sin título", "Captura sin título", "Página nueva", "Nueva página"];

test("each Spanish default title is no text between any spaces, and a real title that holds its words is text", () => {
  for (const title of ADDED) {
    assert.ok(DEFAULT_TITLES.includes(title), title);
    for (const written of [title, title.toUpperCase(), ` ${title}\t\n`, title.replaceAll(" ", "\u00a0"), title.replaceAll(" ", "\u2003 "), `\u200b${title}\ufeff`, title.normalize("NFD"), `${title}\n\n<empty-block/>\n`]) assert.ok(isNoText(written), JSON.stringify(written));
    for (const written of [`${title} de Rosa`, `La ${title}`, title.replace(" ", "\n"), `${title}\n\nLa puerta no cierra.`, `${title} 2`]) assert.ok(!isNoText(written), JSON.stringify(written));
  }
});

test("a Ready row with a Spanish default title is a row with no name", () => {
  for (const title of ADDED) {
    const rows = new ReadyRows();
    rows.add("inbox", { id: "e1000000-0000-4000-8000-000000000001", last_edited_time: "2026-12-10T09:00:00Z", created_time: "2026-12-10T08:00:00Z" }, { "Brain Status": "Ready" }, title, "/rows/0");
    assert.equal(rows.ready()[0]?.default_name, true, title);
  }
});

test("unnamed files with a Spanish default title are distinct sources, and a second processing adds nothing", async (context) => {
  const dir = await fixtureCopy(context);
  const create = async (n: number, title: string, file: string) => {
    const input = join(dir, "..", "note.json");
    await writeFile(input, JSON.stringify({ notes: [{ type: "source", title: `Capture ${n}`, file_date: "2026-12-10", frontmatter: { source_key: `notion:e1000000-0000-4000-8000-${String(n).padStart(12, "0")}`, kind: "capture", file_name: file }, body: `${title}\n` }] }));
    const run = await brain(["note", "new", "--input", input, "--brain", dir, "--now", "2026-12-10T09:00:00Z", "--json"]);
    assert.equal(run.code, 0, run.stdout);
    return run.json.data;
  };
  for (const [index, title] of ADDED.entries()) {
    const first = await create(2 * index + 1, title, "enero.pdf");
    assert.equal(first.created.length, 1, title);
    assert.equal((await create(2 * index + 2, title, "febrero.pdf")).created.length, 1, `${title}: another file is another source`);
    assert.deepEqual((await create(2 * index + 1, title, "enero.pdf")).skipped, [{ input_index: 0, reason: "DUPLICATE_SOURCE", existing: first.created[0].id }]);
  }
});

test("a transcript file with no name is a meeting in the language of the setting, and a long name fits", () => {
  const modified = new Date(2026, 11, 3, 9);
  assert.deepEqual(LANGUAGES.map((language) => inLanguage(language, () => nameAndDate("2026-12-02.vtt", modified).name)), ["Meeting 2026-12-02", "Reunión 2026-12-02"]);
  assert.equal([...inLanguage("es", () => nameAndDate(`${"reunión ".repeat(40)}.txt`, modified).name)].length <= 120, true);
  assert.deepEqual(LANGUAGES.map((language) => meetingRow("sha256:x", "A", "2026-12-02", "Hola.", { notion: { language } }).body), ["Transcript", "Transcripción"].map((title) => `<details><summary>${title}</summary>\n\nHola.\n\n</details>`));
});

const promptOf = (path: string): string => /```text\n([\s\S]*?)\n```/.exec(read(path))![1]!;

test("the Spanish minutes prompt writes the words that are read, and has every part of the English one", async () => {
  assert.ok((await stat(join(ROOT, "notion/es/minutes-format.md"))).isFile());
  const [english, spanish] = [promptOf("notion/minutes-format.md"), promptOf("notion/es/minutes-format.md")];
  const words = [...Object.values(MINUTES).filter((word) => word !== MINUTES.transcript), ...Object.values(MINUTES_PREFIXES), ...Object.values(SCOPE), ...Object.values(SELECTION)];
  for (const word of words) {
    assert.ok(english.includes(word.en), word.en);
    assert.ok(spanish.includes(word.es), word.es);
  }
  const ids = (text: string) => [...text.matchAll(/\[[sq]\d+(?:\.iN?\d*)?\]/g)].map(([id]) => id);
  assert.deepEqual(ids(spanish), ids(english), "the same ids in the same places");
  assert.equal(spanish.split("\n").length, english.split("\n").length, "line for line");
  assert.doesNotMatch(spanish, /Meeting only|Use in brain|Selection:|For the brain|Waiting On/);
});

test("minutes written as the Spanish prompt's own examples say are read", () => {
  const prompt = promptOf("notion/es/minutes-format.md");
  const example = (start: string): string => prompt.split("\n").find((line) => line.startsWith(start))!;
  const minutes = [
    `## ${MINUTES.in_one_line.es}`, "---", "El plan sigue.", "", `## ${MINUTES.quick_follow_ups.es}`, "---", example("- [ ] "), "", "## Plan [s1]", "---",
    example("- La página de precios"), example(`- **${MINUTES_PREFIXES.decided.es}:** el`), "", "<details>", `<summary>${MINUTES.for_the_brain.es}</summary>`, SELECTION.notice.es,
    example(`[s1] ${SELECTION.selection.es}`), "[s1.i1] “plan es público”", "[s1.i2] “cifra secreta”", "</details>",
  ].join("\n");
  const check = checkMinutes(minutes, TRANSCRIPT, false);
  assert.deepEqual([check.ok, check.items, check.passing, check.follow_ups], [true, 2, 2, 1], JSON.stringify(check));
});
