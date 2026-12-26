import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import * as words from "../src/text/words.ts";
import { brain, fixtureCopy } from "./helpers.ts";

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
  "Send message to": "Enviar mensaje a",
};
const SETTING_IN_ENGLISH = " (**Send message to** si tu Notion está en inglés";

const EXAMPLES: Record<string, string> = {
  "Areas set on tasks: 2": "Áreas puestas en tareas: 2",
  "(from Vendor report)": "(de Reporte del proveedor)",
  "Dropped: Hiring (section 3)": "Descartado: Contratación (sección 3)",
  "Altered: depot count 9 → 11": "Modificado: número de almacenes 9 → 11",
  "Brain: weekly missed · 3 decisions waiting": "Cerebro: falta la revisión semanal · 3 decisiones te esperan",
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
const slug = (heading: string) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").replace(/ /g, "-");
const placeOf = (text: string[], link: string) => (link.startsWith("#") ? `line ${text.findIndex((line) => /^#+ /.test(line) && slug(line.replace(/^#+ /, "")) === link.slice(1)) + 1}` : link);
const located = (file: string, problems: string[]) => assert.deepEqual(problems, [], `${file}: English → Spanish`);

for (const file of FILES) {
  test(`${file} has the same headings, lists, tables and blocks in both languages, line by line`, async () => {
    const { en, es } = await lines(file);
    located(file, en.flatMap((line, i) => (shape(line) === shape(es[i] ?? "") ? [] : [`${i + 1}: ${line.slice(0, 60)} → ${(es[i] ?? "").slice(0, 60)}`])));
    assert.equal(es.length, en.length);
  });

  test(`${file} keeps every figure, link and piece of code in Spanish`, async () => {
    const { en, es } = await lines(file);
    const kept = (line: string, text: string[]) => [...spans(line, /(\d+)/g), ...spans(line, /\]\(([^)]+)\)/g).map((link) => placeOf(text, link))].sort();
    const said = (text: string) => Object.values({ ...words.SELECTION, ...words.MINUTES_PREFIXES, ...words.WEEKLY }).reduce((all, each) => all.replaceAll(each.en, each.es), EXAMPLES[text] ?? text);
    located(file, en.flatMap((line, i) => {
      const other = es[i] ?? "";
      const same = JSON.stringify(kept(line, en)) === JSON.stringify(kept(other, es)) && !kept(other, es).includes("line 0");
      const plain = (text: string) => text.replace(/<[^>]*>/g, "<>").replace(/"[^"]*"|«[^»]*»/g, "<>");
      const codes = JSON.stringify(code(line).map((text) => plain(said(text))).sort()) === JSON.stringify(code(other).map(plain).sort());
      return same && codes ? [] : [`${i + 1}: ${[...kept(line, en), ...code(line)].join(" ")} → ${[...kept(other, es), ...code(other)].join(" ")}`];
    }));
  });

  test(`each property, view, button and page ${file} names in Spanish has the manifest's name, or the template's`, async () => {
    const { en, es } = await lines(file);
    const known = await names();
    located(file, en.flatMap((line, i) => {
      const there = bold((es[i] ?? "").replace(SETTING_IN_ENGLISH, " (")).map(bare);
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

test("each Spanish guide gives the button setting's English name once, where it first names the setting", async () => {
  for (const file of FILES) {
    const text = await read(`${GUIDES}/es/${file}`);
    assert.equal(text.split("Send message to").length, 2, file);
    assert.equal(text.indexOf(SETTING_IN_ENGLISH), text.indexOf("**Enviar mensaje a**") + "**Enviar mensaje a**".length, file);
  }
});

const ASSISTANT_LINE = /^- Answer in the language I write in\..*$/m;

test("both languages' guides give the same line to paste into Notion Brain Assistant's Instructions", async () => {
  const given = await Promise.all(["guide.md", "es/guide.md"].map(async (file) => ASSISTANT_LINE.exec(await read(`${GUIDES}/${file}`))?.[0]));
  assert.ok(given[0]);
  assert.equal(given[1], given[0]);
});

test("the line to paste is the first rule of Notion Brain Assistant's English Instructions", { skip: !existsSync(join(root, "notion/es/brain-assistant.md")) && "waits for the Spanish Notion Brain Assistant (CC-699)" }, async () => {
  const line = ASSISTANT_LINE.exec(await read(`${GUIDES}/guide.md`))![0];
  assert.ok((await read("notion/brain-assistant.md")).includes(`\nRules:\n${line}\n`));
});

test("the table of names in both languages is the manifest's", async () => {
  const known = await names();
  for (const file of ["guide.md", "es/guide.md"]) {
    const text = await read(`${GUIDES}/${file}`);
    const start = text.search(/^\| (In an English space|En un espacio en inglés) \|/m);
    const rows = text.slice(start).split("\n\n")[0]!.split("\n").slice(2).map((row) => row.split("|").slice(1, 3).map((cell) => cell.trim().replace(/^Task status: /, "").split(/[:,] /)));
    assert.equal(rows.length, 8, file);
    for (const row of rows) {
      const [en, es] = row as [string[], string[]];
      assert.equal(es.length, en.length, en.join(", "));
      en.forEach((name, i) => assert.ok(known.get(name)?.has(es[i]!), `${file}: ${name} → ${es[i]}`));
    }
  }
});

const SETUP_GUIDE = "https://github.com/superuser-pal/ultimate-brain/blob/main/docs/setup.md";
const GOING_BACK = "#going-back-to-an-earlier-version";

test("the setup guide has the section on going back that both guides send you to, and it holds what the short version leaves out", async () => {
  const setup = await read("docs/setup.md");
  const heading = setup.split("\n").find((line) => /^## /.test(line) && `#${slug(line.slice(3))}` === GOING_BACK);
  assert.ok(heading);
  const part = setup.split(`\n${heading}\n`)[1]!.split(/\n## /)[0]!;
  for (const step of ["git revert", "brain config unset settings.language", "brain config unset notion.language", "brain config unset notion.shared", "brain notion token remove", "brain upgrade", "disconnect Notion first"]) assert.ok(part.includes(step), step);
});

test("the short way back tells everyone to save, and a brain that spoke Spanish to upgrade before it and again on each other computer", async () => {
  for (const [file, save, condition, others] of [
    ["guide.md", 'Say "save my changes", whatever your brain spoke.', "If it spoke Spanish", "on each other computer once the change has reached it"],
    ["es/guide.md", "Di «guarda mis cambios», hablara lo que hablara tu cerebro.", "Si hablaba español", "en cada uno de tus otros equipos cuando el cambio haya llegado a él"],
  ] as const) {
    const text = (await read(`${GUIDES}/${file}`)).split("\n");
    const at = text.findIndex((line) => line.includes(GOING_BACK));
    const [remove, step, undo] = text.slice(at + 1, at + 4) as [string, string, string];
    assert.ok(step.startsWith(`2. ${save} ${condition}, `), step);
    assert.ok(step.includes("`brain upgrade`") && step.includes(others), step);
    assert.match(remove, /^1\. /);
    assert.match(undo, /^3\. (?:Undo|Deshaz) /);
  }
});

test("each brain config command of the guides works as written, in any shell, and the one for the language returns a Spanish brain to English", async (context) => {
  for (const file of ["guide.md", "es/guide.md"]) {
    const commands = (await read(`${GUIDES}/${file}`)).split("\n").flatMap(code).filter((text) => text.startsWith("brain config "));
    assert.ok(commands.includes("brain config unset settings.language"), file);
    const dir = await fixtureCopy(context);
    const config = async () => JSON.parse(await readFile(join(dir, "brain.json"), "utf8")) as { settings?: { language?: string } };
    assert.equal((await brain(["config", "set", "settings.language", '"es"', "--brain", dir])).code, 0);
    assert.equal((await config()).settings?.language, "es");
    for (const command of commands) {
      assert.match(command, /^[\w. -]+$/, `${file}: ${command} has nothing a shell reads in its own way`);
      const ran = await brain([...command.split(" ").slice(1), "--brain", dir]);
      assert.equal(ran.code, 0, `${file}: ${command}: ${JSON.stringify(ran)}`);
    }
    assert.equal((await config()).settings?.language, undefined, file);
  }
});

test("each tab and name in the guide's table of the Spaces is the manifest's for that Space", async () => {
  const { en, es } = await lines("guide.md");
  const known = await names();
  const pages = (JSON.parse(await read("notion/manifest.json")) as { pages: Array<{ kind: string; labels: words.Word; views?: Array<{ block?: words.Word }> }> }).pages;
  const start = en.findIndex((line) => line.startsWith("| Space | "));
  const cells = (line: string) => line.split(" | ").at(-1)!.replace(/ \|$/, "").replaceAll("**", "");
  const inside = (text: string) => spans(text, /\(([^()]+)\)/g).map((list) => list.split(/, | y | and /));
  const tabs = (text: string) => text.replace(/ \([^()]*\)/g, "").split(". ")[0]!.replace(/\.$/, "").split(" · ");
  const problems: string[] = [];
  let checked = 0;
  for (let at = start + 2; en[at]!.startsWith("|"); at += 1) {
    const name = bold(en[at]!)[0]!;
    const [there, here] = [cells(en[at]!), cells(es[at]!)];
    if (name !== "Home") {
      const page = pages.find((each) => each.labels.en === name && each.views?.some(({ block }) => block !== undefined));
      assert.ok(page, name);
      const spanish = tabs(here);
      assert.equal(spanish.length, tabs(there).length, name);
      tabs(there).forEach((tab, i) => {
        const block = page.views!.find((view) => view.block?.en === tab)?.block;
        assert.ok(block, `${name}: ${tab}`);
        checked += 1;
        if (block.es !== spanish[i]) problems.push(`${name}: ${tab} → ${block.es}, not ${spanish[i]}`);
      });
    }
    inside(there).forEach((list, group) => list.forEach((each, i) => {
      const labels = known.get(each);
      if (labels === undefined) return;
      checked += 1;
      if (!labels.has(inside(here)[group]?.[i] ?? "")) problems.push(`${name}: ${each} → ${[...labels].join(" or ")}, not ${inside(here)[group]?.[i]}`);
    }));
  }
  assert.deepEqual(problems, []);
  assert.ok(checked > 45, `${checked} names`);
});

test("both guides say how to change the language, that a space keeps its own, how to go back, and that a tick is trusted, not proven", async () => {
  const [en, es] = await Promise.all([`${GUIDES}/guide.md`, `${GUIDES}/es/guide.md`].map(read)) as [string, string];
  const section = (text: string, title: string) => text.slice(text.indexOf(`\n## ${title}\n`)).split(/\n## /)[1]!;
  for (const [text, title, words] of [
    [en, "Your language", ["talk to me in Spanish", "No: a space keeps its own", "A space made in Spanish can't go back before 0.24.0"]],
    [es, "Tu idioma", ["háblame en español", "No: cada espacio conserva el suyo", "Un espacio hecho en español no puede volver a una versión anterior a la 0.24.0"]],
  ] as const) {
    const part = section(text, title);
    for (const word of words) assert.ok(part.includes(word), word);
    const steps = ["`brain config unset settings.language`", `](${SETUP_GUIDE}${GOING_BACK})`, "\n1. ", "\n2. ", "`brain upgrade`", "\n3. "].map((step) => part.indexOf(step));
    assert.ok(steps.every((at, i) => at >= 0 && (i === 0 || at > steps[i - 1]!)), steps.join(", "));
  }
  assert.match(en, /\*\*A tick is trusted, not proven\.\*\*/);
  assert.match(es, /\*\*Una casilla marcada merece confianza, pero no es una prueba\.\*\*/);
});

test("a link to the README or the setup guide says that page is in English until 0.25.0", async () => {
  for (const [file, says] of [["guide.md", "in English"], ["es/guide.md", "en inglés"], ["everyday-guide.md", "in English"], ["es/everyday-guide.md", "en inglés"]] as const) {
    const linked = (await read(`${GUIDES}/${file}`)).split("\n").filter((line) => /\]\([^)]*(#readme|README\.md|docs\/setup\.md)[^)]*\)/.test(line));
    assert.equal(linked.length, file.endsWith("everyday-guide.md") ? 0 : 2, file);
    for (const line of linked) assert.ok(line.includes(says) && line.includes("0.25.0"), line);
  }
});

test("brain-howto reads the Spanish guides when settings.language is es, and links all four files", async () => {
  const skill = await read("brain/brain-howto/SKILL.md");
  for (const file of FILES) for (const path of [`references/${file}`, `references/es/${file}`]) assert.ok(skill.includes(`](${path})`), path);
  assert.match(skill, /when `settings\.language` is `es`[^\n]*references\/es\/everyday-guide\.md[^\n]*references\/es\/guide\.md/);
});
