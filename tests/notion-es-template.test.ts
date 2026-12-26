import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { MODULE_DEFAULTS } from "../src/lib/modules.ts";
import { checkNotionSpace } from "../src/lib/notion-check.ts";
import { label, notionManifest, type ManifestDatabase } from "../src/lib/notion-manifest.ts";
import { MINUTES, MINUTES_PREFIXES, NOTION_TEXT, PHRASES, REPORT, SCOPE, SELECTION, WEEKLY, type Word } from "../src/text/words.ts";

const read = (path: string): string => readFileSync(join(import.meta.dirname, "..", path), "utf8");
const LIST = read("notion/es/template.md");
const DESCRIPTION_LIMIT = 280;
const OPTION_TYPES = new Set(["select", "multi_select", "status"]);

interface Section { step: string; title: string; text: string }
const sections: readonly Section[] = LIST.split(/^(?=#{2,3} )/m).flatMap((text) => {
  const heading = /^#{2,3} (?:([A-D]\d*|Part [A-D]) · )?(.*)/.exec(text);
  return heading === null ? [] : [{ step: heading[1] ?? "", title: heading[2]!, text }];
});
const section = (step: string): string => {
  const found = sections.filter((each) => each.step === step);
  assert.equal(found.length, 1, `one section ${step}`);
  return found[0]!.text;
};
const cells = (line: string): string[] => line.split("|").slice(1, -1).map((cell) => cell.trim());

interface Table { step: string; head: string[]; rows: string[][] }
const tables: readonly Table[] = sections.flatMap(({ step, text }) => [...text.matchAll(/(?:^\|.*\|\n)+/gm)].map(([table]) => {
  const [head, , ...rows] = table.trimEnd().split("\n").map(cells);
  return { step, head: head!, rows };
}));
const pairs = tables.filter(({ head }) => head[0] === "English" && head[1] === "Spanish").flatMap(({ step, rows }) => rows.map(([en, es]) => ({ step, en: en!, es: es! })));

const live = notionManifest().databases.filter((entry) => entry.retired === undefined);
const spanish = (entry: { labels: ManifestDatabase["labels"] }): string => label(entry, "es");
const databaseOf = (name: string): ManifestDatabase => live.find((entry) => spanish(entry) === name) ?? assert.fail(`no database ${name}`);

const PART_4: Readonly<Record<string, readonly string[]>> = {
  A1: ["Ultimate Brain", "First things first", "Brain Data", "How it works"],
  A3: ["Areas · Factories", "Projects · Factories", "Orgs · Domains"],
  A5: ["⚠️ Missing: …", "Org or Email", "🔴 Overdue", "🟠 Due today", "1 day left", "N days left", "1 meeting · 2 due", "all clear", "N completed · N dropped", "no active tasks"],
  A7: ["For the brain", "Voice note"],
  A8: ["What I want", "Done when", "Before setting Ready", "Highlights", "Commitments", "Ideas to explore", "Attendees linked", "Project linked", "Minutes follow the format", "Minutes checked and corrected"],
  A11: ["System", "Start here:", "Put shortcuts to your Domains or Areas here: type @ and pick the page."],
  A13: ["Tier 1 nav", "Tier 2 nav – <Space>"],
  A14: ["Today", "Check minutes", "Prep", "Weekly review", "Plan check", "Tidy capture", "Voice summary", "Clean email", "Write up", "Refresh report", "Write minutes"],
  B1: ["Keep as document", "Archive this", "Archive this? It leaves your views. Untick Archived to bring it back.", "Cancel"],
  B2: ["Tidy capture"],
  B3: ["Refresh report", "Write up", "Accept"],
  B8: ["New goal"],
  B9: ["Quick capture", "Ask the brain", "New meeting", "New project", "New task"],
  B10: ["Home"],
  D1: ["Week of …", "Your week", "Clean-up", "In short", "Highlights", "Done this week", "Actions", "Focus first", "Waiting for you", "Already cleaned", "For you to tick", "Show the change", "Your note:"],
  D2: ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"],
  D3: ["Proposed revision", "Proposed refresh · based on Notion", "From the brain"],
  D4: ["Meeting only", "Use in brain", "Selection:", "Track: Waiting On —", "Dropped:", "Altered:"],
};

test("each text the names' plan found outside the manifest is in the list once, in the part of who changes it", () => {
  const where = (text: string): string[] => pairs.filter(({ en }) => en === text).map(({ step }) => step).sort();
  const expected = new Map<string, string[]>();
  for (const [step, texts] of Object.entries(PART_4)) for (const text of texts) expected.set(text, [...(expected.get(text) ?? []), step].sort());
  for (const [text, steps] of expected) assert.deepEqual(where(text), steps, text);
  assert.ok(section("A11").includes("**`Template version: 0034` doesn't change:**"));
  assert.ok(pairs.some(({ step, en }) => step === "A1" && en === "Everyday guide"));
});

