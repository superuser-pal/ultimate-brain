import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { PHRASES, SELECTION } from "../src/text/words.ts";
import { brain, initCopy } from "./helpers.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n");
const SETUP = "brain/brain-setup";
const CONNECT = "brain/brain-connect-notion";
const SPANISH = `${SETUP}/references/es.md`;
const SCHEDULE = "brain/brain-catch-up/references/schedule.md";
const SCHEDULE_SPANISH = "brain/brain-catch-up/references/schedule-es.md";

interface Text { file: string; heading: string; text: string }

const FULL_SENTENCE_WORDS = 5;

const STAYS_ENGLISH: ReadonlyArray<readonly [string, string]> = [
  ["Ultimate Brain setup report", "the report is filed in the product's repository (language.md §7)"],
  ["Setup report: <CLI version>, <agent>", "the title of that issue"],
  ["Setup: my work (owner ruling)", "a source note's title"],
  ["Setup check:", "a test page's title, read back by the check"],
  ["Notion credits:", "a line of the report"],
  ["Notion AI:", "a line of the report, before 0.17.0"],
  ["Not backed up: …", "names the line of the table above it"],
  ["Proposed refresh · based on Notion", "a heading the brain reads, in words.ts"],
];

const SAID_BY_THE_USER = [
  "check the minutes prompt again", "ask me the setup questions again", "I have Notion credits now", "Set up my Notion token", "check Notion Brain Assistant again",
  "Show my brain in the status line", "Talk to me more simply", "talk to me in Spanish", "let my <skill> run on schedule", "continue Notion migration <NNNN>", "turn off the status line", "talk to me as before",
  "you don't need to explain terms", "give me the context first", "keep minutes under one page", "show what changed in brain-catch-up", "go back to the product's",
  "let my brain-catch-up run on schedule", "Not on schedule any more", "show what changed in <skill>", "simpler but more detail",
].map((text) => text.toLowerCase());

const NAMES_OF_A_PLACE = [
  "`gh` missing or signed out", "A command isn't found on Windows", "A folder or a repo", "Connect your agent to Notion", "Spanish replies, offered once",
  "Projects · Example · Website refresh", "this task is someone else's commitment",
].map((text) => text.toLowerCase());

