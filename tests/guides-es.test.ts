import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import * as words from "../src/text/words.ts";

const root = join(import.meta.dirname, "..");
const GUIDES = "brain/brain-howto/references";
const FILES = ["everyday-guide.md", "guide.md"];
const read = async (path: string) => (await readFile(join(root, path), "utf8")).replace(/\r\n/g, "\n");
const lines = async (file: string) => {
  const [en, es] = await Promise.all([`${GUIDES}/${file}`, `${GUIDES}/es/${file}`].map(read)) as [string, string];
  return { en: en.split("\n"), es: es.split("\n") };
};

const TEMPLATE_NAMES: Record<string, string> = {
  "First things first": "Primeros pasos",
  "How it works": "Cómo funciona",
  "Everyday guide": "Guía diaria",
  "Start here": "Empieza aquí",
  "Brain Data": "Datos del cerebro",
  System: "Sistema",
  "Quick capture": "Captura rápida",
  "Ask the brain": "Consultar al cerebro",
  "New meeting": "Nueva reunión",
  "New project": "Nuevo proyecto",
  "New task": "Nueva tarea",
  "New goal": "Nuevo objetivo",
  "Keep as document": "Guardar como documento",
  "Refresh report": "Actualizar reporte",
  "Tidy capture": "Refinar captura",
  "Write up": "Redactar",
  Reports: "Reportes",
  Planning: "Planificación",
  Prep: "Preparar reunión",
  "Check minutes": "Revisar notas",
  "Plan check": "Revisar plan",
  "Voice summary": "Resumen de voz",
  "Clean email": "Limpiar correo",
  "Write minutes": "Escribir notas",
};

const EXAMPLES: Record<string, string> = {
  "Areas set on tasks: 2": "Áreas puestas en tareas: 2",
  "(from Vendor report)": "(de Reporte del proveedor)",
  "Dropped: Hiring (section 3)": "Dropped: Contratación (sección 3)",
  "Altered: depot count 9 → 11": "Altered: número de almacenes 9 → 11",
  "Brain: weekly missed · 3 decisions waiting": "Cerebro: faltó la semanal · 3 decisiones te esperan",
};

const NOT_A_NAME: Record<string, string[]> = {
  "everyday-guide.md": ["Capture", "Ask"],
  "guide.md": ["Label", "On", "Standard", "Simple", "Custom", "Linked repos", "Connected work", "Archived"],
};

async function names(): Promise<Map<string, Set<string>>> {
  const found = new Map<string, Set<string>>();
  const add = (en: string, es: string) => found.set(en, (found.get(en) ?? new Set()).add(es));
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== "object") return;
    const { en, es, ...rest } = value as { en?: unknown; es?: unknown };
    if (typeof en === "string" && typeof es === "string") add(en, es);
    for (const each of Object.values(rest)) walk(each);
  };
  walk(JSON.parse(await read("notion/manifest.json")));
  for (const group of [words.SELECTION, words.MINUTES, words.MINUTES_PREFIXES, words.SCOPE, words.WEEKLY, words.WEEKLY_LABELS, words.NOTION_TEXT]) walk(group);
  for (const [en, es] of Object.entries(TEMPLATE_NAMES)) add(en, es);
  return found;
}

const spans = (line: string, pattern: RegExp) => [...line.matchAll(pattern)].map((match) => match[1]!);
const bold = (line: string) => spans(line, /\*\*(.+?)\*\*/g);
const code = (line: string) => spans(line, /`([^`]+)`/g);
const bare = (text: string) => text.replace(/[`:.,]+$/g, "").replace(/^`+/, "");
const folded = (text: string) => text.toLowerCase().replace(/[¿?¡!.,]/g, "").trim();
const shape = (line: string) => {
  const mark = /^(\s*)(#+|-|\d+\.|\+|```\w*|---|\|)?/.exec(line)!;
  return `${mark[1]!.length}${mark[2] ?? (line === "" ? "" : "text")}${line.startsWith("|") ? line.split("|").length : ""}`;
};
const located = (file: string, problems: string[]) => assert.deepEqual(problems, [], `${file}: English → Spanish`);