test("a step of the agent names its read-back, and a place of the author's is at most a page", () => {
  const agent = sections.filter(({ step }) => /^A\d/.test(step));
  assert.deepEqual(agent.map(({ step }) => step), Array.from({ length: 15 }, (_, index) => `A${index + 1}`));
  for (const { step, text } of agent) assert.match(text, /\n\*\*Read back:\*\* \S/, step);
  const author = sections.filter(({ step }) => /^B\d/.test(step));
  assert.equal(author.length, 10);
  for (const { step, text } of author) assert.ok(text.trimEnd().split("\n").length <= 45, `${step} is longer than a page`);
});

test("each option whose Spanish differs is changed once, by the agent or by hand, to the manifest's name", () => {
  const optionsBy = new Map<string, string>();
  const take = (database: string, property: string, english: string, translated: string): void => {
    const key = `${database} · ${property} · ${english}`;
    assert.ok(!optionsBy.has(key), `${key} twice`);
    optionsBy.set(key, translated);
  };
  const agent = tables.find(({ step, head }) => step === "A4" && head[0] === "Database")!;
  for (const [database, property, english, translated] of agent.rows) {
    const [from, to] = [english!.split(" · "), translated!.split(" · ")];
    assert.equal(from.length, to.length);
    from.forEach((name, index) => take(database!, property!, name, to[index]!));
  }
  const before = optionsBy.size;
  const places: Readonly<Record<string, readonly string[]>> = {
    B2: ["Bandeja de entrada"], B3: ["Documentos"], B4: ["Tareas"], B5: ["Reuniones"], B6: ["Proyectos", "Objetivos"], B7: ["Personas", "Organizaciones"],
  };
  const byHand = tables.filter(({ head }) => head[0] === "Property");
  for (const [step, databases] of Object.entries(places)) {
    const found = byHand.filter((table) => table.step === step);
    assert.equal(found.length, databases.length, step);
    found.forEach(({ rows }, index) => rows.forEach(([property, english, translated]) => take(databases[index]!, property!, english!, translated!)));
  }
  const expected = new Map(live.flatMap((entry) => entry.properties.filter((property) => property.retired === undefined).flatMap((property) =>
    (property.options ?? []).filter((option) => label(option) !== spanish(option)).map((option) => [`${spanish(entry)} · ${spanish(property)} · ${label(option)}`, spanish(option)] as const))));
  assert.deepEqual([...optionsBy].sort(), [...expected].sort());
  const buttonsInDatabases = 5 + 2 + 1 + 3;
  const buttonsOnPages = 5 + 5 + 7;
  const notesTitleLayoutAndClicks = 3;
  assert.ok(LIST.includes(`${optionsBy.size - before + buttonsInDatabases + buttonsOnPages + notesTitleLayoutAndClicks} small changes in 10 places`));
});

test("each property that isn't a button has one Spanish description, within Notion's limit, and its owner first", () => {
  const seen = new Map<string, number>();
  const table = tables.find(({ step, head }) => step === "A6" && head[0] === "Description")!;
  for (const [description, properties] of table.rows) {
    assert.match(description!, /^Dueño: (?:tú|cerebro|sistema|Notion)[.,; ]/);
    assert.ok(description!.length <= DESCRIPTION_LIMIT, description!);
    for (const group of properties!.split(" · ")) {
      const [, database, names] = /^\*\*(.+):\*\* (.+)$/.exec(group)!;
      for (const name of names!.split(", ")) seen.set(`${database} · ${name}`, (seen.get(`${database} · ${name}`) ?? 0) + 1);
    }
  }
  const expected = live.filter((entry) => entry.key !== "skills").flatMap((entry) => entry.properties
    .filter((property) => property.retired === undefined && property.type !== "button").map((property) => [`${spanish(entry)} · ${spanish(property)}`, 1] as const));
  assert.deepEqual([...seen].sort(), [...expected].sort());
});

interface Formula { database: ManifestDatabase; property: string; text: string }
const formulas: readonly Formula[] = [...section("A5").matchAll(/^\*\*(.+) · (.+)\*\*.*\n\n```text\n([\s\S]*?)\n```/gm)]
  .map(([, database, property, text]) => ({ database: databaseOf(database!), property: property!, text: text! }));

