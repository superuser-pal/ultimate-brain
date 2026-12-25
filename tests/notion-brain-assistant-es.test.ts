import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { label, notionManifest } from "../src/lib/notion-manifest.ts";
import { readSummary } from "../src/lib/lean-minutes.ts";
import { parseSummary, planExtract } from "../src/lib/selection.ts";
import { MINUTES, MINUTES_PREFIXES, MONTHS, NOTION_TEXT, PHRASES, REPORT, SCOPE, SELECTION, WEEKLY, type Word } from "../src/text/words.ts";

const { parseSkills } = await import(new URL("../scripts/skills-pages-check.mjs", import.meta.url).href);

const NOTION = join(import.meta.dirname, "..", "notion");
const read = (path: string): string => readFileSync(join(NOTION, path), "utf8");
interface Skill { name: string; line: string; text: string; inBody: boolean }
const skillsOf = (folder: string): Skill[] => parseSkills(read(join(folder, "brain-assistant.md")), (file: string) => read(join(folder, file)));
const instructionsOf = (path: string, heading: string): string => /```text\n([\s\S]*?)\n```/.exec(read(path).split(`\n${heading}\n`)[1]!)![1]!;

const ENGLISH = skillsOf("");
const SPANISH = skillsOf("es");
const NAMES: Readonly<Record<string, string>> = {
  Today: "Hoy", "Check minutes": "Revisar notas", Prep: "Preparar reunión", "Weekly review": "Revisión semanal", "Plan check": "Revisar plan",
  "Tidy capture": "Refinar captura", "Voice summary": "Resumen de voz", "Clean email": "Limpiar correo", "Write up": "Redactar",
  "Refresh report": "Actualizar reporte", "Write minutes": "Escribir notas",
};
const PAGES: Readonly<Record<string, string>> = { "Brain Data": "Datos del cerebro", "How it works": "Cómo funciona" };

interface Pair { name: string; en: string; es: string }
const pairs: readonly Pair[] = [
  { name: "Instructions", en: instructionsOf("brain-assistant.md", "## Instructions"), es: instructionsOf("es/brain-assistant.md", "## Instrucciones") },
  ...ENGLISH.map((skill, index) => ({ name: skill.name, en: skill.inBody ? skill.line : `${skill.line}\n${skill.text}`, es: SPANISH[index]!.inBody ? SPANISH[index]!.line : `${SPANISH[index]!.line}\n${SPANISH[index]!.text}` })),
];
const lines = pairs.flatMap(({ name, en, es }) => {
  const spanish = es.split("\n");
  return en.split("\n").map((line, index) => ({ at: `${name}, line ${index + 1}`, name, en: line, es: spanish[index] ?? "" }));
});

