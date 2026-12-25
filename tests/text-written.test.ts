import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { overviewText, type FactoryReading } from "../src/lib/factory-overview.ts";
import { withSectionLines, splitSection } from "../src/lib/from-the-brain.ts";
import { hasReportShape, ORG_REPORT_SECTIONS, PERSON_REPORT_SECTIONS, REPORT_SECTIONS, reportSections } from "../src/lib/report-body.ts";
import { countItems, rollupMarkdown, type TaskItem } from "../src/lib/repo-tasks.ts";
import { inLanguage } from "../src/text/language.ts";
import { areaReadTexts, factoryTexts, overviewTexts, reportTexts, viewTexts } from "../src/text/written.ts";

const ROOT = join(import.meta.dirname, "..");
const WITH_A_CATALOG = ["src/lib/views.ts", "src/lib/area-read.ts", "src/lib/factory-overview.ts", "src/lib/repo-tasks.ts", "src/commands/factory.ts", "src/commands/report.ts"];
const WITH_WORDS_ONLY = ["src/lib/report-body.ts", "src/lib/from-the-brain.ts"];
const NOW = new Date("2026-12-10T09:00:00Z");

const item = (title: string, meaning: TaskItem["meaning"], raw = ""): TaskItem => ({ key: title, title, raw, meaning });
const bodyOf = (headings: readonly string[]): string => headings.map((heading) => `## ${heading}\n\n- x\n`).join("\n");

test("the files that write reports and briefs take their texts from the catalog and hold none of their own", () => {
  for (const path of WITH_A_CATALOG) assert.match(readFileSync(join(ROOT, path), "utf8"), /from "\.\.\/text\/written\.ts"/, path);
  for (const path of WITH_WORDS_ONLY) assert.match(readFileSync(join(ROOT, path), "utf8"), /from "\.\.\/text\/words\.ts"/, path);
  assert.match(execFileSync(process.execPath, ["--experimental-strip-types", "scripts/language-check.mjs", "hardcoded"], { cwd: ROOT, encoding: "utf8" }), /^language OK/);
});

test("a report's headings are one full set in either language, whatever the setting, and never a mix", () => {
  const kinds = [{ subject: undefined, english: REPORT_SECTIONS }, { subject: "per-3h8w2n6c", english: PERSON_REPORT_SECTIONS }, { subject: "org-6d1f9z3k", english: ORG_REPORT_SECTIONS }];
  for (const { subject, english } of kinds) {
    const spanish = inLanguage("es", () => reportSections(subject));
    assert.deepEqual(reportSections(subject), english);
    assert.equal(new Set([...spanish, ...english]).size, english.length * 2, "no heading is the same in both languages, so a mix can always be told");
    for (const setting of ["en", "es"] as const) inLanguage(setting, () => {
      assert.ok(hasReportShape(bodyOf(english), subject));
      assert.ok(hasReportShape(bodyOf(spanish), subject));
      english.forEach((_, at) => assert.equal(hasReportShape(bodyOf(spanish.map((heading, index) => (index === at ? english[at]! : heading))), subject), false, `${english[at]} among the Spanish headings`));
      assert.equal(hasReportShape(bodyOf([...spanish].reverse()), subject), false);
      assert.equal(hasReportShape(bodyOf(spanish.slice(1)), subject), false);
    });
  }
});

const reading = (overrides: Partial<NonNullable<FactoryReading["plan"]>> = {}): FactoryReading => {
  const items = [
    { key: "1", title: "Dibujar las cartas", meaning: "in_progress" as const, done_at: null },
    ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({ key: `n${n}`, title: `Paso ${n}`, meaning: "todo" as const, done_at: null })),
    { key: "2", title: "Comprar el papel", meaning: "done" as const, done_at: "2026-12-09" },
  ];
  return { found: true, taken: [], folder: "sha256:a", tasks: "sha256:b", changed: true, warnings: [], plan: { where: ["TASKS.md"], not_found: [], files: [], items, counts: countItems(items as unknown as TaskItem[]), percent: 11, ...overrides } };
};

