import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { inspect, isDeepStrictEqual } from "node:util";

import { parseFrontmatter, readFrontmatter } from "../src/lib/frontmatter.ts";
import { parseNote } from "../src/lib/notes.ts";
import { readPlainYaml } from "../src/lib/plain-yaml.ts";
import { damaged, KEYS, madeUp, seeded, VALUES, wellFormed } from "./frontmatter-cases.ts";
import { speedNotes } from "./speed-notes.ts";

const REPO = join(import.meta.dirname, "..");
const file = (yaml: string) => `---\n${yaml}---\nBody\n`;

function outcome(read: (source: string) => { attributes: unknown; body: string }, source: string): unknown {
  try {
    const { attributes, body } = read(source);
    return { attributes, body };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

const shown = (value: unknown) => inspect(value, { depth: Infinity, maxArrayLength: null, maxStringLength: null });

function sameAsLibrary(source: string, what = JSON.stringify(source)): void {
  const [ours, library] = [outcome(readFrontmatter, source), outcome(parseFrontmatter, source)];
  if (isDeepStrictEqual(ours, library) && shown(ours) === shown(library)) return;
  assert.fail(`${what}\nread:    ${shown(ours)}\nlibrary: ${shown(library)}`);
}

function markdownFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith(".md") ? [path] : [];
  });
}

const shipped = ["tests/fixtures", "spec", "templates", ".agents/skills"].flatMap((folder) => markdownFiles(join(REPO, folder))).map((path) => ({ path, text: readFileSync(path, "utf8") }));

test("every fixture, spec example, template and skill is read as the library reads it", () => {
  let plain = 0;
  let compared = 0;
  for (const { path, text } of shipped) {
    const examples = [...text.matchAll(/^```(?:ya?ml|markdown|md)\n([\s\S]*?)^```$/gm)].map((match) => match[1]!);
    for (const source of [text, ...examples, ...examples.map(file)]) {
      sameAsLibrary(source, path);
      compared += 1;
      const yaml = /^---\n([\s\S]*?)^---$/m.exec(source)?.[1];
      if (yaml !== undefined && readPlainYaml(yaml) !== null) plain += 1;
    }
  }
  assert.ok(compared > 200 && plain > 50, `${plain} of ${compared} read plainly`);
});

test("the made-up brain is read as the library reads it", () => {
  for (const [path, source] of speedNotes(600).files) sameAsLibrary(source, path);
});

test("each odd key and value is read as the library reads it, wherever it stands", () => {
  for (const value of VALUES) {
    for (const yaml of [
      `reach: ${value}\n`, `id: a\nreach: ${value}\ntype: b\n`, `a:\n  reach: ${value}\n`, `a:\n  - ${value}\n`, `a:\n- ${value}\n- b\n`, `a:\n  - b: ${value}\n    c: d\n`,
      `a: [${value}]\n`, `a: [x, ${value}]\n`, `a: "${value}"\n`, `a: '${value}'\n`, `a: x ${value}\n`, `a: ${value} x\n`, `a: |\n  ${value}\n`, `a: ${value}\n  more\n`, `a: ${value}\n\n  more\n`, `${value}\n`, `${value}: a\n`,
    ]) {
      sameAsLibrary(file(yaml));
      sameAsLibrary(file(yaml).replaceAll("\n", "\r\n"));
    }
  }
  for (const key of KEYS) for (const yaml of [`${key}: x\n`, `id: a\n${key}: x\n`, `${key}: x\n${key}: y\n`, `a:\n  ${key}: x\n`, `a:\n  - ${key}: x\n    b: y\n`, `${key}:\n  - x\n`, `${key}:x\n`, `${key} : x\n`, `${key}:\n`]) sameAsLibrary(file(yaml));
});

test("made-up and damaged frontmatter is read as the library reads it, errors included", () => {
  const random = seeded(707);
  const heads = shipped.filter(({ text }) => text.startsWith("---\n")).map(({ text }) => text.slice(0, 1500));
  let plain = 0;
  const cases = 24_000;
  for (let index = 0; index < cases; index += 1) {
    const kind = index % 4;
    const source = kind === 0 ? file(madeUp(random)) : kind === 1 ? file(wellFormed(random)) : damaged(random, kind === 2 ? file(wellFormed(random)) : heads[Math.floor(random() * heads.length)]!);
    sameAsLibrary(source);
    const yaml = /^---\n([\s\S]*?)^---$/m.exec(source)?.[1];
    if (yaml !== undefined && readPlainYaml(yaml) !== null) plain += 1;
  }
  assert.ok(plain > cases / 10, `only ${plain} of ${cases} were read without the library, so this compares too little`);
});

