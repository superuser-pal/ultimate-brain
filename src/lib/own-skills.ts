import { join } from "node:path";

import { isMap, isScalar, parseDocument, type Pair, type YAMLMap } from "yaml";

import { BrainError } from "./errors.ts";
import { parseFrontmatter } from "./frontmatter.ts";
import { isRecord } from "./input.ts";
import { loadSchemas } from "./schemas.ts";
import { byteOrder, sha256, TREES, type Manifest, type PackageSnapshot, type SnapshotSkill } from "./skills-snapshot.ts";
import { parseVersion } from "./skills-range.ts";
import { folderNames, isNoise, listFilesSync, readFileIfRegular, sameButLineEndings } from "./tree-files.ts";

export const SKILL_FILE = "SKILL.md";
export const NO_BASELINE = "none";

export interface SkillKeys { name: string | null; replaces: string | null; baseline: string | null; unattended: string | null }
export interface OwnSkill { name: string; baseline: string; unattended: boolean }

export function skillKeys(source: string | Buffer | null): SkillKeys | null {
  if (source === null) return null;
  let attributes;
  try { attributes = parseFrontmatter(source.toString()).attributes; } catch { return null; }
  const metadata = isRecord(attributes.metadata) ? attributes.metadata : {};
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  return { name: text(attributes.name), replaces: text(metadata.replaces), baseline: text(metadata.baseline), unattended: text(metadata.unattended) };
}

export const isBaseline = (value: string | null): value is string => value !== null && (value === NO_BASELINE || parseVersion(value) !== undefined);

export function ownFrom(name: string, sources: ReadonlyArray<string | Buffer | null>): OwnSkill | null {
  const keys = sources.map(skillKeys);
  if (keys.length === 0 || !keys.every((entry) => entry !== null && entry.name === name && entry.replaces === name && isBaseline(entry.baseline))) return null;
  return { name, baseline: keys[0]!.baseline!, unattended: keys.every((entry) => entry!.unattended === "yes") };
}

export function ownSkill(root: string, name: string): OwnSkill | null {
  if (!TREES.every((tree) => folderNames(join(root, tree)).includes(name))) return null;
  return ownFrom(name, TREES.map((tree) => readFileIfRegular(join(root, tree, name, SKILL_FILE))));
}

export function ownSkills(root: string): OwnSkill[] {
  return folderNames(join(root, TREES[0])).sort(byteOrder).flatMap((name) => ownSkill(root, name) ?? []);
}

export const ownNames = (root: string): Set<string> => new Set(ownSkills(root).map((skill) => skill.name));

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function foldersNamed(root: string, tree: string, name: string): string[] {
  return folderNames(join(root, tree))
    .filter((folder) => sameName(folder, name) || sameName(skillKeys(readFileIfRegular(join(root, tree, folder, SKILL_FILE)))?.name ?? "", name))
    .sort(byteOrder);
}

export interface BaselineFile { path: string; sha256: string; bytes: number; text: string | null }
export interface Baseline { format: 1; skill: string; version: string; files: BaselineFile[] }

export const baselinePath = (name: string): string => `_skills/${name}.json`;

export function readBaseline(root: string, name: string, version: string): Baseline | null {
  const bytes = readFileIfRegular(join(root, baselinePath(name)));
  if (bytes === null) return null;
  let value: unknown;
  try { value = JSON.parse(bytes.toString("utf8")); } catch { return null; }
  if (!loadSchemas().skillBaseline(value)) return null;
  const record = value as Baseline;
  if (record.skill !== name || record.version !== version) return null;
  return record.files.every((file) => file.text === null || (Buffer.byteLength(file.text) === file.bytes && sha256(file.text) === file.sha256)) ? record : null;
}

