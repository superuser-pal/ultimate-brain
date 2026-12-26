import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import type { Note } from "../src/lib/notes.ts";
import { ENGLISH, queryTypes, searchCandidates, type QueryContext } from "../src/lib/query.ts";
import { languageOf, SPANISH, SPANISH_GROUPS, spanishStem } from "../src/lib/spanish.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const NONE: QueryContext = { repo: null, project: null, area: null };
const TYPES = queryTypes(undefined);

function note(id: string, type: string, attributes: Record<string, unknown>, body = ""): Note {
  const all = { id, type, ...attributes };
  const raw = `---\n${Object.entries(all).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\n---\n${body}`;
  return { id, type, path: `knowledge/${id}.md`, attributes: all, body, raw } as unknown as Note;
}
const search = (notes: readonly Note[], question: string, eligible = (given: Note): Note | null => given) => {
  const language = languageOf(question);
  return searchCandidates(notes, language.terms(question), TYPES, NONE, eligible, undefined, language);
};
const ids = (notes: readonly Note[], question: string): string[] => search(notes, question).candidates.map(({ id }) => id);

const SHORT_ENGLISH: readonly string[] = (await import(new URL("../eval/retrieval-0.24-es/short-english.mjs", import.meta.url).href)).SHORT_ENGLISH;

test("a short English question stays English, whatever Spanish word its stem looks like (cli/query.md §5.13 step 1b)", () => {
  for (const question of SHORT_ENGLISH) assert.equal(languageOf(question), ENGLISH, question);
});

test("a Spanish question is read as Spanish, with or without its marks and accents", () => {
  for (const question of ["presupuesto Harlow", "¿Cuál es el presupuesto?", "cual es el presupuesto", "PRESUPUESTO DE HARLOW", "facturas pendientes", "garantía", "reunión Harlow", "opinión Tamsin",
    "opiniones Tamsin", "reuniones Harlow", "horas de soporte", "notas de abril", "abril Harlow", "PRESUPUESTO ABRIL", "ABRIL", "hay novedades de Harlow", "Q3 presupuesto", "quien firma las facturas", "cuanto queda del budget de Harlow", "Cuándo Harlow lanza la web", "conversación Lena", "costos Orrin"]) assert.equal(languageOf(question), SPANISH, question);
});

test("a ¿ or a ¡ counts for two Spanish words, no more and no less", () => {
  for (const [plain, marked] of [["Harlow", "¿Harlow?"], ["budget for Harlow", "¿budget for Harlow?"], ["Harlow", "¡Harlow!"]] as const) {
    assert.equal(languageOf(plain), ENGLISH, plain);
    assert.equal(languageOf(marked), SPANISH, marked);
  }
  assert.equal(languageOf("¿budget for the Harlow shop?"), ENGLISH);
});

test("a tie between the languages is English", () => {
  assert.equal(languageOf("the plan de Harlow"), ENGLISH);
});

test("the forms of a Spanish word share one stem", () => {
  for (const forms of ["aprueba aprobó aprobar aprobaron aprobado", "lanzó lanzamiento lanzar lanzamientos", "cuesta coste costo costos cost costs", "primero primera primeros", "interés intereses",
    "reunión reuniones", "factura facturas", "país países", "cierre cerrar cierra", "decidir decidió decidieron", "acuerdo acordar acordó", "último últimos última", "próximos próxima", "extremo extremos"]) {
    const stems = new Set(forms.split(" ").map((word) => spanishStem(word.normalize("NFKD").replace(/\p{M}/gu, ""))));
    assert.equal(stems.size, 1, `${forms}: ${[...stems].join(", ")}`);
  }
});

test("the groups keep the bounds of retrieval.md §4.1, and no stem is in two of them", () => {
  assert.ok(SPANISH_GROUPS.groups.length <= 40);
  assert.equal(SPANISH_GROUPS.months.length, 12);
  for (const [spanish, english] of SPANISH_GROUPS.groups) assert.ok(spanish.length >= 1 && spanish.length <= 6 && english.length >= 1 && english.length <= 6, spanish.join(" "));
  const group = new Map<string, number>();
  SPANISH.groups.forEach((words, index) => words.forEach((word) => {
    assert.equal(group.get(spanishStem(word)) ?? index, index, `${word} is hidden by another group`);
    group.set(spanishStem(word), index);
  }));
});

test("a short stem matches only itself: año doesn't find another", () => {
  const notes = [note("ref-year0001", "reference", { title: "Cierre" }, "El año fiscal se cierra en diciembre.\n"), note("ref-other001", "reference", { title: "Other" }, "Another plan for the shop.\n")];
  assert.deepEqual(ids(notes, "¿Cuándo se cierra el año?"), ["ref-year0001"]);
});

const world = [
  note("prj-alder001", "project", { title: "Web de Alder" }, "La web del cliente.\n"),
  note("mtg-alder001", "meeting", { title: "Arranque", projects: ["prj-alder001"] }, "Inés aprobó la publicación el 2 de julio de 2026.\n\nEl coste es de 9.000 €.\n"),
  note("mtg-alder002", "meeting", { title: "Kickoff", projects: ["prj-alder001"], date: "2026-07-02" }, "The budget is €9,000.\n"),
];

test("a question typed without accents gives the same candidates", () => {
  assert.deepEqual(search(world, "¿Quién aprobó la publicación de la web de Alder?").candidates, search(world, "¿Quien aprobo la publicacion de la web de Alder?").candidates);
});

test("a Spanish question finds an English note, and a month in words finds a typed date", () => {
  assert.ok(ids(world, "presupuesto").includes("mtg-alder002"));
  assert.ok(ids(world, "¿Qué pasó en julio?").includes("mtg-alder002"));
});

test("a withheld note gives no term, no group match and no snippet to a Spanish question", () => {
  const withheld = note("prj-cedar001", "project", { title: "Presupuesto de Alder" }, "Dinero, gasto y plata.\n");
  const without = (given: Note): Note | null => (given.id === withheld.id ? null : given);
  assert.deepEqual(search([...world, withheld], "¿Cuál es el presupuesto de Alder?", without), search(world, "¿Cuál es el presupuesto de Alder?"));
  const blanked = (given: Note): Note => ({ ...given, body: given.body.replace(/^El coste.*$/m, (line) => " ".repeat(line.length)) });
  assert.doesNotMatch(JSON.stringify(search(world, "¿Cuánto cuesta la web de Alder?", blanked).candidates), /9\.000/);
});

test("the command takes the language from the question", async (context) => {
  const root = await fixtureCopy(context);
  await mkdir(join(root, "knowledge/references"), { recursive: true });
  await writeFile(join(root, "knowledge/references/tarifas.md"), "---\nid: ref-tar1fas0\ntype: reference\ntitle: Tarifas\nsummary: Lo que cuesta una hora.\nlifecycle: draft\norigin: part\ncreated: 2026-01-01\nupdated: 2026-01-01\n---\nLa hora cuesta 85 €.\n");
  const ask = async (question: string) => JSON.parse((await brain(["query", "--candidates", question, "--brain", root, "--json"])).stdout).data;
  const spanish = await ask("¿Cuál es el costo de una hora?");
  assert.deepEqual(spanish.tokens, ["costo", "hora"]);
  assert.ok(spanish.candidates.some(({ id }: { id: string }) => id === "ref-tar1fas0"));
  assert.deepEqual((await ask("What is the hourly cost?")).tokens, ["hourly", "cost"]);
});