test("what isn't plain goes back to the library", () => {
  for (const yaml of [
    "", "\n", "# note\na: b\n", "a: b # note\n", "a:\tb\n", "a: b\r\n", "a: b\na: c\n", "a: 'b'\n", "a: |\n  b\n", "a: >\n  b\n", "a: &x b\n", "a: *x\n", "a: !!str 1\n", "a: {b: c}\n", "a: [\"b\"]\n", "a: [b, [c]]\n",
    "a: 1.5\n", "a: 1e5\n", "a: 0x1F\n", "a: 0o17\n", "a: -1\n", "a: 1234567890123456\n", "a: ~\n", "a: b\n  c\n", "__proto__: a\n", "true: a\n", "1: a\n", "\"a\": b\n", "a: b\u00a0\n", "\u00a0a: b\n", "\ufeffa: b\n", "a: b\u0085\n", "a: b\u0000\n", "a: \"\\u00e9\"\n", "- a\n", "a\n",
    `${"k".repeat(101)}: a\n`, Array.from({ length: 40 }, (_, depth) => `${" ".repeat(depth)}a:\n`).join(""),
  ]) assert.equal(readPlainYaml(yaml), null, JSON.stringify(yaml));
});

test("what the brain writes is read without the library", () => {
  const yaml = "id: dec-7k2m9q4x\ntitle: \"Precio: 90k\"\nsummary: ¿Cuánto cuesta la migración?\ncreated: 2026-12-24\nversion: 3\nchecked: true\nexplicit: null\nempty:\naliases: [Diseño, Web site]\nnone: []\nfacts:\n  budget: 90000 EUR\ntimeline:\n  - field: budget\n    items:\n      - s1.i1\n  - field: launch\nsources:\n- src-1a2b3c4d\n";
  assert.deepEqual(readPlainYaml(yaml), {
    id: "dec-7k2m9q4x", title: "Precio: 90k", summary: "¿Cuánto cuesta la migración?", created: "2026-12-24", version: 3, checked: true, explicit: null, empty: null, aliases: ["Diseño", "Web site"], none: [],
    facts: { budget: "90000 EUR" }, timeline: [{ field: "budget", items: ["s1.i1"] }, { field: "launch" }], sources: ["src-1a2b3c4d"],
  });
  sameAsLibrary(file(yaml));
});

test("a mark that keeps a note local is read the same however it is written", () => {
  const body = "Body\n";
  for (const [head, reach] of [
    ["id: dec-1\nreach: local\n", "local"], ["id: dec-1\nreach: \"local\"\n", "local"], ["id: dec-1\nreach: 'local'\n", "local"], ["id: dec-1\nreach: local # mine\n", "local"], ["id: dec-1\r\nreach: local\r\n", "local"],
    ["id: dec-1\n\"reach\": local\n", "local"], ["id: dec-1\nreach: &r local\n", "local"], ["id: dec-1\nreach: !!str local\n", "local"], ["id: dec-1\nreach: >-\n  local\n", "local"], ["id: dec-1\nreach:\n  local\n", "local"], ["id: dec-1\nreach:   local   \n", "local"],
  ] as const) {
    const eol = head.includes("\r") ? "\r\n" : "\n";
    for (const start of ["", "\ufeff"]) {
      const note = parseNote("a.md", `${start}---${eol}${head}---${eol}${body}`);
      assert.ok("attributes" in note, JSON.stringify(head));
      assert.equal(note.attributes.reach, reach, JSON.stringify(head));
      assert.equal(note.body, body);
    }
  }
});

test("frontmatter that can't be read keeps its code and message", () => {
  const problem = (source: string) => { const found = parseNote("a.md", source); assert.ok("code" in found, JSON.stringify(source)); return [found.code, found.message]; };
  assert.deepEqual(problem("No fence\n"), ["NOT_A_NOTE", "no frontmatter"]);
  assert.deepEqual(problem("---\ntype: decision\n---\n"), ["NOT_A_NOTE", "frontmatter has no id"]);
  assert.deepEqual(problem("---\nid: a\nBody with no closing fence\n"), ["UNPARSEABLE", "YAML frontmatter is missing its closing delimiter"]);
  assert.deepEqual(problem("---\n- id\n---\n"), ["UNPARSEABLE", "YAML frontmatter must contain a top-level mapping"]);
  assert.match(problem("---\nid: a\nid: b\n---\n")[1]!, /^Invalid YAML frontmatter: Map keys must be unique at line 2, column 1/);
  assert.match(problem("---\nid: a\nreach: \"local\n---\n")[1]!, /^Invalid YAML frontmatter: Missing closing "quote/);
});
