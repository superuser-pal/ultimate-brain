import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import ts from "typescript";

import { ROOT, command, fail, tryCommand } from "./common.mjs";

const CONTRACT = "spec/language.md";
const CATALOGS = "src/text";
const NOT_CATALOGS = new Set(["language.ts", "words.ts", "dates.ts"]);
const LEFT_IN_ENGLISH = "scripts/language-english.json";
const HELP = new Set(["usage", "summary"]);
const CODE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

const USAGE = `Usage: node --experimental-strip-types scripts/language-check.mjs <command>
  moved [<commit>]   fail when an English text that left a converted file since the commit (absent: where the branch left main; "": nothing to compare) is in no catalog
  hardcoded          fail when a file of src/ holds a text of its own, but for the files ${LEFT_IN_ENGLISH} names with a reason`;

export function wordsIn(value, found = []) {
  if (typeof value === "function") return wordsIn(value("${}"), found);
  if (value === null || typeof value !== "object") return found;
  if (typeof value.en === "string") found.push(value.en);
  else for (const inside of Object.values(value)) wordsIn(inside, found);
  return found;
}

export function manifestNames(value, found = new Set()) {
  if (value === null || typeof value !== "object") return found;
  for (const field of ["labels", "former", "block"]) for (const name of [value[field]?.en ?? []].flat()) found.add(name);
  for (const inside of Object.values(value)) manifestNames(inside, found);
  return found;
}

export function personCodes(contract) {
  const listed = /^\*\*The errors a person meets,\*\*[^\n]*$/m.exec(contract)?.[0];
  if (listed === undefined) throw new Error(`${CONTRACT} doesn't list the errors a person meets`);
  return new Set([...listed.matchAll(/`([A-Z][A-Z0-9_]+)`/g)].map(([, code]) => code));
}

export function commandNames(sources) {
  const names = sources.flatMap((source) => [...source.matchAll(/^\s*name: "([a-z-]+(?: [a-z-]+)*)",\n\s*usage: /gm)].map(([, name]) => name));
  return names.flatMap((name) => [name, `brain ${name}`]);
}

const isText = (node) => ts.isStringLiteralLike(node) || ts.isTemplateExpression(node);
const isJoin = (node) => ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken;
const holdsText = (node) => isText(node) || (ts.isParenthesizedExpression(node) && holdsText(node.expression)) || (isJoin(node) && (holdsText(node.left) || holdsText(node.right)));

export function shapeOf(node, wordAt = () => undefined) {
  const inside = (part) => shapeOf(part, wordAt);
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isParenthesizedExpression(node)) return inside(node.expression);
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((span) => inside(span.expression) + span.literal.text).join("");
  if (isJoin(node) && holdsText(node)) return inside(node.left) + inside(node.right);
  if (ts.isConditionalExpression(node)) {
    const choices = [node.whenTrue, node.whenFalse].map(inside);
    return choices.every((choice) => choice === "${}") ? "${}" : `\${${choices.join("|")}}`;
  }
  return wordAt(node) ?? "${}";
}

function englishWordAt(words) {
  const read = (node) => {
    if (ts.isIdentifier(node)) return words[node.text];
    if (ts.isPropertyAccessExpression(node)) return read(node.expression)?.[node.name.text];
    if (ts.isCallExpression(node)) { const made = read(node.expression); return typeof made === "function" && made.length === node.arguments.length ? made("${}") : undefined; }
    return undefined;
  };
  return (node) => { const value = read(node); return typeof value === "string" ? value : undefined; };
}

const LETTERS = /\p{L}{2,}/u;
export function isSentence(shape) {
  if (!/\s/.test(shape)) return false;
  const plain = shape.replace(/\$\{\}/g, " \u0000 ").replace(/\$\{([^{}]*)\}/g, " $1 ");
  const parts = plain.split(/\s+/).filter((part) => part === "\u0000" || LETTERS.test(part));
  if (parts.filter((part) => part !== "\u0000").length >= 2) return true;
  return /\p{L}{2,}[.,:;]? \$\{|\} \p{L}{2,}/u.test(shape);
}

const isProblem = (node) => {
  if (!ts.isObjectLiteralExpression(node)) return false;
  const named = new Set(node.properties.map((property) => property.name?.getText()));
  return named.has("pointer") && named.has("message");
};

const agentError = (node, codes) => {
  const code = ts.isNewExpression(node) ? node.arguments?.[0] : undefined;
  return code !== undefined && ts.isStringLiteralLike(code) && CODE.test(code.text) ? !codes.has(code.text) : undefined;
};