for (const file of FILES) {
  test(`${file} has the same headings, lists, tables and blocks in both languages, line by line`, async () => {
    const { en, es } = await lines(file);
    located(file, en.flatMap((line, i) => (shape(line) === shape(es[i] ?? "") ? [] : [`${i + 1}: ${line.slice(0, 60)} → ${(es[i] ?? "").slice(0, 60)}`])));
    assert.equal(es.length, en.length);
  });

  test(`${file} keeps every figure, link and piece of code in Spanish`, async () => {
    const { en, es } = await lines(file);
    const kept = (line: string) => [...spans(line, /(\d+)/g), ...spans(line, /\]\(([^)]+)\)/g)].sort();
    const said = (text: string) => Object.values({ ...words.SELECTION, ...words.MINUTES_PREFIXES, ...words.WEEKLY }).reduce((all, each) => all.replaceAll(each.en, each.es), EXAMPLES[text] ?? text);
    located(file, en.flatMap((line, i) => {
      const other = es[i] ?? "";
      const same = JSON.stringify(kept(line)) === JSON.stringify(kept(other));
      const plain = (text: string) => text.replace(/<[^>]*>/g, "<>").replace(/"[^"]*"|«[^»]*»/g, "<>");
      const codes = JSON.stringify(code(line).map((text) => plain(said(text))).sort()) === JSON.stringify(code(other).map(plain).sort());
      return same && codes ? [] : [`${i + 1}: ${[...kept(line), ...code(line)].join(" ")} → ${[...kept(other), ...code(other)].join(" ")}`];
    }));
  });

  test(`each property, view, button and page ${file} names in Spanish has the manifest's name, or the template's`, async () => {
    const { en, es } = await lines(file);
    const known = await names();
    located(file, en.flatMap((line, i) => {
      const there = bold(es[i] ?? "").map(bare);
      const problems = bold(line).length === there.length ? [] : [`${i + 1}: ${bold(line).length} bold texts → ${there.length}`];
      for (const name of bold(line).map(bare)) {
        const labels = known.get(name);
        if (labels === undefined || NOT_A_NAME[file]!.includes(name)) continue;
        if (!there.some((text) => [...labels].some((label) => folded(label) === folded(text)))) problems.push(`${i + 1}: ${name} → ${[...labels].join(" or ")}`);
      }
      return problems;
    }));
  });

  test(`each phrase of words.ts that ${file} tells you to say has its fixed Spanish`, async () => {
    const { en, es } = await lines(file);
    const phrases = Object.values(words.PHRASES).filter((phrase) => typeof phrase !== "function");
    const made = [words.PHRASES.make_my_context_pack("ChatGPT"), words.PHRASES.make_my_context_pack("Claude"), words.PHRASES.undo_clean_up("U1"), words.PHRASES.switch_on("Claude Desktop"),
      words.PHRASES.show_what_changed_in("brain-catch-up"), words.PHRASES.let_skill_run("brain-catch-up"), words.PHRASES.continue_notion_migration("0034"), words.PHRASES.undo_notion_migration("0034")];
    let checked = 0;
    located(file, en.flatMap((line, i) => {
      const quoted = spans(line, /["“]([^"”]+)["”]/g).map(folded);
      const there = spans(es[i] ?? "", /«([^»]+)»/g).map(folded);
      return [...phrases, ...made].filter((phrase) => quoted.includes(folded(phrase.en))).flatMap((phrase) => {
        checked += 1;
        return there.includes(folded(phrase.es)) ? [] : [`${i + 1}: ${phrase.en} → ${phrase.es}`];
      });
    }));
    assert.ok(checked > 30, `${checked} phrases`);
  });
}
