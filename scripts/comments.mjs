import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import ts from "typescript";

import { ROOT, command, fail, tryCommand } from "./common.mjs";

export const BASELINE = "scripts/comments-baseline.json";
const SOURCE = /\.(?:ts|mts|cts|js|mjs|cjs)$/;
const EXCLUDED = /^(?:\.agents|sources|dist|node_modules)\//;
const DIRECTIVE = /^(?:#!|\/\/\/\s*<reference\b|\/\/\s*@ts-|\/\*\s*@ts-)/;
const NOTICE = /\b(?:Copyright|SPDX-License-Identifier)\b/;
const MARK = "\u0000";
const STABLE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

const USAGE = `Usage: node scripts/comments.mjs <command>
  check             fail when a file has more or fewer comments than ${BASELINE} allows
  update            lower ${BASELINE} to the current counts (writes it when missing); refuses to raise one
  list <path...>    print each comment block as JSON, for classification
  strip <path...>   remove every comment from the files (directives and license notices stay)
  release <version> fail when the baseline rose since the last release, or a planned release lowers nothing`;

export function commentRanges(path, text) {
  const kind = /\.[mc]?ts$/.test(path) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind);
  const ranges = new Map();
  const add = (found) => found?.forEach((range) => ranges.set(range.pos, range));
  const visit = (node) => {
    add(ts.getLeadingCommentRanges(text, node.getFullStart()));
    add(ts.getTrailingCommentRanges(text, node.end));
    node.getChildren(file).forEach(visit);
  };
  visit(file);
  const header = file.statements[0]?.getStart(file) ?? text.length;
  return [...ranges.values()]
    .sort((a, b) => a.pos - b.pos)
    .map(({ pos, end }) => ({ pos, end, text: text.slice(pos, end) }))
    .filter((range) => !DIRECTIVE.test(range.text) && !(range.end <= header && NOTICE.test(range.text)));
}

export function commentBlocks(path, text) {
  const lineOf = (offset) => text.slice(0, offset).split("\n").length;
  const blocks = [];
  for (const range of commentRanges(path, text)) {
    const start = text.lastIndexOf("\n", range.pos - 1) + 1;
    const stop = text.indexOf("\n", range.end) === -1 ? text.length : text.indexOf("\n", range.end);
    const whole = text.slice(start, range.pos).trim() === "" && text.slice(range.end, stop).trim() === "";
    const line = lineOf(range.pos);
    const previous = blocks.at(-1);
    if (previous && whole && previous.whole && range.text.startsWith("//") && previous.text.startsWith("//") && line === previous.endLine + 1) {
      previous.text += `\n${range.text}`;
      previous.endLine = line;
      continue;
    }
    blocks.push({ path, line, endLine: lineOf(range.end), whole, text: range.text });
  }
  return blocks;
}

export function stripComments(path, text) {
  let result = text;
  for (const range of commentRanges(path, text).reverse()) {
    const start = result.lastIndexOf("\n", range.pos - 1) + 1;
    const newline = result.indexOf("\n", range.end);
    const stop = newline === -1 ? result.length : newline;
    const before = result.slice(start, range.pos);
    const after = result.slice(range.end, stop);
    if (before.trim() === "" && after.trim() === "") {
      result = result.slice(0, start) + MARK + result.slice(stop);
    } else if (after.trim() === "") {
      result = result.slice(0, range.pos).replace(/[ \t]+$/, "") + result.slice(stop);
    } else {
      const tail = result.slice(range.end).replace(/^[ \t]+/, "");
      const head = /^[)\]},;]/.test(tail) ? result.slice(0, range.pos).replace(/[ \t]+$/, "") : result.slice(0, range.pos);
      result = head + (/\w$/.test(head) && /^\w/.test(tail) ? " " : "") + tail;
    }
  }
  return tidy(result);
}

function tidy(text) {
  const out = [];
  let removed = false;
  for (const line of text.split("\n")) {
    if (line === MARK) {
      removed = true;
      continue;
    }
    if (removed) {
      removed = false;
      const previous = out.at(-1);
      if (line.trim() === "" && (previous === undefined || previous.trim() === "" || /[{[(]\s*$/.test(previous))) continue;
      if (/^\s*[}\])]/.test(line) && previous !== undefined && previous.trim() === "") out.pop();
    }
    out.push(line);
  }
  return out.join("\n");
}

export function sourceFiles() {
  return command("git", ["ls-files", "-z"]).split("\0").filter((path) => SOURCE.test(path) && !EXCLUDED.test(path)).sort();
}

export function counts(paths = sourceFiles()) {
  const found = {};
  for (const path of paths) {
    const count = commentRanges(path, readFileSync(resolve(ROOT, path), "utf8")).length;
    if (count > 0) found[path] = count;
  }
  return found;
}