test("a factory's overview is written in Spanish, and its hash is of the text without the date", () => {
  const input = { by: "session" as const, plan: "Un juego de cartas para talleres.", building_now: [], done: [] };
  const written = (now: Date) => inLanguage("es", () => overviewText(reading(), input, now));
  assert.equal(written(NOW).markdown, [
    "Datos del 10 dic 2026, 09:00 · de la última sesión",
    "Plan: Un juego de cartas para talleres. Está en TASKS.md.",
    "En curso ahora: Dibujar las cartas",
    "Siguiente: Paso 1; Paso 2; Paso 3; Paso 4; Paso 5; y 2 más",
    "Completado hace poco: Comprar el papel (9 dic)",
    "1 completada · 8 abiertas (1 en curso, 7 por hacer) · 11%",
    "",
  ].join("\n"));
  assert.equal(written(new Date("2026-12-10T18:00:00Z")).sha256, written(NOW).sha256, "only the date differs");
  assert.notEqual(overviewText(reading(), input, NOW).sha256, written(NOW).sha256, "after a change of language the next rebuild is written again");
  const lost = inLanguage("es", () => overviewText(reading({ where: [], not_found: ["TASKS.md"], items: [] }), { ...input, by: "catch-up", plan: null }, NOW));
  assert.equal(lost.markdown, "Datos del 10 dic 2026, 09:00 · de Ponte al día\nPlan: no encontrado (se buscó en TASKS.md). Di dónde está en una sesión en esta carpeta.\n");
});

test("a repo's tasks are listed in Spanish, with singular, plural and what isn't mapped", () => {
  const source = { kind: "github" as const, repo: "acme/site" };
  const items = [item("Publicar", "review"), item("Probar", "waiting"), item("Vieja", "dropped"), item("Uno", "done"), item("Dos", "done"), item("Rara", null, "label:odd")];
  assert.equal(inLanguage("es", () => rollupMarkdown("site", source, NOW, items)), [
    "Datos del 10 dic 2026, 09:00 · de site (GitHub acme/site) · solo lectura",
    "2 completadas · 1 descartada · 3 abiertas (1 en revisión, 1 en espera) · 40%",
    "- En revisión: Publicar",
    "- En espera: Probar",
    "Sin equivalencia: «label:odd» (1). Añádela en brain-kit.json.",
    "",
  ].join("\n"));
  const many = Array.from({ length: 21 }, (_, n) => item(`Tarea ${n}`, "todo"));
  assert.match(inLanguage("es", () => rollupMarkdown("site", source, NOW, many)), /\n…y 1 abierta más\n$/);
  assert.equal(inLanguage("es", () => rollupMarkdown("site", source, NOW, [])), "Datos del 10 dic 2026, 09:00 · de site (GitHub acme/site) · no hay tareas\n");
});

test("the section From the brain is found in either language, and a line added later keeps the heading it has", () => {
  const line = (n: number) => `- Hecho ${n} ([Nota](../notas/${n}.md))`;
  const [english, spanish] = [withSectionLines("Text\n", [line(1)]), inLanguage("es", () => withSectionLines("Text\n", [line(1)]))];
  assert.match(english, /\n## From the brain\n/);
  assert.equal(spanish, `Text\n\n<!-- from-the-brain -->\n## Del cerebro\n\n${line(1)}\n`);
  assert.deepEqual(splitSection(spanish).lines, [line(1)]);
  assert.equal(withSectionLines(spanish, [line(1), line(2)]), `${spanish.trimEnd()}\n${line(2)}\n`);
});

test("counts agree in number, and a state or a kind the catalog doesn't know is shown as it is", () => {
  inLanguage("es", () => {
    assert.equal(viewTexts().nothingReviewed(1), "- Nada revisado todavía: 1 nota espera tu decisión");
    assert.equal(viewTexts().nothingReviewed(2), "- Nada revisado todavía: 2 notas esperan tu decisión");
    assert.equal(areaReadTexts().toReview(1), "1 reunión por revisar");
    assert.equal(areaReadTexts().toReview(2), "2 reuniones por revisar");
    assert.equal(reportTexts().staysLocal(reportTexts().restsOnLocal(2), 2), "Este reporte no se publica en Notion: se basa en 2 notas que se quedan en tu equipo (reach: local)");
    assert.equal(reportTexts().staysLocal(reportTexts().namesLocal, 0), "Este reporte no se publica en Notion: nombra una nota que se queda en tu equipo (reach: local)");
    assert.equal(overviewTexts().notHere("~/taller"), "~/taller no está en este equipo");
    assert.equal(factoryTexts().listed("Taller", true, "paused", null), "Taller · archivada · en pausa · sin vista general\n");
    assert.equal(factoryTexts().listed("Taller", false, "other", "2026-12-10T09:00:00Z"), "Taller · other · vista general 2026-12-10T09:00:00Z\n");
  });
});