function problemMakers(file, { codes }) {
  const makers = new Map();
  const others = new Set();
  const makesOne = (node) => isProblem(node) || agentError(node, codes) === true || (ts.forEachChild(node, makesOne) ?? false);
  const visit = (node) => {
    const made = ts.isFunctionDeclaration(node) ? node : ts.isVariableDeclaration(node) && node.initializer !== undefined && ts.isArrowFunction(node.initializer) ? node.initializer : undefined;
    if (made !== undefined && node.name !== undefined && ts.isIdentifier(node.name)) {
      const at = made.parameters.findIndex(({ name }) => name.getText(file) === "message");
      if (at !== -1 && made.body !== undefined && makesOne(made.body)) makers.set(node.name.text, at);
      else others.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  for (const name of others) makers.delete(name);
  return makers;
}

function keptBy(node, { codes, names }, makers) {
  const text = ts.isStringLiteralLike(node) ? node.text : undefined;
  if (text !== undefined && names.has(text)) return true;
  for (let at = node; at.parent !== undefined; at = at.parent) {
    const { parent } = at;
    if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isLiteralTypeNode(parent)) return true;
    if (ts.isPropertyAssignment(parent) && parent.name === at) return true;
    if (ts.isPropertyAssignment(parent) && HELP.has(parent.name.getText())) return true;
    if (isProblem(parent)) return true;
    if (ts.isCallExpression(parent) && ts.isIdentifier(parent.expression) && makers.has(parent.expression.text) && parent.arguments[makers.get(parent.expression.text)] === at) return true;
    if (ts.isCallExpression(parent) && parent.expression !== at && ts.isIdentifier(parent.expression) && parent.expression.text === "staysEnglish") return true;
    if (ts.isNewExpression(parent) && ts.isIdentifier(parent.expression)) {
      if (parent.expression.text === "Error") return true;
      const forAgent = agentError(parent, codes);
      if (forAgent !== undefined) return forAgent;
    }
    if (ts.isFunctionLike(at) || ts.isStatement(at)) return false;
  }
  return false;
}

export function textsOf(path, source, rules, wordAt) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const makers = problemMakers(file, rules);
  const found = [];
  const visit = (node) => {
    if (holdsText(node)) {
      const shape = shapeOf(node, wordAt);
      if (isSentence(shape)) found.push({ shape, line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1, kept: keptBy(node, rules, makers) });
      insideOf(node);
      return;
    }
    ts.forEachChild(node, visit);
  };
  const insideOf = (node) => {
    if (ts.isTemplateExpression(node)) node.templateSpans.forEach((span) => visit(span.expression));
    else if (ts.isParenthesizedExpression(node)) insideOf(node.expression);
    else if (isJoin(node)) [node.left, node.right].forEach((side) => (holdsText(side) ? insideOf(side) : visit(side)));
  };
  visit(file);
  return found;
}

function englishSide(path, source, rules, wordAt) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const shapes = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "texts" && node.arguments.length > 0) {
      const [english] = node.arguments;
      shapes.push(...textsOf(path, `(${english.getText(file)})`, rules, wordAt).map(({ shape }) => shape));
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return shapes;
}

export function usesCatalog(source) {
  return [...source.matchAll(/\bfrom "(?:\.{1,2}\/)+text\/([^"]+)"/g)].some(([, file]) => !NOT_CATALOGS.has(file));
}