const whole = (text: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");
const holds = (line: string, text: string): boolean => whole(text).test(line);
const count = (line: string, text: string): number => line.match(whole(text))?.length ?? 0;

test("the Spanish set has the same skills in the same order, and the same lines, steps and ids in each text", () => {
  assert.deepEqual(ENGLISH.map((skill) => skill.name), Object.keys(NAMES));
  assert.deepEqual(SPANISH.map((skill) => skill.name), Object.values(NAMES));
  const shape = (text: string) => ({
    lines: text.split("\n").length,
    steps: text.split("\n").map((line) => /^(?: {3})?(?:\d+[ab]?\.|-|#+)(?= )/.exec(line)?.[0] ?? (line === "" ? "" : "text")),
    ids: [...new Set([...text.matchAll(/\[(?:q\d*|s\d+(?:\.i[N\d]+)?)\]|(?<![\p{L}\d])[AUC]1(?!\d)/gu)].map(([id]) => id))].sort(),
  });
  for (const { name, en, es } of pairs) assert.deepEqual(shape(es), shape(en), name);
});

test("both Instructions ask for an answer in the language of the question", () => {
  assert.match(pairs[0]!.en, /\nRules:\n- Answer in the language I write in\./);
  assert.match(pairs[0]!.es, /\nReglas:\n- Responde en el idioma en que te escribo\./);
});

test("where the Spanish says the next catch-up applies the ticks, it says a changed fact may wait; the English gets it with CC-622", () => {
  const applied = lines.filter(({ en }) => /the next catch-up applies/.test(en));
  assert.deepEqual(applied.map(({ name }) => name), ["Instructions", "Weekly review"]);
  for (const { at, es } of applied) assert.match(es, /el próximo Ponte al día (?:lo aplica|aplica lo que marcaste); un dato que cambia puede esperar a (?:mi|tu) próxima sesión en Claude Code o Codex\./, at);
});

test("this week's review is found by its name in either language, by the rule and by the step of both texts", () => {
  const names = [`${WEEKLY.week_of.en} `, `${WEEKLY.week_of.es} `];
  const rules = lines.filter(({ en }) => en.startsWith("- Answer in the language I write in."));
  const steps = lines.filter(({ name, en }) => name === "Weekly review" && en.startsWith("1. Find the review:"));
  assert.deepEqual([rules.length, steps.length], [1, 1]);
  for (const { at, en, es } of [...rules, ...steps]) for (const name of names) for (const text of [en, es]) assert.ok(text.includes(name), `${at}: ${name}`);
});

type Entry = Parameters<typeof label>[0];
function labels(): { en: string; es: string }[] {
  const found: { en: string; es: string }[] = [];
  const add = (entry: Entry) => found.push({ en: label(entry), es: label(entry, "es") });
  for (const database of notionManifest().databases.filter((entry) => entry.retired === undefined)) {
    add(database);
    for (const property of database.properties) { add(property); for (const option of property.options ?? []) add(option); }
  }
  for (const page of notionManifest().pages) if (page.kind === "template") for (const section of page.sections) add(section);
  return found;
}
const LABELS = labels();
const LONGER = ["Notion Brain Assistant", "Ultimate Brain", ...Object.keys(PAGES), ...Object.keys(NAMES).filter((name) => name !== "Today" && name !== "Prep"),
  ...[SELECTION, MINUTES, SCOPE, REPORT].flatMap((group) => Object.values(group as Record<string, Word>).map((word) => word.en)).filter((name) => name.includes(" "))];
const NO_NAME = [
  "Other databases", "Draft the plan", "Keep answers", "Keep every", "Keep the sender", "Name the Space", "Report differences", "Ask me", "Ask first",
  "Open questions", "Open tasks", "Write only", "Write every", "Write the", "Write \"", "Write it", "Start each", "Start the text",
  "There is no Decisions or Questions database", "There is no Decisions database", "\"What changed\"", "summarise What changed", "Task analysis", "Mark Reviewed to confirm", "\"My actions\" instead of Quick follow-ups and Tasks",
  "(on the Inbox with Kind Report before 0.9.1)",
];

test("each property, option, database and section the English names is the manifest's Spanish label on the same line", () => {
  const missing: string[] = [];
  const names = [...new Set(LABELS.map((entry) => entry.en))].sort((a, b) => b.length - a.length);
  let checked = 0;
  for (const { at, en, es } of lines) {
    let rest = [...NO_NAME, ...LONGER].reduce((text, phrase) => text.replaceAll(phrase, "·"), en);
    for (const name of names) {
      const named = count(rest, name);
      if (named === 0) continue;
      rest = rest.replace(whole(name), "·");
      checked += 1;
      const spanish = [...new Set(LABELS.filter((entry) => entry.en === name).map((entry) => entry.es))];
      const written = spanish.reduce((sum, each) => sum + count(es, each), 0);
      if (written < named) missing.push(`${at}: ${name} → ${spanish.join(" or ")}, ${written} of ${named}`);
    }
  }
  assert.deepEqual(missing, []);
  assert.ok(checked > 150, `${checked} names checked`);
});

test("each skill, page and phrase to say that the English names has its Spanish name on the same line", () => {
  const phrases: [string, string][] = [[PHRASES.what_needs_my_decision.en, PHRASES.what_needs_my_decision.es], ["\"weekly review\"", `«${PHRASES.weekly_review.es}»`]];
  for (const { at, en, es } of lines) {
    for (const [english, spanish] of [...Object.entries(NAMES), ...Object.entries(PAGES), ...phrases]) {
      if (english === "Prep" || !holds(en, english)) continue;
      assert.ok(es.includes(spanish), `${at}: ${english} → ${spanish}`);
    }
  }
});

const EARLIER_MINUTES = /^- Earlier \(0\.9\.x\)|^2b\. Earlier/;
const QUOTED_FROM_0_14 = "In one line: ...";
const READ_BACK: Readonly<Record<string, readonly Word[]>> = {
  Instructions: [WEEKLY.your_note],
  "Check minutes": [
    ...Object.values(SELECTION).filter((word) => word !== SELECTION.depends_on), ...Object.values(MINUTES).filter((word) => word !== MINUTES.transcript),
    ...Object.values(MINUTES_PREFIXES), ...Object.values(SCOPE),
  ],
  Prep: [REPORT.open],
  "Weekly review": [
    WEEKLY.week_of, WEEKLY.your_week, WEEKLY.clean_up, WEEKLY.in_short, WEEKLY.highlights, WEEKLY.focus_first, WEEKLY.actions, WEEKLY.waiting_for_you, WEEKLY.already_cleaned,
    WEEKLY.for_you_to_tick, WEEKLY.show_the_change, WEEKLY.your_note, MONTHS.nov,
  ],
  "Tidy capture": [MINUTES.transcript],
  "Voice summary": [SELECTION.meeting_only, SELECTION.use_in_brain, SELECTION.selection, MINUTES.transcript, MINUTES_PREFIXES.track],
  "Clean email": [MINUTES.transcript, MONTHS.dec],
  "Write up": [NOTION_TEXT.proposed_revision],
  "Refresh report": [NOTION_TEXT.proposed_refresh, REPORT.timeline, REPORT.gaps],
};

test("each word the brain reads back is written exactly as words.ts has it, on the line where the English has it", () => {
  for (const [name, words] of Object.entries(READ_BACK)) {
    for (const word of words) {
      const own = lines.filter((line) => line.name === name && !EARLIER_MINUTES.test(line.en) && holds(line.en, word.en) && (!Object.values<Word>(SCOPE).includes(word) || line.en.includes("\"Scope\"")));
      assert.ok(own.length > 0, `${name} names ${word.en} in English`);
      for (const { at, en, es } of own) {
        const spanish = es.replace(QUOTED_FROM_0_14, "·");
        const wanted = count(en.replace(QUOTED_FROM_0_14, "·"), word.en);
        assert.ok(count(spanish, word.es) >= wanted, `${at}: ${word.en} → ${word.es}, ${count(spanish, word.es)} of ${wanted}`);
      }
    }
  }
  assert.ok(SPANISH.find((skill) => skill.name === "Resumen de voz")!.text.includes(`«${SELECTION.notice.es}»`), "the notice, whole");
});

test("the Spanish texts have no other form of the two words that keep text out and let it in", () => {
  const forms = lines.flatMap(({ es }) => [...es.matchAll(/s[oó]lo (?:\p{L}+ )?reuni[oó]n|reuni[oó]n s[oó]lo|us(?:ar|a|e|o) en (?:\p{L}+ )?cerebro/giu)].map(([form]) => form));
  assert.deepEqual([...new Set(forms)].sort(), [SELECTION.meeting_only.es, SELECTION.use_in_brain.es]);
});

test("the check of the minutes shows the words on an item without quotation marks, as the brain reads them", () => {
  const check = SPANISH.find((skill) => skill.name === NAMES["Check minutes"])!.text;
  const shown = /así: (Solo la reunión: \[s1\.i2\] "cita")\. Escríbelas siempre sin comillas/.exec(check)?.[1];
  assert.ok(shown);
  const read = (item: string) => {
    const page = [
      "## Precios [s1]", "- El precio sube en mayo. [s1.i1]", "- **Decidido:** el tope [s1.i2]",
      `<details><summary>${MINUTES.for_the_brain.es}</summary>`, SELECTION.notice.es, "[s1] Selección: Usar en el cerebro", "[s1.i1] \"El precio sube en mayo\"", item, "</details>",
    ].join("\n");
    const { ok, copied } = planExtract(readSummary(page), "El precio sube en mayo.\n\nEl tope son mil euros.");
    return { ok, copied: copied.map(({ text }) => text) };
  };
  const line = shown.replace("cita", "El tope son mil euros");
  assert.deepEqual(read(line), { ok: true, copied: ["El precio sube en mayo."] });
  assert.equal(read(line.replace("Solo la reunión:", "«Solo la reunión:»")).ok, false);
  for (const { at, es } of lines) assert.doesNotMatch(es, /[«"“](?:Solo la reunión|Usar en el cerebro):?[»"”]:? ?\[s\d|\[s\d+\.i\d+\] ?[«"“](?:Solo la reunión|Usar en el cerebro)/, at);
});

const ENGLISH_MINUTES = ["For the brain", "Quick follow-ups", "Decided:", "In one line: ...", "Mark Reviewed to confirm.", "Selection:", "My actions", "Tasks", "Scope", "Meeting only"];
const ENGLISH_WEEK = ["Week of", "Your week", "Clean-up", "What changed", "Task analysis", "What needs your decision"];
const KNOWN = [
  ...LABELS.map((entry) => entry.es), ...Object.values(NAMES), ...Object.values(PAGES), ...ENGLISH_MINUTES, ...ENGLISH_WEEK,
  ...[SELECTION, MINUTES, MINUTES_PREFIXES, SCOPE, WEEKLY, REPORT, NOTION_TEXT].flatMap((group) => Object.values(group as Record<string, Word>).map((word) => word.es)),
  "Notion Brain Assistant", "Ultimate Brain", "Claude Code", "Codex", "Notion AI", "Notion", "Qué decirle a tu agente", "Atrasado", "Aceptar",
  "Propósito", "Contenido principal", "Preguntas abiertas", "Texto anterior", "Compromisos", "Ideas por explorar", "Nota de voz",
  "Tomás Vidal", "Lucía Fernández", "Quarry", "9 Nov 2026", "Redactar el plan", "Documento", "Teams", "Zoom", "Meet", "Cc", "De/Enviado/Para/Asunto", "AAAA-MM-DD", "UNA", "UN", "REPETICIÓN", "PRIMERA",
].sort((a, b) => b.length - a.length);

test("the Spanish texts name nothing with a capital letter that isn't a known name", () => {
  const unknown: string[] = [];
  for (const { at, es } of lines) {
    const rest = KNOWN.reduce((text, name) => text.replace(whole(name), "·"), es);
    for (const match of rest.matchAll(/(?<=[\p{Ll}\p{N},;·)»] )\p{Lu}[\p{L}]+(?: \p{L}+)?/gu)) unknown.push(`${at}: ${match[0]}`);
  }
  assert.deepEqual(unknown, []);
});

test("no English control or product word is left in what the Spanish skills write", () => {
  for (const { at, es } of lines) {
    assert.doesNotMatch(es, /Use in brain|Waiting On|Proposed re|Brain Status|Ready(?! to confirm)|Project brief|Decision log|Listo para leer/, at);
    if (/Meeting only/.test(es)) assert.match(at, /^Check minutes/);
  }
});

const TRANSCRIPT = "Hoy hablé con Marta del local nuevo.\n\nMe comprometo a enviar el contrato firmado a Marta el lunes.\n\nQuizá debería buscar un local más grande para el año próximo.";

function voicePage(skill: Skill, selection: (text: string) => string = (text) => text): string {
  const all = skill.text.split("\n");
  const start = all.findIndex((line) => line.startsWith("## [s1]"));
  const [subject, chosen, highlights, commitments, ideas] = all.slice(start, start + 5) as [string, string, string, string, string];
  const notice = /[«"]([^«"]*(?:a Listo|to confirm)\.)[»"]/.exec(skill.text)![1]!;
  return [
    notice, subject, selection(chosen), highlights, "[s1.i1] Local nuevo \"hablé con Marta del local nuevo\"",
    commitments, "[s1.i2] Enviar el contrato \"enviar el contrato firmado a Marta el lunes\"", ideas, "[s1.i3] Un local mayor \"buscar un local más grande para el año\"",
  ].join("\n");
}

test("a voice note summed up as the Spanish skill says is read as the English one, and Solo la reunión keeps it out", () => {
  const [english, spanish] = [ENGLISH, SPANISH].map((set) => set.find((skill) => skill.name === "Voice summary" || skill.name === "Resumen de voz")!) as [Skill, Skill];
  const result = (page: string) => {
    const { ok, problems, copied, mappings } = planExtract(parseSummary(page), TRANSCRIPT);
    return { ok, problems, copied: copied.map(({ text }) => text), effective: mappings.map(({ effective }) => effective) };
  };
  const taken = result(voicePage(spanish));
  assert.deepEqual(taken, result(voicePage(english)));
  assert.deepEqual([taken.ok, taken.problems, taken.copied.length], [true, [], 3]);
  const out = result(voicePage(spanish, (line) => line.replace(SELECTION.use_in_brain.es, SELECTION.meeting_only.es)));
  assert.deepEqual([out.copied, out.effective], [[], ["meeting only", "meeting only", "meeting only"]]);
});

function messages(path: string): [string, string][] {
  return [...read(path).matchAll(/^\| ([^|]+) \| `((?:Run your|Ejecuta tu habilidad) [^\n]*)` \|$/gm)].map(([, button, message]) => [button!, message!]);
}

test("each button's message names its own skill, the page and the confirmation, in both languages", () => {
  const [english, spanish] = [messages("views-guide.md"), messages("es/brain-assistant.md")];
  assert.deepEqual(english.map(([button]) => button), ["Tidy capture", "Write up", "Refresh report"]);
  assert.deepEqual(spanish.map(([button]) => button), english.map(([button]) => NAMES[button]));
  for (const [button, message] of english) assert.ok(message.startsWith(`Run your ${button} skill on this `) && message.includes(": @This page. I confirm: "), button);
  for (const [button, message] of spanish) {
    assert.ok(SPANISH.some((skill) => skill.name === button), button);
    assert.ok(message.startsWith(`Ejecuta tu habilidad ${button} en est`) && message.includes(": @Esta página. Lo confirmo: "), button);
  }
  const own = (database: string) => label(notionManifest().databases.find((entry) => entry.key === database)!, "es");
  assert.ok(spanish[0]![1].includes(`de la ${own("inbox")}:`) && spanish[0]![1].includes("el Estado del cerebro"));
  assert.ok(spanish[1]![1].includes(`de ${own("documents")}:`));
  assert.ok(spanish[2]![1].includes(NOTION_TEXT.proposed_refresh.es.split(" · ")[0]!));
});

test("Write minutes in Spanish holds the Spanish prompt, and gives the line to send with it", () => {
  const minutes = SPANISH.at(-1)!;
  assert.equal(minutes.inBody, true);
  assert.match(minutes.text, /^Escribe las notas de la reunión para mí a partir de la transcripción/);
  assert.ok(read("es/minutes-format.md").includes(/«(Escribe las notas en esta página[^»]*)»/.exec(minutes.line)![1]!));
});

test("a skill's line fits one Notion text item, and the prompt that builds the space names the Spanish skills", () => {
  for (const skill of SPANISH) for (const line of skill.text.split("\n")) assert.ok(line.length < 2000, `${skill.name}: ${line.length}`);
  const prompt = read("prompts/09-assistant-and-guide.md");
  assert.ok(prompt.includes(Object.values(NAMES).join(", ")));
  assert.match(prompt, /\]\(\.\.\/es\/brain-assistant\.md\)/);
  assert.match(read("brain-assistant.md"), /\]\(es\/brain-assistant\.md\)/);
});

test("each Spanish skill name finds its skill from the session, as its English name does (spec/assistant.md §13)", () => {
  const session = readFileSync(join(NOTION, "..", "brain", "ultimate-assistant", "references", "brain-assistant-skills.md"), "utf8");
  const pairsRead = [...session.matchAll(/^\| (?!English)([^|]+) \| ([^|-][^|]*) \|$/gm)].map(([, en, es]) => [en, es]);
  assert.deepEqual(pairsRead, ENGLISH.map((skill, index) => [skill.name, SPANISH[index]!.name]));
  assert.match(session, /`<product\.path>\/notion\/es\/brain-assistant\.md`, section \*\*Habilidades\*\*, with `\*\*Descripción:\*\*`/);
  assert.match(session, /whose title matches, in either language and whatever the space's/);
  const file = read("es/brain-assistant.md");
  assert.match(file, /^## Habilidades$/m);
  for (const { name } of SPANISH) assert.match(file, new RegExp(`^### ${name}\\n\\*\\*Descripción:\\*\\* `, "m"), name);
});