function readBaseline() {
  try {
    return JSON.parse(readFileSync(resolve(ROOT, BASELINE), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export function compare(baseline, current, listed = Object.keys(current)) {
  const problems = [];
  for (const path of new Set(listed)) {
    const allowed = baseline[path] ?? 0;
    const found = current[path] ?? 0;
    if (found > allowed) problems.push({ path, allowed, found, rule: "over" });
    else if (found < allowed) problems.push({ path, allowed, found, rule: "under" });
  }
  return problems.sort((a, b) => a.path.localeCompare(b.path));
}

export function previousRelease() {
  const listed = tryCommand("git", ["tag", "--merged", "HEAD", "--list", "v*"]);
  if (!listed.ok) return null;
  const parts = (tag) => STABLE_TAG.exec(tag).slice(1).map(Number);
  const stable = listed.stdout.split("\n").map((tag) => tag.trim()).filter((tag) => STABLE_TAG.test(tag));
  stable.sort((a, b) => {
    const [left, right] = [parts(a), parts(b)];
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
  });
  return stable.at(-1) ?? null;
}

export function baselineAt(ref) {
  const shown = tryCommand("git", ["show", `${ref}:${BASELINE}`]);
  if (!shown.ok || shown.stdout === "") return null;
  try {
    return JSON.parse(shown.stdout);
  } catch {
    return null;
  }
}

const total = (baseline) => Object.values(baseline).reduce((sum, count) => sum + count, 0);

export function releaseProblems(version, current = readBaseline() ?? {}) {
  const tag = previousRelease();
  const before = tag === null ? null : baselineAt(tag);
  if (before === null) return [];
  const problems = [];
  for (const [path, count] of Object.entries(current).sort(([a], [b]) => a.localeCompare(b))) {
    if (count > (before[path] ?? 0)) problems.push(`${path} has ${count} comments in ${BASELINE}, ${before[path] ?? 0} at ${tag}: the baseline only goes down (decision 0126)`);
  }
  const planned = /^\d+\.\d+\.0(?:-|$)/.test(version);
  if (planned && total(current) > 0 && total(current) >= total(before)) {
    problems.push(`${BASELINE} holds ${total(current)} comments, ${total(before)} at ${tag}: a planned release lowers it (decision 0132); clear a folder with /delete-comment`);
  }
  return problems;
}

function release(version) {
  const problems = releaseProblems(version);
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length > 0) process.exitCode = 1;
}

function check() {
  const listed = sourceFiles();
  const problems = compare(readBaseline() ?? {}, counts(listed), listed);
  for (const { path, allowed, found, rule } of problems) {
    const fix = rule === "over"
      ? "new code carries no comments (decision 0126): put the reason in a name, a test, the spec or a decision"
      : "run `node scripts/comments.mjs update` to lower the baseline";
    process.stderr.write(`${path}: ${found} comments, baseline ${allowed}: ${fix}\n`);
  }
  if (problems.length > 0) process.exitCode = 1;
}

function update() {
  const listed = sourceFiles();
  const current = counts(listed);
  const baseline = readBaseline();
  const raised = baseline === null ? [] : compare(baseline, current, listed).filter((problem) => problem.rule === "over");
  if (raised.length > 0) {
    for (const { path, allowed, found } of raised) process.stderr.write(`${path}: ${found} comments, baseline ${allowed}: the baseline only goes down\n`);
    process.exitCode = 1;
    return;
  }
  mkdirSync(dirname(resolve(ROOT, BASELINE)), { recursive: true });
  writeFileSync(resolve(ROOT, BASELINE), `${JSON.stringify(current, Object.keys(current).sort(), 2)}\n`);
  const total = Object.values(current).reduce((sum, count) => sum + count, 0);
  process.stdout.write(`${BASELINE}: ${total} comments in ${Object.keys(current).length} files\n`);
}

function list(paths) {
  const blocks = paths.flatMap((path) => commentBlocks(path, readFileSync(resolve(ROOT, path), "utf8")));
  process.stdout.write(`${JSON.stringify(blocks, null, 1)}\n`);
}

function strip(paths) {
  for (const path of paths) {
    const full = resolve(ROOT, path);
    const before = readFileSync(full, "utf8");
    const after = stripComments(path, before);
    if (after !== before) writeFileSync(full, after);
    process.stdout.write(`${path}: ${commentRanges(path, before).length} removed\n`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...rest] = process.argv.slice(2);
  if (name === "check" && rest.length === 0) check();
  else if (name === "update" && rest.length === 0) update();
  else if (name === "list" && rest.length > 0) list(rest);
  else if (name === "strip" && rest.length > 0) strip(rest);
  else if (name === "release" && rest.length === 1) release(rest[0]);
  else fail(USAGE);
}