function quotes(line: string): string[] {
  const out: string[] = [];
  const open: number[] = [];
  [...line].forEach((letter, at, all) => {
    if (letter !== "\"") return;
    const before = all[at - 1] ?? " ";
    const after = all[at + 1] ?? " ";
    if (/[\s(/[*`:]/.test(before) && !/[\s.,;)]/.test(after)) open.push(at);
    else if (open.length > 0) out.push(all.slice(open.pop()! + 1, at).join(""));
  });
  return out;
}

const plainHeading = (line: string) => line.replace(/^#+ /, "").replace(/ \((?:decisions?|0\.|spec\/)[^)]*\)$/, "");

function englishTexts(path: string): Text[] {
  const file = path.split("/").at(-1)!;
  const found: Text[] = [];
  let heading = "";
  let block: string[] | null = null;
  let kind = "";
  let quoted: string[] = [];
  const add = (text: string) => found.push({ file, heading, text });
  const flush = () => { if (quoted.length > 0) add(quoted.join("\n")); quoted = []; };
  for (const line of read(path).replace(/^---\n[\s\S]*?\n---\n/, "").split("\n")) {
    const fence = /^\s*```(.*)$/.exec(line);
    if (fence !== null) {
      if (block === null) { block = []; kind = fence[1]!; } else { if (kind === "text") add(block.join("\n")); block = null; }
      continue;
    }
    if (block !== null) { block.push(line); continue; }
    const said = /^\s*> (.*)$/.exec(line);
    if (said !== null) { quoted.push(said[1]!); continue; }
    flush();
    if (/^#+ /.test(line)) { heading = plainHeading(line); continue; }
    for (const text of quotes(line)) add(text);
    for (const [, text] of line.matchAll(/`([^`]+)`/g)) add(text!);
  }
  flush();
  return found;
}

interface Entry { file: string; heading: string; opening: string; text: string }

function spanishEntries(path: string): Entry[] {
  const lines = read(path).split("\n");
  const found: Entry[] = [];
  let file = "";
  let heading = "";
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at]!;
    if (line.startsWith("## ") && line.endsWith(".md")) { file = line.slice(3); continue; }
    if (line.startsWith("### ")) { heading = line.slice(4); continue; }
    const entry = /^- "(.+?)" →(?: (.+))?$/.exec(line);
    if (entry === null) { assert.ok(!line.startsWith("- "), `${path}:${at + 1} is no entry: ${line}`); if (line !== "```text") continue; }
    if (entry === null) assert.fail(`${path}:${at + 1}: a block with no opening words above it`);
    if (entry[2] !== undefined) { found.push({ file, heading, opening: entry[1]!, text: entry[2] }); continue; }
    assert.deepEqual([lines[at + 1], lines[at + 2]], ["", "```text"], `${path}:${at + 1}: its block follows`);
    const end = lines.indexOf("```", at + 3);
    found.push({ file, heading, opening: entry[1]!, text: lines.slice(at + 3, end).join("\n") });
    at = end;
  }
  return found;
}

const FILES = [`${SETUP}/SKILL.md`, ...readdirSync(join(root, SETUP, "references")).filter((name) => name !== "es.md").sort().map((name) => `${SETUP}/references/${name}`)];
const english = FILES.flatMap(englishTexts);
const sources = [...english, ...englishTexts(SCHEDULE)];
const spanish = [...spanishEntries(SPANISH), ...spanishEntries(SCHEDULE_SPANISH)];
const dedented = (text: string) => { const lines = text.split("\n"); const by = Math.min(...lines.filter((line) => line.trim() !== "").map((line) => /^ */.exec(line)![0].length)); return lines.map((line) => line.slice(by)).join("\n"); };
const translates = (entry: Entry, text: Text) => text.file === entry.file && text.heading === entry.heading && text.text.trimStart().startsWith(entry.opening);
const pairs = spanish.map((entry) => ({ entry, source: sources.filter((text) => translates(entry, text)) }));

const names = new Map([...read(SPANISH).matchAll(/^\| (\p{Lu}[^|]*) \| (\p{Lu}[^|]*) \|$/gmu)].map(([, en, es]) => [en!, es!] as const));

test("every Spanish text of setup sits under the file, the heading and the first words of one English text (spec/setup.md §18.5)", () => {
  for (const { entry, source } of pairs) {
    assert.equal(new Set(source.map(({ text }) => text)).size, 1, `${entry.file} · ${entry.heading} · "${entry.opening}" is ${source.length} English texts`);
  }
  const keys = spanish.map(({ file, heading, opening }) => `${file} ${heading} ${opening}`);
  assert.equal(new Set(keys).size, keys.length);
  const order = (list: ReadonlyArray<{ file: string; heading: string }>) => [...new Set(list.map(({ file, heading }) => `${file} · ${heading}`))];
  const translated = new Set(order(spanish));
  for (const file of new Set(spanish.map((entry) => entry.file))) {
    const of = (list: ReadonlyArray<{ file: string; heading: string }>) => order(list.filter((each) => each.file === file)).filter((place) => translated.has(place));
    assert.deepEqual(of(spanish), of(sources), `${file}: the headings are in the English order`);
  }
});

test("every screen, question and sentence of setup has its Spanish one, or is named here as English", () => {
  const covered = new Set(pairs.flatMap(({ source }) => source.map(({ text }) => dedented(text))));
  const missing = english.filter(({ text }) => {
    const flat = text.trim();
    const sentence = flat.includes("\n") || (/^[A-Z<(~¿]/.test(flat) && flat.split(/\s+/).length >= FULL_SENTENCE_WORDS);
    return sentence && !covered.has(dedented(text))
      && !STAYS_ENGLISH.some(([start]) => flat.startsWith(start))
      && !SAID_BY_THE_USER.includes(flat.toLowerCase())
      && !NAMES_OF_A_PLACE.some((place) => flat.toLowerCase().startsWith(place));
  });
  for (const listed of [...STAYS_ENGLISH.map(([start]) => start), ...SAID_BY_THE_USER, ...NAMES_OF_A_PLACE]) {
    assert.ok(english.some(({ text }) => text.trim().toLowerCase().startsWith(listed.toLowerCase())), `"${listed}" is no text of setup any more`);
  }
  assert.deepEqual(missing.map(({ file, heading, text }) => `${file} · ${heading} · ${text}`), []);
});

const quotedPhrases = Object.values(PHRASES).filter((phrase) => typeof phrase !== "function");
const translatedCode = (code: string) => {
  const bare = code.replace(/^\//, "");
  const selection = Object.values(SELECTION).find(({ en }) => `${en}:` === code);
  return selection !== undefined ? `${selection.es}:` : names.has(bare) ? code.replace(bare, names.get(bare)!) : code;
};
const matches = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(([whole]) => whole).sort();
const COMMAND = /(?:brew|winget|py|gh|pipx|brain) (?:install|-m|auth|upgrade|link|init|repo|notion)[^\n.;,`]*/g;

function codes(text: string) {
  return {
    placeholders: matches(text, /<[^<>\n]+>/g),
    code: matches(text, /`[^`]+`/g),
    numbers: matches(text, /\d+(?:[.:–-]\d+)*/g),
    marks: matches(text, /^\s*(?:[✓✗?#]+|\d+\.|-)(?= )/gm),
    names: matches(text, /\b(?:GitHub|MarkItDown|Claude Code|Codex|Notion Brain Assistant|Harbor Lane|Robin|Jamie|AGENTS\.md|add-notes)\b/g),
    paths: matches(text, /~\/[\w./-]+/g),
    items: matches(text, /\[s\d[^\]]*\]/g),
  };
}

test("the schedule's Spanish sentences have one home, beside their English, which setup and every other schedule question read (CC-716)", () => {
  assert.ok(spanishEntries(SCHEDULE_SPANISH).every(({ file }) => file === "schedule.md"));
  assert.ok(spanishEntries(SPANISH).every(({ file }) => file !== "schedule.md"));
  const limits = englishTexts(SCHEDULE).filter(({ text }) => /each weekly review|didn't choose one|next weekly review/i.test(text) && text.split(/\s+/).length >= FULL_SENTENCE_WORDS);
  assert.equal(limits.length, 4);
  for (const limit of limits) assert.equal(spanish.filter((entry) => translates(entry, limit)).length, 1, limit.text);
  const leads = read(SCHEDULE).split("\n").filter((line) => line.includes("schedule-es.md"));
  assert.equal(leads.length, 1);
  assert.match(leads[0]!, /^\*\*In Spanish\*\* .*`settings\.language` is `es`.*Otherwise never open it\.$/);
  for (const reader of [`${SETUP}/references/first-value.md`, "brain/brain-weekly-review/references/schedule.md"]) assert.ok(read(reader).includes("](../../brain-catch-up/references/schedule.md)"), reader);
});

test("each pair holds the same placeholders, code, numbers, names, paths and line marks", () => {
  for (const { entry, source } of pairs) {
    const text = dedented(source[0]!.text);
    const label = `${entry.file} · ${entry.opening}`;
    const expected = codes(text);
    expected.code = expected.code.map((code) => `\`${translatedCode(code.slice(1, -1))}\``).sort();
    const { names: saidNames, ...found } = codes(dedented(entry.text));
    const { names: wantedNames, ...wanted } = expected;
    assert.deepEqual(found, wanted, label);
    assert.deepEqual([...new Set(saidNames)], [...new Set(wantedNames)], label);
    assert.equal(entry.text.split("\n").filter((line) => line.trim() !== "").length, text.split("\n").filter((line) => line.trim() !== "").length, `${label}: the same lines`);
  }
});

test("each command to type is byte for byte the English one", () => {
  for (const { entry, source } of pairs.filter(({ entry }) => entry.file === "prerequisites.md")) {
    assert.deepEqual(matches(entry.text, COMMAND), matches(source[0]!.text, COMMAND), entry.opening);
  }
});

test("a phrase the user is told to say is words.ts's, and no English one is left", () => {
  for (const { entry, source } of pairs) {
    for (const phrase of quotedPhrases) {
      if (!source[0]!.text.includes(`"${phrase.en}"`)) continue;
      assert.ok(entry.text.includes(`«${phrase.es}»`), `${entry.file} · ${entry.opening}: «${phrase.es}»`);
    }
    assert.ok(!/"(?!\n)[a-z][^"\n\]]* [^"\n]*"/.test(entry.text), `${entry.file} · ${entry.opening}: Spanish quotes`);
  }
});

test("the line after the minutes prompt is the one of the Spanish prompt's own file, word for word", () => {
  const line = "Escribe las notas en esta página, debajo de la transcripción, y nada más.";
  const said = spanish.filter(({ text }) => text.includes("Escribe las notas"));
  assert.equal(said.length, 2);
  for (const { text } of said) assert.ok(text.endsWith(line), text);
  const prompt = "notion/es/minutes-format.md";
  if (existsSync(join(root, prompt))) assert.ok(read(prompt).includes(line), `${prompt} has another line`);
});

test("a button, page or option in a Spanish text has its Spanish name", () => {
  const says = (text: string, name: string) => new RegExp(`(?<![\\p{L}:] ?)${name}(?!\\p{L})`, "u").test(text);
  assert.ok(names.size >= 8);
  for (const { entry, source } of pairs) {
    for (const [en, es] of [...names].filter(([en]) => ["Brain Data", "How it works", "Tidy capture", "Write up", "Refresh report"].includes(en))) {
      if (says(source[0]!.text, en)) assert.ok(entry.text.includes(es), `${entry.file} · ${entry.opening}: ${es}`);
    }
  }
});

test("the Spanish texts are opened only in Spanish: one conditional line of each skill leads to them (0106 §5.5)", () => {
  const main = read(`${SETUP}/SKILL.md`).split("\n").filter((line) => /\bes\.md/.test(line));
  assert.equal(main.length, 1);
  assert.match(main[0]!, /^- \*\*In Spanish\*\* .*`settings\.language` is `es`.*Otherwise never open it\.$/);
  for (const file of FILES.slice(1)) for (const line of read(file).split("\n").filter((each) => /\bes\.md/.test(each))) assert.match(line, /Spanish|Español/, `${file}: ${line}`);
  const connect = read(`${CONNECT}/SKILL.md`).split("\n").filter((line) => line.includes("spanish-space.md"));
  assert.equal(connect.length, 1);
  assert.match(connect[0]!, /\*\*Titles in Spanish\*\*/);
});

test("the Tasks names of a Spanish space are the manifest's (spec/setup.md §18.3)", () => {
  const manifest = JSON.parse(read("notion/manifest.json"));
  const tasks = manifest.databases.find((database: { key: string }) => database.key === "tasks");
  const property = (key: string) => tasks.properties.find((each: { key: string }) => each.key === key);
  const config = JSON.parse(read("templates/brain/brain.json")).notion.tasks;
  const rows = [...read(`${CONNECT}/references/spanish-space.md`).matchAll(/^ *\| `([a-z_.]+)` \| (.+) \| (.+) \|$/gm)].map(([, key, name, english]) => [key!, name!, english!] as const);
  const manifestKey = new Map([["title", "name"], ["owner", "people"]]);
  const statuses = new Map([["new_task_status", "To Do"], ["waiting_on_status", "Waiting On"], ["wont_do_status", "Won't Do"]]);
  for (const [key, name, english] of rows) {
    const status = statuses.get(key);
    const labels = status === undefined
      ? property(manifestKey.get(key.replace("properties.", "")) ?? key.replace("properties.", ""))?.labels
      : property("status").options.find((option: { labels: { en: string } }) => option.labels.en === status)?.labels;
    assert.deepEqual([name, english], [labels?.es, labels?.en], key);
  }
  const mapped = rows.map(([key]) => key);
  for (const key of Object.keys(config.properties).filter((each) => each !== "meeting_url")) assert.ok(mapped.includes(`properties.${key}`), key);
});

test("the template's link is chosen by the setting: today's row for English, its own row for Spanish (spec/setup.md §18.2)", () => {
  const link = (row: string) => new RegExp(`^\\| \\*\\*${row}\\*\\* \\| (https://\\S+) \\|$`, "m").exec(read("notion/TEMPLATE.md"))?.[1];
  assert.match(link("Link") ?? "", /^https:\/\/sentina\.notion\.site\//);
  const step = read(`${SETUP}/references/notion.md`).split("\n").find((line) => line.startsWith("1. **The template,**"))!;
  assert.match(step, /the row \*\*Link\*\*; with `settings\.language` `es`, the row \*\*Link in Spanish\*\*/);
  if (link("Link in Spanish") !== undefined) assert.notEqual(link("Link in Spanish"), link("Link"));
});

async function freshBrain(context: TestContext): Promise<string> {
  const home = await realpath(await mkdtemp(join(tmpdir(), "setup-spanish-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const target = join(home, "brain");
  assert.equal((await initCopy(target, { now: "2026-12-24T09:00:00Z" })).code, 0);
  return target;
}

const run = async (target: string, ...args: string[]) => {
  const result = await brain([...args, "--brain", target, "--json"]);
  assert.equal(result.code, 0, result.stdout);
  return result.json.data;
};

test("a no to Spanish replies is kept in the log, and changes no setting, no setup state and no lint result (spec/setup.md §18.4)", async (context) => {
  const target = await freshBrain(context);
  const files = async () => [await readFile(join(target, "brain.json"), "utf8"), await readFile(join(target, "AGENTS.md"), "utf8")];
  const before = { files: await files(), setup: (await run(target, "status")).setup };
  assert.deepEqual((await run(target, "log", "find", "language")).lines, []);
  await run(target, "log", "language", "-", "answer=no");
  assert.deepEqual((await run(target, "log", "find", "language")).lines.map(({ pairs }: { pairs: object }) => ({ ...pairs })), [{ answer: "no" }]);
  assert.deepEqual({ files: await files(), setup: (await run(target, "status")).setup }, before);
  assert.deepEqual((await run(target, "lint")).issues.filter(({ path }: { path: string }) => path?.startsWith("log/")), []);
});

test("the commands of a Spanish setup work in the order the skills give: the setting, the space's language, then an id", async (context) => {
  const target = await freshBrain(context);
  await run(target, "config", "set", "settings.language", '"es"');
  assert.match(await readFile(join(target, "AGENTS.md"), "utf8"), /Answer in Spanish/);
  await run(target, "config", "set", "notion.language", '"es"');
  await run(target, "config", "set", "notion.databases.areas", '"b1000000-0000-4000-8000-000000000001"');
  for (const [key, name] of [["properties.status", "Estado"], ["waiting_on_status", "En espera"], ["wont_do_status", "Descartada"]]) await run(target, "config", "set", `notion.tasks.${key}`, JSON.stringify(name));
  const english = await freshBrain(context);
  await run(english, "config", "set", "notion.databases.areas", '"b1000000-0000-4000-8000-000000000001"');
  const refused = await brain(["config", "set", "notion.language", '"es"', "--brain", english, "--json"]);
  assert.equal(refused.json.error.code, "INPUT_INVALID");
  await run(english, "config", "set", "notion.databases.areas", '""');
  await run(english, "config", "set", "notion.language", '"es"');
});

const ORDINARY_WORDS = ["Agent", "Area", "Client", "Domain", "Kept", "Meeting", "Org", "Project", "Standard", "Tidy", "Update", "Write"];

function manifestLabels(value: unknown): Array<{ en: string; es: string }> {
  if (Array.isArray(value)) return value.flatMap(manifestLabels);
  if (value === null || typeof value !== "object") return [];
  const { labels } = value as { labels?: { en: string; es: string } };
  return [...(labels?.es === undefined ? [] : [labels]), ...Object.values(value).flatMap(manifestLabels)];
}

test("with Spanish replies and an English space, every name a setup text uses has its English one, and what is pasted into Notion is English (spec/setup.md §18.5)", () => {
  const manifest = manifestLabels(JSON.parse(read("notion/manifest.json"))).filter(({ en, es }) => en !== es);
  for (const [en, es] of names) {
    const same = manifest.filter((label) => label.es === es);
    if (same.length > 0) assert.ok(same.some((label) => label.en === en || en.startsWith(`${label.en} `)), `${es} is ${en}`);
  }
  const whole = (text: string, name: string) => new RegExp(`(?<![\\p{L}])${name}(?!\\p{L})`, "u").test(text);
  const missing = manifest.filter(({ en, es }) => names.get(en) !== es && !ORDINARY_WORDS.includes(en) && spanish.some(({ text }) => whole(text, es)));
  assert.deepEqual(missing, []);

  const page = read(SPANISH);
  assert.match(page, /The space may be in English \(`notion\.language` isn't `es`\): you still speak Spanish, but .* is the English one/);
  const under = (heading: string) => page.split(`### ${heading}\n`)[1]!.split("\n### ")[0]!;
  const line = /\n```text\n(Write the minutes on this page.*)\n```/.exec(read(`${SETUP}/references/notion.md`))![1]!;
  assert.ok(under("Step 4a: the minutes prompt").startsWith(`\nIn an English space the prompt is the English one, and so is its line, here and at the end of the message about the transcript: \`${line}\`\n`));
  assert.match(under("The checks"), /^\nIn an English space the user writes \*\*Run Today\*\* \(not `\/Today`\)/);
  const always = read(`${SETUP}/references/notion.md`).split("\n").find((each) => each.startsWith("**In a Spanish space**"))!;
  assert.match(always, /with the line that follows the minutes prompt\. In an English space they are the English ones, also when you speak Spanish to the user\.$/);
});

test("a brain that was in a Spanish space and connects an English one follows the skill to English names (spec/setup.md §18.3)", async (context) => {
  const target = await freshBrain(context);
  const notion = async () => JSON.parse(await readFile(join(target, "brain.json"), "utf8")).notion;
  const template = (await notion()).tasks;
  const page = read(`${CONNECT}/references/spanish-space.md`);
  const rows = [...page.matchAll(/^ *\| `([a-z_.]+)` \| (.+) \| (.+) \|$/gm)].map(([, key, es, en]) => ({ key: key!, es: es!, en: en! }));
  const map = async (to: "es" | "en") => { for (const row of rows) await run(target, "config", "set", `notion.tasks.${row.key}`, JSON.stringify(row[to])); };
  const id = (n: number) => `"b1000000-0000-4000-8000-00000000000${n}"`;
  await run(target, "config", "set", "notion.language", '"es"');
  await run(target, "config", "set", "notion.databases.areas", id(1));
  await run(target, "config", "set", "notion.tasks.database", id(2));
  await map("es");

  const english = page.split("## An English space, in a brain that holds `es`\n")[1] ?? "";
  for (const path of ["notion.databases.areas", "notion.tasks.database"]) await run(target, "config", "set", path, '""');
  await run(target, "config", "set", "notion.databases.areas", id(3));
  assert.equal((await notion()).language, "es", "the program can't know: storing an id leaves the language as it was");
  assert.equal((await brain(["config", "unset", "notion.language", "--brain", target, "--json"])).json.error.code, "INPUT_INVALID", "and after an id it is too late");
  await run(target, "config", "set", "notion.databases.areas", '""');

  const commands = [...english.matchAll(/`brain (config (?:set|unset) [^`]+)`/g)].map(([, command]) => command!.split(" "));
  assert.deepEqual(commands, [["config", "unset", "notion.language"]]);
  for (const command of commands) await run(target, ...command);
  await map("en");
  await run(target, "config", "set", "notion.databases.areas", id(3));
  const after = await notion();
  assert.equal(after.language, undefined);
  for (const row of rows) {
    const [part, key] = row.key.split(".");
    const value = key === undefined ? template[part!] : template[part!][key];
    if (typeof value === "string" && value !== "") assert.equal(row.en, value, row.key);
  }
  assert.ok(english.indexOf("before the first id") >= 0 && english.indexOf("The old ids") < english.indexOf("The language."));
  assert.match(read(`${CONNECT}/SKILL.md`), /\*\*Titles in Spanish\*\*, or in English while `notion\.language` is `es`: follow \[references\/spanish-space\.md\]/);
});
