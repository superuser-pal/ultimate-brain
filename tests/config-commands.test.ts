import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { loadSchemas } from "../src/lib/schemas.ts";
import { brain, fixtureCopy } from "./helpers.ts";

type Schema = Record<string, any>;
interface Printed { text: string; inBlock: boolean; line: number }

const root = join(import.meta.dirname, "..");
const PLACEHOLDER = /<[^<>]+>|\bNNNN\b/g;
const SAMPLES = ["0001", "per-00000000", "a1000000-0000-4000-8000-0000000000ff"];
const COMMAND = /\bbrain config (?:get|set|unset)\b(?:'[^']*'|"[^"]*"|[^'"`;&|\n])*/g;

function printedIn(markdown: string): Printed[] {
  const found: Printed[] = [];
  const lineAt = (offset: number) => markdown.slice(0, offset).split("\n").length;
  for (const block of markdown.matchAll(/^([ \t]*)(```+|~~~+)[^\n]*\n([\s\S]*?)^[ \t]*\2/gm)) {
    for (const [text] of block[3]!.replace(/#.*$/gm, "").matchAll(COMMAND)) found.push({ text: text.trim(), inBlock: true, line: lineAt(block.index) });
  }
  const prose = markdown.replace(/^([ \t]*)(```+|~~~+)[^\n]*\n[\s\S]*?^[ \t]*\2[^\n]*/gm, (block) => block.replace(/[^\n]/g, " "));
  for (const span of prose.matchAll(/(?<!`)(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g)) {
    for (const [text] of span[2]!.replaceAll("\\|", "|").matchAll(COMMAND)) found.push({ text: text.trim(), inBlock: false, line: lineAt(span.index) });
  }
  return found;
}

function wordsOf(command: string): string[] {
  return [...command.matchAll(/(?:'[^']*'|"[^"]*"|<[^<>]+>|[^\s'"<])+/g)].map(([word]) => word.replace(/'([^']*)'|"([^"]*)"/g, (_, single, double) => single ?? double));
}

const brainSchema = loadSchemas().brain.schema as Schema;

function alternatives(node: Schema): Schema[] {
  if (node.$ref !== undefined) return alternatives(String(node.$ref).slice(2).split("/").reduce((at: Schema, name) => at[name], brainSchema));
  return node.oneOf === undefined ? [node] : node.oneOf.flatMap(alternatives);
}

function keysNamed(path: string): string[] {
  const walk = (nodes: Schema[], segments: string[], before: string[]): string[] => {
    const [segment, ...rest] = segments;
    if (segment === undefined) return [before.join(".")];
    return nodes.flatMap((node) => {
      const properties: Schema = node.properties ?? {};
      if (/^<[^<>]+>$/.test(segment)) return Object.keys(properties).flatMap((name) => walk(alternatives(properties[name]), rest, [...before, name]));
      if (Object.hasOwn(properties, segment)) return walk(alternatives(properties[segment]), rest, [...before, segment]);
      const named = node.propertyNames?.pattern;
      return named !== undefined && new RegExp(named, "u").test(segment) ? walk(alternatives(node.additionalProperties), rest, [...before, segment]) : [];
    });
  };
  return walk([brainSchema], path.split("."), []);
}

function sampleOf(node: Schema): unknown {
  const [first] = alternatives(node);
  if (first!.const !== undefined) return first!.const;
  if (first!.enum !== undefined) return first!.enum[0];
  if (first!.type === "object") return Object.fromEntries((first!.required ?? []).map((name: string) => [name, sampleOf(first!.properties[name])]));
  return { string: "Sample", boolean: true, integer: 1, number: 1, array: [] }[first!.type as string];
}

const nodeAt = (path: string): Schema => path.split(".").reduce((node: Schema, name) => alternatives(node).find((one) => one.properties?.[name])?.properties[name] ?? {}, brainSchema);

async function brains(dir: string) {
  const path = join(dir, "brain.json");
  const connected = JSON.parse(readFileSync(path, "utf8")) as Schema;
  const states = [connected, { ...connected, notion: { ...connected.notion, databases: {} } }];
  const accepts = async (words: string[]) => {
    let refusal = "";
    for (const state of states) {
      await writeFile(path, JSON.stringify(state));
      const run = await brain([...words, "--brain", dir, "--json"]);
      if (run.code === 0) return undefined;
      refusal = run.json?.error?.message ?? run.stderr;
      if (words[1] === "get" && refusal.startsWith("No configuration value at ")) return undefined;
    }
    return refusal;
  };
  return async ({ text, inBlock }: Printed): Promise<string | undefined> => {
    const words = wordsOf(text).slice(1);
    const at = words.indexOf("--brain");
    if (at !== -1) words.splice(at, 2);
    const given = words.filter((word) => word !== "--json");
    const [, verb, path, value, ...extra] = given;
    if (path === undefined) return verb === "get" || !inBlock ? undefined : "it names no setting";
    const keys = keysNamed(path);
    if (keys.length === 0) return `${path} is no setting of brain.json`;
    if (value === undefined && verb === "set" && !inBlock) return undefined;
    let refusal: string | undefined;
    for (const key of keys) {
      const values = value === undefined ? [undefined]
        : /^<[^<>]+>$/.test(value) ? [JSON.stringify(key.split(".").reduce((at: any, name) => at?.[name], connected) ?? sampleOf(nodeAt(key)))]
          : value.search(PLACEHOLDER) !== -1 ? [...SAMPLES, sampleOf(nodeAt(key))].map((sample) => value.replace(PLACEHOLDER, String(sample))) : [value];
      for (const one of values) {
        refusal = await accepts(["config", verb!, key, ...(one === undefined ? [] : [one]), ...extra]);
        if (refusal === undefined) return undefined;
      }
    }
    return refusal;
  };
}

function guides(): string[] {
  const inFolder = (folder: string) => readdirSync(join(root, folder), { recursive: true, encoding: "utf8" }).filter((path) => path.endsWith(".md")).map((path) => join(folder, path));
  return ["README.md", ...["docs", "brain", "templates", "notion"].flatMap(inFolder)];
}

test("the program accepts every brain config command the guides and the skills print (CC-721)", async (context) => {
  const problemOf = await brains(await fixtureCopy(context));
  const problems: string[] = [];
  let checked = 0;
  for (const file of guides()) {
    const markdown = readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
    const printed = printedIn(markdown);
    assert.equal(printed.length, [...markdown.matchAll(/\bbrain config (?:get|set|unset)\b/g)].length, `${file}: write each brain config command as code, so this test can read it`);
    for (const one of printed) {
      checked += 1;
      const problem = await problemOf(one);
      if (problem !== undefined) problems.push(`${file}:${one.line}: ${one.text}: ${problem}`);
    }
  }
  assert.ok(checked > 50, `only ${checked} commands were found`);
  assert.deepEqual(problems, []);
});

test("a settings command that fails is found, in a sentence, a table and a block (CC-721)", async (context) => {
  const problemOf = await brains(await fixtureCopy(context));
  const problems = async (markdown: string) => {
    const found: string[] = [];
    for (const one of printedIn(markdown)) {
      const problem = await problemOf(one);
      if (problem !== undefined) found.push(problem);
    }
    return found;
  };
  for (const [markdown, problem] of [
    ["run `brain config set settings.language es`", /not JSON/],
    ["run `brain config set settings.language '\"fr\"'`", /would be invalid/],
    ["| x | `brain config set settings.weekly.max_usd 0` |", /would be invalid/],
    ["`brain config unset settings.langage`", /settings\.langage is no setting/],
    ["`brain config get notion.tasks.propertys.<key>`", /is no setting/],
    ["`brain config get settings.gh extra words`", /Unexpected argument/],
    ["`brain config unset settings.gh --force`", /--force/],
    ["```sh\ncd ~/brain\nbrain config set settings.gh\n```\n", /needs <dot\.path> and <json-value>/],
  ] as const) {
    const found = await problems(markdown);
    assert.equal(found.length, 1, markdown);
    assert.match(found[0]!, problem, markdown);
  }
  for (const markdown of [
    "`brain config set settings.language '\"es\"'` and `brain config unset settings.language`",
    "`brain config set notion.language '\"es\"'`, `brain config set notion.databases.<key> '\"<id>\"'`",
    "`brain config set notion.template_version '\"<NNNN>\"'`, `brain config set owner.person '\"<per- id>\"'`",
    "`brain config set settings.style '<value>' && brain config get settings --brain . --json`",
  ]) assert.deepEqual(await problems(markdown), [], markdown);
});