const undecorated = (shape) => shape.replace(/^[\s#*_>-]+|[\s#*_:]+$/g, "");

function sourcesAt(root) {
  return readdirSync(join(root, "src"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => join(entry.parentPath, entry.name).slice(resolve(root).length + 1).replaceAll("\\", "/"))
    .sort();
}

function listedAsGone(root) {
  const folder = join(root, "tests");
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((name) => /^text-[a-z-]+\.test\.ts$/.test(name)).flatMap((name) => {
    const file = ts.createSourceFile(name, readFileSync(join(folder, name), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const lists = file.statements.filter(ts.isVariableStatement).flatMap((statement) => [...statement.declarationList.declarations]).filter((each) => each.name.getText() === "ENGLISH_GONE");
    return lists.flatMap(({ initializer }) => (initializer !== undefined && ts.isArrayLiteralExpression(initializer) ? initializer.elements.filter(ts.isStringLiteralLike).map(({ text }) => text) : []));
  });
}

async function contextOf(root) {
  const words = await import(pathToFileURL(join(root, CATALOGS, "words.ts")).href);
  const rules = {
    codes: personCodes(readFileSync(join(root, CONTRACT), "utf8")),
    names: new Set([
      ...manifestNames(JSON.parse(readFileSync(join(root, "notion/manifest.json"), "utf8"))),
      ...commandNames(sourcesAt(root).map((path) => readFileSync(join(root, path), "utf8"))),
    ]),
  };
  return { words, rules, wordAt: englishWordAt(words) };
}

export function leftInEnglish(root = ROOT) {
  const path = join(root, LEFT_IN_ENGLISH);
  if (!existsSync(path)) return { files: new Set(), problems: [] };
  const problems = [];
  const files = new Set();
  const says = (value) => typeof value === "string" && value.trim() !== "";
  for (const { file, why, waits_for: row } of JSON.parse(readFileSync(path, "utf8"))) {
    if (says(why) === says(row)) problems.push(`${file}: needs one of why (English for good) and waits_for (a row's id)`);
    else if (says(row) && !/^CC-\d+$/.test(row)) problems.push(`${file}: waits_for ${row} is no row's id`);
    else if (files.has(file)) problems.push(`${file}: is listed twice`);
    else if (!existsSync(join(root, file))) problems.push(`${file}: is no file`);
    else files.add(file);
  }
  return { files, problems };
}

export async function hardcoded(root = ROOT) {
  const { rules, wordAt } = await contextOf(root);
  const { files } = leftInEnglish(root);
  return sourcesAt(root).filter((path) => !path.startsWith(`${CATALOGS}/`)).flatMap((path) => {
    const source = readFileSync(join(root, path), "utf8");
    if (files.has(path) && !usesCatalog(source)) return [];
    return textsOf(path, source, rules, wordAt).filter(({ kept }) => !kept).map(({ shape, line }) => ({ path, line, shape }));
  });
}

export async function moved(base, root = ROOT) {
  const { words, rules, wordAt } = await contextOf(root);
  const git = (...args) => command("git", args, { cwd: root });
  const paths = sourcesAt(root);
  const now = new Map(paths.map((path) => [path, readFileSync(join(root, path), "utf8")]));
  const known = new Set(listedAsGone(root));
  for (const [path, source] of now) {
    if (path.startsWith(`${CATALOGS}/`)) englishSide(path, source, rules, wordAt).forEach((shape) => known.add(shape));
    else textsOf(path, source, rules, wordAt).forEach(({ shape }) => known.add(shape));
  }
  const readBack = new Set(Object.values(words).filter((group) => typeof group === "object").flatMap((group) => wordsIn(group)).map(undecorated));
  const changed = git("diff", "--name-only", "--no-renames", "--diff-filter=MD", base, "--", "src").split("\n").filter((path) => path.endsWith(".ts") && !path.startsWith(`${CATALOGS}/`));
  return changed.filter((path) => !now.has(path) || usesCatalog(now.get(path))).flatMap((path) => textsOf(path, git("show", `${base}:${path}`), rules, wordAt)
    .filter(({ shape, kept }) => !kept && !known.has(shape) && !readBack.has(undecorated(shape)))
    .map(({ shape, line }) => ({ path, line, shape })));
}

const listed = (found) => found.map(({ path, line, shape }) => `  ${path}:${line}  ${JSON.stringify(shape)}`).join("\n");

async function main([mode, base, ...rest]) {
  if (rest.length > 0 || !["moved", "hardcoded"].includes(mode) || (mode === "hardcoded" && base !== undefined)) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
    return;
  }
  if (mode === "hardcoded") {
    const { files, problems } = leftInEnglish();
    const found = await hardcoded();
    if (problems.length > 0) fail(`${LEFT_IN_ENGLISH} (${CONTRACT} §8):\n${problems.map((problem) => `  ${problem}`).join("\n")}`);
    if (found.length > 0) fail(`Texts outside a catalog (${CONTRACT} §8):\n${listed(found)}\nMove each to its catalog, or mark it with staysEnglish() when ${CONTRACT} §7 keeps it in English.`);
    if (problems.length === 0 && found.length === 0) process.stdout.write(`language OK: no text outside a catalog, ${files.size} files left in English by name\n`);
    return;
  }
  if (base === "") {
    process.stdout.write("language OK: no commit to compare with, as on a push to main\n");
    return;
  }
  const from = base === undefined ? tryCommand("git", ["merge-base", "HEAD", "origin/main"]) : { ok: true, stdout: base };
  if (!from.ok) { fail(`Cannot find where this branch left origin/main: ${from.message}`); return; }
  if (!tryCommand("git", ["cat-file", "-e", `${from.stdout}^{commit}`]).ok) command("git", ["fetch", "--quiet", "--depth=1", "origin", from.stdout]);
  const found = await moved(from.stdout);
  if (found.length > 0) fail(`English texts that left a converted file and are in no catalog as they were (${CONTRACT} §8; line numbers are of ${from.stdout.slice(0, 9)}):\n${listed(found)}\nPut each back byte for byte, or list it in ENGLISH_GONE of the area's test.`);
  else process.stdout.write(`language OK: every English text that left a converted file since ${from.stdout.slice(0, 9)} is kept\n`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main(process.argv.slice(2));