function namesUsed({ database, text }: Formula): string[] {
  const related = [...text.matchAll(/(?<!current\.)prop\("([^"]+)"\)(?:\.filter|, total)/g)].map(([, name]) => databaseOf(name!));
  const propertyOf = (inside: string, name: string) => (inside === "" ? [database] : related)
    .flatMap((entry) => entry.properties).find((property) => spanish(property) === name) ?? assert.fail(`${spanish(database)}: no property ${name}`);
  for (const [, inside, name] of text.matchAll(/(current\.)?prop\("([^"]+)"\)/g)) propertyOf(inside ?? "", name!);
  return [...text.matchAll(/(current\.)?prop\("([^"]+)"\) [!=]= "([^"]+)"/g)].map(([, inside, name, option]) => {
    const property = propertyOf(inside ?? "", name!);
    assert.ok(OPTION_TYPES.has(property.type), `${name} has options`);
    return label(property.options!.find((each) => spanish(each) === option) ?? assert.fail(`${spanish(database)} · ${name}: no option ${option}`));
  });
}

test("every formula of the manifest is whole, and each name in it is the manifest's Spanish label", () => {
  const expected = live.flatMap((entry) => entry.properties.filter((property) => property.type === "formula").map((property) => `${spanish(entry)} · ${spanish(property)}`));
  assert.deepEqual(formulas.map(({ database, property }) => `${spanish(database)} · ${property}`).sort(), expected.sort());
  for (const formula of formulas) {
    const { text } = formula;
    assert.equal(text.split("(").length, text.split(")").length, `${formula.property}: brackets`);
    assert.equal(text.split('"').length % 2, 1, `${formula.property}: quotes`);
    namesUsed(formula);
    for (const [, name, shown] of text.matchAll(/if\(empty\(prop\("([^"]+)"\)\), "([^"]*)"/g)) assert.equal(shown, name);
  }
});

const plain = (text: string): string => (text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/\p{L}+/gu) ?? []).filter((each) => each !== "n").map((each) => each.replace(/(?<=n)es$|s$/, "")).join(" ");

test("the words a formula shows are the ones its table gives, and the Hoy skill reads the same word for overdue", () => {
  const table = tables.find(({ step, head }) => step === "A5" && head[2] === "In")!;
  const shownBy = ({ text }: Formula): string[] => [...text.replace(/prop\("[^"]+"\)(?: [!=]= "[^"]+")?/g, "").matchAll(/"([^"]*)"/g)].map(([, shown]) => shown!).filter((shown) => /\p{L}/u.test(shown) && shown !== "days");
  const inPlace = (property: string) => table.rows.filter(([, , place]) => place === property).map(([, es]) => es!);
  for (const formula of formulas) {
    const given = inPlace(formula.property).flatMap((es) => es.split(" · ")).map(plain);
    const properties = formula.database.properties.map((property) => plain(spanish(property)));
    for (const shown of shownBy(formula)) {
      const [start, end] = shown.includes(": ") ? shown.split(": ") : [shown, ""];
      const known = (part: string) => plain(part) === "" || given.some((each) => ` ${each} `.includes(` ${plain(part)} `)) || properties.includes(plain(part));
      assert.ok(known(start!) && known(end!), `${spanish(formula.database)} · ${formula.property}: ${shown}`);
    }
  }
  for (const [, es, property] of table.rows) {
    const shown = formulas.filter((formula) => formula.property === property).flatMap(shownBy).flatMap((each) => plain(each).split(" "));
    for (const each of plain(es!).split(" ")) assert.ok(shown.includes(each), `${property}: ${es}, ${each}`);
  }
  const overdue = table.rows.find(([en]) => en === "🔴 Overdue")![1]!.replace("🔴 ", "");
  assert.ok(read("notion/es/brain-assistant.md").includes(`Tiempo restante dice ${overdue}.`));
});

test("C4's throwaway brain reads all thirteen databases, and misses no property but the five its text names", () => {
  const setup = LIST.split("\n### The throwaway brain of C4\n")[1]!.split("\n## ")[0]!;
  const on = [...setup.matchAll(/`brain modules on ([a-z]+)`/g)].map(([, module]) => module!);
  const template = JSON.parse(read("templates/brain/brain.json")) as { modules: Record<string, boolean>; notion: { tasks: Record<string, unknown> } };
  const idOf = (key: string): string => `c4000000-0000-4000-8000-${String(live.findIndex((entry) => entry.key === key)).padStart(12, "0")}`;
  const names = [...read("brain/brain-connect-notion/references/spanish-space.md").matchAll(/^ *\| `(properties\.)?([a-z_]+)` \| ([^|]+) \|/gm)].map(([, property, key, name]) => ({ property: property !== undefined, key: key!, name: name! }));
  const config = {
    modules: { ...MODULE_DEFAULTS, ...template.modules, ...Object.fromEntries(on.map((module) => [module, true])) },
    notion: {
      language: "es",
      databases: Object.fromEntries(live.filter(({ key }) => key !== "tasks" && key !== "skills").map(({ key }) => [key, idOf(key)])),
      tasks: {
        ...template.notion.tasks, database: idOf("tasks"),
        ...Object.fromEntries(names.filter((each) => !each.property).map(({ key, name }) => [key, name])),
        properties: Object.fromEntries(names.filter((each) => each.property).map(({ key, name }) => [key, name])),
      },
    },
  };
  const kept = (entry: ManifestDatabase) => entry.properties.filter((property) => property.retired === undefined);
  const copy = (without?: string) => ({
    format: 1, language: "es", pages: [],
    databases: live.map((entry) => ({ id: idOf(entry.key), title: spanish(entry), properties: kept(entry).filter((property) => `${entry.key}.${property.key}` !== without)
      .map((property) => ({ name: spanish(property), type: property.type, ...(property.options === undefined ? {} : { options: property.options.map(spanish) }) })) })),
  });
  const whole = checkNotionSpace(copy(), config);
  assert.equal(live.length, 13);
  assert.deepEqual(whole.checked.databases, live.map(({ key }) => key));
  assert.deepEqual(whole.drift, []);
  const unread = live.flatMap((entry) => kept(entry).filter((property) => checkNotionSpace(copy(`${entry.key}.${property.key}`), config).drift.length === 0).map((property) => `${spanish(entry)}: ${spanish(property)}`));
  const said = /by name and type: ([^.]+)\./.exec(setup)![1]!.split(", ");
  assert.deepEqual(unread, said.map((name) => `Tareas: ${name}`));
});

test("a Spanish formula compares the same options, in the same order, as the English one of Prompt 4", () => {
  const compared = (text: string): string[] => [...text.matchAll(/prop\("[^"]+"\) [!=]= "([^"]+)"/g)].map(([, option]) => option!);
  const english = [...read("notion/prompts/04-formula-rollup.md").matchAll(/```(?:text|notion)\n((?:if\(|prop\(|lets\()[\s\S]*?)\n```/g)].map(([, text]) => compared(text!).join(" · "));
  for (const formula of formulas.filter(({ database }) => database.key !== "key_results")) assert.ok(english.includes(namesUsed(formula).join(" · ")), `${spanish(formula.database)} · ${formula.property}`);
});

test("a name of the manifest, a skill's name, a button's message and a word the brain reads have one spelling", () => {
  const manifestSpaces = new Map(notionManifest().pages.filter((page) => page.kind === "space" && page.key !== "home").map((page) => [label(page), spanish(page)]));
  for (const { en, es } of pairs.filter(({ step }) => step === "A1")) if (manifestSpaces.has(en)) assert.equal(es, manifestSpaces.get(en), en);
  const assistant = read("notion/es/brain-assistant.md");
  for (const { es } of pairs.filter(({ step }) => step === "A14")) assert.ok(assistant.includes(`\n### ${es}\n`), es);
  const messages = [...LIST.matchAll(/```text\n(Ejecuta tu habilidad .*)\n```/g)].map(([, message]) => message!);
  assert.equal(messages.length, 3);
  for (const message of messages) assert.ok(assistant.includes(`| \`${message}\` |`), message);

  const said = (step: string, words: Readonly<Record<string, Word>>, end = ""): void => {
    for (const each of Object.values(words)) {
      const row = pairs.find((pair) => pair.step === step && pair.en === `${each.en}${end}`);
      if (row !== undefined) assert.equal(row.es, `${each.es}${end}`, each.en);
    }
  };
  said("D1", WEEKLY);
  said("D1", WEEKLY, ":");
  said("D1", WEEKLY, " …");
  said("D2", REPORT);
  said("D3", NOTION_TEXT);
  said("D4", SELECTION);
  said("D4", SELECTION, ":");
  said("D4", MINUTES_PREFIXES, " —");
  said("A8", { ...WEEKLY, ...MINUTES, ...SCOPE, ...SELECTION });
  for (const text of [SELECTION.notice.es, `${SELECTION.selection.es}: ${SELECTION.use_in_brain.es}`]) assert.ok(section("A8").includes(`| ${text} |`), text);
  for (const step of ["A11", "A12"]) assert.ok(section(step).includes(`«${PHRASES.set_up_my_brain.es}»`), step);
});

test("Primeros pasos has the eight items of First things first, unticked, and the template version of the published template", () => {
  const items = (text: string): number => [...text.matchAll(/^> - \[ \] \*\*/gm)].length;
  assert.equal(items(section("A12")), 8);
  assert.equal(items(read("docs/notion-space-design.md").split("### 10.1 ")[1]!), 8);
  const version = /\| \*\*Template version\*\* \| `(\d{4})` \|/.exec(read("notion/TEMPLATE.md"))![1]!;
  assert.equal(version, notionManifest().template_version);
  assert.ok(LIST.includes(`written for template \`${version}\``));
});