export function textOf(bytes: Buffer): string | null {
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

export function baselineOf(skill: SnapshotSkill, version: string, bytesOf: (path: string) => Buffer): Baseline {
  return { format: 1, skill: skill.name, version, files: skill.files.map((file) => ({ path: file.path, sha256: file.sha256, bytes: file.bytes, text: textOf(bytesOf(file.path)) })) };
}

export const serializeBaseline = (baseline: Baseline): string => `${JSON.stringify(baseline, null, 2)}\n`;

export function changedSince(baseline: Baseline, skill: SnapshotSkill): string[] {
  const before = new Map(baseline.files.map((file) => [file.path, file.sha256]));
  const after = new Map(skill.files.map((file) => [file.path, file.sha256]));
  return [...new Set([...before.keys(), ...after.keys()])].filter((path) => before.get(path) !== after.get(path)).sort(byteOrder);
}

export const skillIn = (manifest: Manifest | null | undefined, name: string): SnapshotSkill | undefined => manifest?.skills.find((skill) => skill.name === name);

export interface YourSkill extends OwnSkill { behind: boolean | null }

export function yourSkills(root: string, pkg: PackageSnapshot): YourSkill[] {
  return ownSkills(root).map(({ name, baseline, unattended }) => {
    const skill = pkg.reason === null ? skillIn(pkg.manifest, name) : undefined;
    const record = readBaseline(root, name, baseline);
    return { name, baseline, behind: skill === undefined || record === null ? null : changedSince(record, skill).length > 0, unattended };
  });
}

export function ownSkillProblems(root: string): Array<{ path: string; message: string }> {
  const found: Array<{ path: string; message: string }> = [];
  const folders = [...new Set(TREES.flatMap((tree) => folderNames(join(root, tree))))].sort(byteOrder);
  for (const folder of folders) {
    const said = TREES.map((tree) => ({ path: `${tree}/${folder}`, keys: skillKeys(readFileIfRegular(join(root, tree, folder, SKILL_FILE))) }));
    const saying = said.filter(({ keys }) => keys !== null && keys.replaces !== null);
    if (saying.length === 0) continue;
    const elsewhere = saying.filter(({ keys }) => keys!.replaces !== folder);
    if (elsewhere.length > 0) {
      for (const { path, keys } of elsewhere) found.push({ path, message: `${path} says it replaces ${keys!.replaces}, but a version of yours stands in for a product skill only in the folder ${keys!.replaces}: rename it, or take out replaces` });
      continue;
    }
    if (ownSkill(root, folder) === null) {
      const { path, keys } = saying.find(({ keys: own }) => !isBaseline(own!.baseline) || own!.name !== folder) ?? saying[0]!;
      const reason = !isBaseline(keys!.baseline) ? `its baseline isn't a version or ${NO_BASELINE}` : keys!.name !== folder ? "its name is another" : "only one of the two trees says so";
      found.push({ path, message: `${path} says it replaces ${folder}, but ${reason}: run brain skills own ${folder}` });
      continue;
    }
    const different = firstDifference(root, folder);
    if (different !== null) found.push({ path: said[0]!.path, message: `your ${folder} isn't the same in both trees: ${different}; copy the one you mean over the other` });
  }
  return found;
}

function firstDifference(root: string, name: string): string | null {
  const trees = TREES.map((tree) => new Set(listFilesSync(join(root, tree, name)).filter((path) => !isNoise(path))));
  for (const path of [...new Set(trees.flatMap((files) => [...files]))].sort(byteOrder)) {
    const [a, b] = TREES.map((tree) => readFileIfRegular(join(root, tree, name, path)));
    if (a === null || b === null || !sameButLineEndings(a!, b!)) return path;
  }
  return null;
}

interface Edit { start: number; end: number; text: string }

export function withOwnKeys(source: string, where: string, keys: { name: string; baseline: string; unattended: boolean }): string {
  const refuse = (why: string) => new BrainError("INPUT_INVALID", `${where}: ${why}. Nothing was written.`);
  const opening = /^---(\r\n|\n)/.exec(source);
  let before: Record<string, unknown>;
  try { before = parseFrontmatter(source).attributes; } catch (error) { throw refuse(`its frontmatter can't be read (${error instanceof Error ? error.message.split("\n")[0] : String(error)})`); }
  const eol = opening![1]!;
  const offset = opening![0].length;
  const yaml = source.slice(offset, offset + /^---(?:\r\n|\n|$)/m.exec(source.slice(offset))!.index);
  if (before.metadata !== undefined && before.metadata !== null && !isRecord(before.metadata)) throw refuse("its metadata isn't a map of keys to values");
  const wanted: Array<[string, string, string]> = [["replaces", keys.name, keys.name], ["baseline", keys.baseline, `"${keys.baseline}"`], ["unattended", keys.unattended ? "yes" : "no", keys.unattended ? '"yes"' : '"no"']];
  const expected = { ...before, name: keys.name, metadata: { ...(isRecord(before.metadata) ? before.metadata : {}), ...Object.fromEntries(wanted.map(([key, value]) => [key, value])) } };

  const document = parseDocument(yaml, { schema: "core" });
  const map = document.contents as YAMLMap | null;
  const edits: Edit[] = [];
  const pairOf = (node: YAMLMap | null, key: string) => node?.items.find((item) => isScalar(item.key) && item.key.value === key) as Pair | undefined;
  const replaceValue = (pair: Pair, text: string) => {
    const range = (pair.value as { range?: [number, number, number] } | null)?.range;
    if (range === undefined) throw refuse("its frontmatter can't be changed safely");
    edits.push({ start: range[0], end: range[1], text: range[0] === range[1] ? ` ${text}` : text });
  };
  const namePair = pairOf(map, "name");
  if (namePair === undefined) edits.push({ start: 0, end: 0, text: `name: ${keys.name}${eol}` });
  else if (before.name !== keys.name) replaceValue(namePair, keys.name);

  const pair = pairOf(map, "metadata");
  const block = wanted.map(([key, , text]) => `  ${key}: ${text}${eol}`).join("");
  if (pair === undefined) edits.push({ start: yaml.length, end: yaml.length, text: `metadata:${eol}${block}` });
  else if (!isMap(pair.value)) {
    const range = (pair.value as { range?: [number, number, number] } | null)?.range;
    const at = range?.[1] ?? yaml.length;
    const lineEnd = yaml.indexOf("\n", at);
    if (range !== undefined && range[1] > range[0]) edits.push({ start: range[0], end: range[1], text: "" });
    edits.push({ start: lineEnd === -1 ? yaml.length : lineEnd + 1, end: lineEnd === -1 ? yaml.length : lineEnd + 1, text: block });
  } else {
    const metadata = pair.value;
    const missing: string[] = [];
    for (const [key, value, text] of wanted) {
      const existing = pairOf(metadata, key);
      if (existing === undefined) missing.push(`${key}: ${text}`);
      else if (!isRecord(before.metadata) || before.metadata[key] !== value) replaceValue(existing, text);
    }
    if (missing.length > 0) {
      const first = (metadata.items[0]?.key as { range?: [number, number, number] } | undefined)?.range?.[0];
      if (metadata.flow === true) {
        const at = first ?? metadata.range![0] + 1;
        edits.push({ start: at, end: at, text: first === undefined ? missing.join(", ") : `${missing.join(", ")}, ` });
      } else {
        const at = first!;
        const indent = yaml.slice(yaml.lastIndexOf("\n", at - 1) + 1, at);
        edits.push({ start: at, end: at, text: missing.map((line) => `${line}${eol}${indent}`).join("") });
      }
    }
  }
  let next = yaml;
  for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end)) next = `${next.slice(0, edit.start)}${edit.text}${next.slice(edit.end)}`;
  const result = `${source.slice(0, offset)}${next}${source.slice(offset + yaml.length)}`;
  let after: unknown;
  try { after = parseFrontmatter(result).attributes; } catch { after = null; }
  if (JSON.stringify(sorted(after)) !== JSON.stringify(sorted(expected))) throw refuse("its frontmatter can't be changed safely");
  return result;
}

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => byteOrder(a, b)).map(([key, entry]) => [key, sorted(entry)]));
}
