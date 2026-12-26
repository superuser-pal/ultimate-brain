import { readFileSync } from "node:fs";
import { posix, resolve } from "node:path";

import ts from "typescript";

const CODE = /\.[mc]?[jt]s$/;
const SHELL = /\.sh$|^\.githooks\//;
const TEST = /^tests\/[^/]+\.test\.(?:ts|mjs)$/;
const CHANGES_EVERY_TEST = /^(?:package(?:-lock)?\.json|tsconfig[^/]*\.json|\.npmrc|\.nvmrc|\.node-version|\.gitattributes)$/;
const ROOT = "\uE000";
const SCRATCH = "\uE001";
const UNKNOWN = "\uE002";
const MARKS = /[\uE000-\uE002]/;
const MOST_VALUES = 400;
const DEEPEST = 24;

const PATH_JOINS = new Set(["join", "resolve"]);
const SAME_PATH = new Set(["fileURLToPath", "pathToFileURL", "realpathSync", "realpath", "normalize", "native", "String", "toString", "replaceAll", "replace", "trim"]);
const SCRATCH_CALLS = new Set(["tmpdir", "mkdtempSync", "mkdtemp", "homedir"]);
const ELEMENTS_OF_FIRST = new Set(["sort", "toSorted", "filter", "slice", "values", "reverse", "toReversed"]);
const CALLS_BACK_WITH_ELEMENTS = new Set(["map", "flatMap", "forEach", "filter", "some", "every", "find"]);
const TAKES_WHOLE_FOLDER = new Set(["readdirSync", "readdir", "opendir", "opendirSync", "globSync", "glob", "cpSync", "cp", "symlink", "symlinkSync"]);
const GIT_READS_CONTENT = new Set(["ls-files", "ls-tree", "show", "archive", "grep", "diff", "clone", "checkout"]);
const BRAIN_FOLDER_NAMES = new Set(["brain", ".claude", ".agents"]);

const unwrap = (node) => {
  let inner = node;
  while (inner && (ts.isParenthesizedExpression(inner) || ts.isAsExpression(inner) || ts.isSatisfiesExpression(inner) || ts.isNonNullExpression(inner) || ts.isAwaitExpression(inner) || ts.isTypeAssertionExpression(inner))) inner = inner.expression;
  return inner;
};
const calledName = (node) => (ts.isIdentifier(node) ? node.text : ts.isPropertyAccessExpression(node) ? node.name.text : undefined);
const isFunction = (node) => ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node);
const RELEASED_VERSION = /^["'`]v[\d$]/;
const isGitVerb = (node) => ts.isArrayLiteralExpression(node.parent) && (node.parent.elements[0] === node || (node.parent.elements[0].text === "-C" && node.parent.elements[2] === node));
const unique = (values) => (values.length > MOST_VALUES ? [UNKNOWN] : [...new Set(values)]);

function joined(parts, absolute) {
  let from = 0;
  parts.forEach((part, index) => { if (index > 0 && absolute && (part.startsWith(ROOT) || part.startsWith("/") || part.startsWith(SCRATCH))) from = index; });
  const [first = "", ...rest] = parts.slice(from);
  const path = posix.normalize([first, ...rest].join("/").replaceAll("\\", "/"));
  if (path === "." && first === ROOT) return ROOT;
  return path.replace(/(.)\/$/, "$1");
}

function urlFrom(path, base) {
  if (/^[a-z]+:/i.test(path)) return path;
  const folder = base.endsWith("/") ? base : base.slice(0, base.lastIndexOf("/") + 1) || UNKNOWN;
  const url = joined([folder, path], true);
  return /(?:^|\/)\.{0,2}$/.test(path) ? `${url}/` : url;
}

export function repositoryGraph(files, read) {
  const known = new Set(files);
  const folders = new Set();
  for (const file of files) for (let at = file.indexOf("/"); at !== -1; at = file.indexOf("/", at + 1)) folders.add(file.slice(0, at));
  const modules = new Map();
  const npmScripts = known.has("package.json") ? JSON.parse(read("package.json")).scripts ?? {} : {};

  function moduleOf(file) {
    if (!modules.has(file)) modules.set(file, parse(file));
    return modules.get(file);
  }

  function parse(file) {
    const kind = /\.[mc]?ts$/.test(file) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, kind);
    const module = { file, source, imported: new Map(), calls: new Map() };
    const visit = (node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const target = imported(file, node.moduleSpecifier.text);
        const bindings = node.importClause?.namedBindings;
        if (target !== undefined && bindings && ts.isNamedImports(bindings)) for (const one of bindings.elements) module.imported.set(one.name.text, { target, name: (one.propertyName ?? one.name).text });
      }
      if (ts.isCallExpression(node)) {
        const name = calledName(node.expression);
        if (name !== undefined) module.calls.set(name, [...(module.calls.get(name) ?? []), node]);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return module;
  }

  function imported(from, specifier) {
    if (!specifier.startsWith(".")) return undefined;
    return asCode(posix.join(posix.dirname(from), specifier));
  }

  function asCode(path) {
    if (known.has(path)) return path;
    const built = path.replace(/^dist\//, "src/").replace(/\.js$/, ".ts");
    if (known.has(built)) return built;
    return known.has(`${path}.ts`) ? `${path}.ts` : undefined;
  }

  function declarationOf(module, node) {
    for (let scope = node.parent; scope; scope = scope.parent) {
      if (scope.locals?.has(node.text)) return scope.locals.get(node.text);
      const found = declarationsIn(scope).get(node.text);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  const scopes = new Map();
  function declarationsIn(scope) {
    if (scopes.has(scope)) return scopes.get(scope);
    const names = new Map();
    const bind = (name, declaration) => {
      if (ts.isIdentifier(name)) names.set(name.text, declaration);
      else for (const element of name.elements) if (ts.isBindingElement(element)) bind(element.name, { destructured: true, from: declaration, element });
    };
    if (scope.parameters) scope.parameters.forEach((parameter, index) => bind(parameter.name, { parameter, index, owner: scope }));
    const statements = scope.statements ?? [];
    for (const statement of statements) {
      if (ts.isVariableStatement(statement)) for (const one of statement.declarationList.declarations) bind(one.name, { variable: one });
      if (ts.isFunctionDeclaration(statement) && statement.name) names.set(statement.name.text, { made: statement });
    }
    if ((ts.isForOfStatement(scope) || ts.isForStatement(scope)) && scope.initializer && ts.isVariableDeclarationList(scope.initializer)) {
      for (const one of scope.initializer.declarations) bind(one.name, ts.isForOfStatement(scope) ? { elementOf: scope.expression } : { variable: one });
    }
    scopes.set(scope, names);
    return names;
  }

  const inProgress = new Set();
  function valuesOf(module, raw, depth = 0) {
    const node = unwrap(raw);
    if (node === undefined || depth > DEEPEST || inProgress.has(node)) return [UNKNOWN];
    inProgress.add(node);
    try { return unique(evaluate(module, node, depth + 1)); }
    finally { inProgress.delete(node); }
  }

  function combine(module, nodes, depth, make) {
    let rows = [[]];
    for (const node of nodes) {
      const values = ts.isSpreadElement(node) ? [UNKNOWN] : valuesOf(module, node, depth);
      rows = rows.flatMap((row) => values.map((value) => [...row, value]));
      if (rows.length > MOST_VALUES) return [UNKNOWN];
    }
    return rows.map(make);
  }

  function evaluate(module, node, depth) {
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isTemplateExpression(node)) {
      const heads = [node.head.text, ...node.templateSpans.map(({ literal }) => literal.text)];
      return combine(module, node.templateSpans.map(({ expression }) => expression), depth, (row) => heads.map((text, index) => text + (row[index] ?? "")).join(""));
    }
    if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;
      if (operator === ts.SyntaxKind.PlusToken) return combine(module, [node.left, node.right], depth, (row) => row.join(""));
      if ([ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(operator)) return [...valuesOf(module, node.left, depth), ...valuesOf(module, node.right, depth)];
      return [UNKNOWN];
    }
    if (ts.isConditionalExpression(node)) return [...valuesOf(module, node.whenTrue, depth), ...valuesOf(module, node.whenFalse, depth)];
    if (ts.isIdentifier(node)) return namedValues(module, node, depth);
    if (ts.isPropertyAccessExpression(node)) return propertyValues(module, node, depth);
    if (ts.isElementAccessExpression(node)) return elementsOf(module, node.expression, depth);
    if (ts.isNewExpression(node) && calledName(node.expression) === "URL") return combine(module, node.arguments ?? [], depth, ([path, base]) => (base === undefined ? path : urlFrom(path, base)));
    if (ts.isCallExpression(node)) return callValues(module, node, depth);
    return [UNKNOWN];
  }

  function propertyValues(module, node, depth) {
    const name = node.name.text;
    if (ts.isMetaProperty(node.expression)) {
      const file = `${ROOT}/${module.file}`;
      return [name === "dirname" ? posix.dirname(file) : file];
    }
    if (["href", "pathname"].includes(name)) return valuesOf(module, node.expression, depth);
    const object = objectOf(module, node.expression, depth);
    const property = object?.node.properties.find((one) => one.name && (ts.isIdentifier(one.name) || ts.isStringLiteral(one.name)) && one.name.text === name);
    return property && ts.isPropertyAssignment(property) ? valuesOf(object.module, property.initializer, depth) : [UNKNOWN];
  }

  function objectOf(module, raw, depth) {
    const node = unwrap(raw);
    if (node === undefined || depth > DEEPEST) return undefined;
    if (ts.isObjectLiteralExpression(node)) return { module, node };
    const found = ts.isIdentifier(node) ? initializerOf(module, node) : undefined;
    return found && objectOf(found.module, found.node, depth + 1);
  }

  function initializerOf(module, node) {
    const declaration = declarationOf(module, node);
    if (declaration?.variable?.initializer) return { module, node: declaration.variable.initializer };
    const from = declaration === undefined ? module.imported.get(node.text) : undefined;
    if (from === undefined || !CODE.test(from.target)) return undefined;
    const target = moduleOf(from.target);
    const exported = declarationsIn(target.source).get(from.name);
    return exported?.variable?.initializer ? { module: target, node: exported.variable.initializer } : undefined;
  }

  function namedValues(module, node, depth) {
    const declaration = declarationOf(module, node);
    if (declaration?.elementOf) return elementsOf(module, declaration.elementOf, depth);
    if (declaration?.parameter) return argumentsGiven(module, declaration, depth);
    if (declaration?.destructured) return [UNKNOWN];
    const found = initializerOf(module, node);
    return found === undefined ? [UNKNOWN] : valuesOf(found.module, found.node, depth);
  }

  function argumentsGiven(module, { parameter, index, owner }, depth) {
    const fallback = parameter.initializer ? valuesOf(module, parameter.initializer, depth) : [];
    const outer = owner.parent;
    if (ts.isCallExpression(outer) && index === 0 && CALLS_BACK_WITH_ELEMENTS.has(calledName(outer.expression)) && ts.isPropertyAccessExpression(outer.expression)) return elementsOf(module, outer.expression.expression, depth);
    const name = owner.name?.text ?? (ts.isVariableDeclaration(outer) && ts.isIdentifier(outer.name) ? outer.name.text : undefined);
    const calls = name === undefined ? [] : module.calls.get(name) ?? [];
    const given = calls.flatMap((call) => {
      if (call.arguments.slice(0, index + 1).some(ts.isSpreadElement)) return [UNKNOWN];
      return call.arguments[index] === undefined ? [] : valuesOf(module, call.arguments[index], depth);
    });
    const isExported = ts.getCombinedModifierFlags(owner) & ts.ModifierFlags.Export || (ts.isVariableDeclaration(outer) && ts.getCombinedModifierFlags(outer) & ts.ModifierFlags.Export);
    return given.length === 0 && (calls.length === 0 || isExported) ? [...fallback, UNKNOWN] : [...given, ...fallback];
  }

  function elementsOf(module, raw, depth) {
    const node = unwrap(raw);
    if (node === undefined || depth > DEEPEST) return [UNKNOWN];
    if (ts.isArrayLiteralExpression(node)) return unique(node.elements.flatMap((one) => (ts.isSpreadElement(one) ? elementsOf(module, one.expression, depth + 1) : valuesOf(module, one, depth))));
    if (ts.isIdentifier(node)) {
      const found = initializerOf(module, node);
      return found === undefined ? [UNKNOWN] : elementsOf(found.module, found.node, depth + 1);
    }
    if (ts.isNewExpression(node) && calledName(node.expression) === "Set") return elementsOf(module, node.arguments?.[0], depth + 1);
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      if (node.expression.name.text === "split") return [UNKNOWN];
      if (ELEMENTS_OF_FIRST.has(node.expression.name.text)) return elementsOf(module, node.expression.expression, depth + 1);
      const mapper = node.arguments[0] && unwrap(node.arguments[0]);
      if (node.expression.name.text === "map" && mapper && ts.isArrowFunction(mapper) && !ts.isBlock(mapper.body)) return valuesOf(module, mapper.body, depth);
    }
    return [UNKNOWN];
  }

  function callValues(module, node, depth) {
    const name = calledName(node.expression);
    const base = ts.isPropertyAccessExpression(node.expression) ? node.expression.expression : undefined;
    if (name === "cwd" && base && ts.isIdentifier(base) && base.text === "process") return [module.file.startsWith("src/") ? UNKNOWN : ROOT];
    if (SCRATCH_CALLS.has(name)) return [SCRATCH];
    if (name === "join" && base && !(ts.isIdentifier(base) && ["path", "posix"].includes(base.text)) && !(ts.isPropertyAccessExpression(base))) return [UNKNOWN];
    if (PATH_JOINS.has(name)) return combine(module, node.arguments, depth, (row) => joined(row, name === "resolve"));
    if (name === "dirname") return valuesOf(module, node.arguments[0], depth).map((path) => (path.includes("/") ? posix.dirname(path) : path === SCRATCH ? path : UNKNOWN));
    if (SAME_PATH.has(name)) return valuesOf(module, node.arguments[0] !== undefined && !["toString", "replaceAll", "replace", "trim"].includes(name) ? node.arguments[0] : base, depth);
    return returned(module, node, depth);
  }

  function returned(module, node, depth) {
    if (!ts.isIdentifier(node.expression)) return [UNKNOWN];
    const declaration = declarationOf(module, node.expression);
    const made = declaration?.made ?? unwrap(declaration?.variable?.initializer);
    if (!made || !isFunction(made) || !made.body) return [UNKNOWN];
    if (!ts.isBlock(made.body)) return valuesOf(module, made.body, depth);
    const results = [];
    const visit = (one) => {
      if (isFunction(one)) return;
      if (ts.isReturnStatement(one) && one.expression) results.push(...valuesOf(module, one.expression, depth));
      ts.forEachChild(one, visit);
    };
    visit(made.body);
    return results.length === 0 ? [UNKNOWN] : results;
  }

  const inRepository = (path) => known.has(path) || folders.has(path);

  function named(value, { isPath, rooted }) {
    if (value.startsWith(SCRATCH) || value.includes("\n") || value === "") return undefined;
    const anchored = value === ROOT || value.startsWith(`${ROOT}/`);
    let path = anchored ? value.slice(2) : value;
    const startsUnknown = !anchored && path.startsWith(UNKNOWN);
    if (startsUnknown) {
      if (!/^\uE002\//.test(path)) return undefined;
      path = path.slice(2);
    }
    path = posix.normalize(path.replace(/^(?:\.{1,2}\/)+/, "")).replace(/\/$/, "");
    if (path === "" || path === "." || path.startsWith("..") || path.startsWith("/")) return anchored && path === "." ? { whole: true } : undefined;
    const open = path.search(/[\uE002*?{]/);
    if (open !== -1) {
      const prefix = path.slice(0, open);
      const folder = prefix.includes("/") ? prefix.slice(0, prefix.lastIndexOf("/")) : "";
      if (folder === "") {
        if (anchored || (rooted && startsUnknown)) return prefix === "" ? { whole: true } : { path: prefix, isPrefix: true };
        return undefined;
      }
      if (!anchored && !rooted && BRAIN_FOLDER_NAMES.has(folder)) return undefined;
      return inRepository(folder) ? { path: folder } : undefined;
    }
    if (anchored || rooted) {
      if (inRepository(path)) return { path };
      const code = asCode(path);
      return code === undefined ? undefined : { path: code };
    }
    if (!inRepository(path)) return undefined;
    if (path.includes("/") || known.has(path)) return { path };
    return isPath && !BRAIN_FOLDER_NAMES.has(path) ? { path } : undefined;
  }

  const analysed = new Map();
  function reachOf(id) {
    if (!analysed.has(id)) analysed.set(id, analyse(id));
    return analysed.get(id);
  }

  function analyse(id) {
    const rooted = id.endsWith("#root");
    const file = rooted ? id.slice(0, -5) : id;
    const result = { next: new Set(), paths: new Map(), whole: undefined };
    if (SHELL.test(file)) { words(read(file), result); return result; }
    if (!CODE.test(file)) return result;
    const module = moduleOf(file);
    const lineOf = (node) => module.source.getLineAndCharacterOfPosition(node.getStart(module.source)).line + 1;
    const add = (found, node) => {
      if (found === undefined) return;
      if (found.whole) result.whole ??= `${file}:${lineOf(node)} reads paths under the repository that can't be told from the code`;
      else {
        result.paths.set(`${found.path}${found.isPrefix ? "*" : ""}`, lineOf(node));
        runs(found.path, result);
      }
    };
    const follow = (specifier, node) => {
      const target = imported(file, specifier);
      if (target !== undefined) { result.next.add(rooted ? `${target}#root` : target); result.paths.set(target, lineOf(node)); }
    };
    let handsOver = false;
    const gitReads = [];
    const isRoot = (node) => valuesOf(module, node).some((value) => value === ROOT || value === `${ROOT}/`);
    const cwdOf = (node) => (ts.isObjectLiteralExpression(node) ? node.properties.find((one) => ts.isPropertyAssignment(one) && one.name.getText(module.source) === "cwd")?.initializer : undefined);
    const readsRepository = (verb) => {
      const revision = verb.parent.elements[verb.parent.elements.indexOf(verb) + 1];
      if (revision && RELEASED_VERSION.test(revision.getText(module.source))) return false;
      const call = verb.parent.parent;
      if (!ts.isCallExpression(call)) return handsOver || rooted;
      const others = call.arguments.filter((one) => one !== verb.parent && !ts.isStringLiteral(one));
      const folders = others.map((one) => cwdOf(one) ?? one).filter((one) => !ts.isObjectLiteralExpression(one));
      if (folders.length > 0) return folders.some((one) => isRoot(one) || (rooted && valuesOf(module, one).some((value) => value.startsWith(UNKNOWN))));
      const from = ts.isIdentifier(call.expression) ? module.imported.get(call.expression.text) : undefined;
      return handsOver || rooted || from?.target === "scripts/common.mjs";
    };
    const visit = (node) => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) return follow(node.moduleSpecifier.text, node);
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) follow(node.argument.literal.text, node);
      if (ts.isStringLiteralLike(node)) {
        if (!MARKS.test(node.text)) add(named(node.text, { isPath: false, rooted: false }), node);
        if (GIT_READS_CONTENT.has(node.text) && isGitVerb(node)) gitReads.push(node);
        if (!file.startsWith("src/") && node.text.length < 400) words(node.text, result, lineOf(node));
      } else if (ts.isTemplateExpression(node)) valuesOf(module, node).filter((value) => value !== `${ROOT}/`).forEach((value) => add(named(value, { isPath: false, rooted: false }), node));
      if (ts.isArrayLiteralExpression(node) && node.elements.some((one) => ts.isStringLiteral(one) && one.text === "run")) words(`npm ${node.elements.map((one) => (ts.isStringLiteral(one) ? one.text : "")).join(" ")}`, result, lineOf(node));
      if (ts.isNewExpression(node) && calledName(node.expression) === "URL") valuesOf(module, node).filter((value) => value !== `${ROOT}/`).forEach((value) => add(named(value, { isPath: true, rooted }), node));
      if (ts.isCallExpression(node)) visitCall(node);
      if (ts.isPropertyAssignment(node) && node.name.getText(module.source) === "cwd" && isRoot(node.initializer)) handsOver = true;
      ts.forEachChild(node, visit);
      return undefined;
    };
    const visitCall = (node) => {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        for (const value of valuesOf(module, node.arguments[0])) {
          if (value.startsWith(".")) { follow(value, node); continue; }
          const found = named(value, { isPath: true, rooted });
          if (found !== undefined) add(found, node);
          else if (value.startsWith(UNKNOWN) && !/^\uE002\/[^\uE002]/.test(value)) result.whole ??= `${file}:${lineOf(node)} imports a module whose path can't be told from the code`;
        }
        return;
      }
      const name = calledName(node.expression);
      if (PATH_JOINS.has(name) || SAME_PATH.has(name)) {
        for (const value of valuesOf(module, node)) if (value !== ROOT && value !== `${ROOT}/`) add(named(value, { isPath: true, rooted }), node);
        return;
      }
      if (!node.arguments.some(isRoot)) return;
      const target = ts.isIdentifier(node.expression) ? module.imported.get(name)?.target : undefined;
      if (target !== undefined) result.next.add(`${target}#root`);
      else if (TAKES_WHOLE_FOLDER.has(name)) result.whole ??= `${file}:${lineOf(node)} reads the whole repository`;
      else handsOver = true;
    };
    visit(module.source);
    const gitRead = gitReads.find(readsRepository);
    if (gitRead !== undefined) result.whole ??= `${file}:${lineOf(gitRead)} reads the repository through Git`;
    return result;
  }

  function words(text, result, line = 1) {
    for (const [, script] of text.matchAll(/\bnpm run (?:--?\S+ )*([\w:-]+)/g)) if (typeof npmScripts[script] === "string") for (const word of npmScripts[script].split(/\s+/)) addWord(word, result, line);
    if (!text.includes("/")) return;
    for (const word of text.split(/[\s"'`()=,;:]+/)) if (word.includes("/")) addWord(word, result, line);
  }

  function addWord(word, result, line) {
    const found = named(word.replace(/^\$\(?\w*\)?\//, ""), { isPath: false, rooted: false });
    if (found?.path === undefined) return;
    result.paths.set(found.path, line);
    runs(found.path, result);
  }

  function runs(path, result) {
    if (CODE.test(path) || SHELL.test(path)) result.next.add(path);
    else if (folders.has(path)) for (const file of files) if (file.startsWith(`${path}/`) && CODE.test(file)) result.next.add(file);
  }

  return {
    tests: files.filter((file) => TEST.test(file)).sort(),
    closureOf(test) {
      const from = new Map([[test, undefined]]);
      const queue = [test];
      const paths = new Map([[test, { by: undefined, line: 0 }]]);
      let whole;
      for (const id of queue) {
        const reach = reachOf(id);
        whole ??= reach.whole;
        for (const [path, line] of reach.paths) if (!paths.has(path)) paths.set(path, { by: id, line });
        for (const next of reach.next) if (!from.has(next)) { from.set(next, id); queue.push(next); }
      }
      return { from, paths, whole };
    },
  };
}

export function touchedTests({ files, changed, read }) {
  const all = [...new Set([...files, ...changed])];
  const present = new Set(files);
  const graph = repositoryGraph(all, (file) => (present.has(file) ? read(file) : ""));
  const tests = graph.tests.filter((test) => present.has(test));
  const every = changed.filter((file) => CHANGES_EVERY_TEST.test(file));
  const built = changed.flatMap((file) => (file.startsWith("brain/") ? [file.replace(/^brain\//, ".agents/skills/")] : []));
  const looked = [...new Set([...changed, ...built])];
  const reached = new Set();
  const picked = new Map();
  for (const test of tests) {
    if (changed.length === 0) break;
    const { from, paths, whole } = graph.closureOf(test);
    const chain = (id) => {
      const steps = [];
      for (let at = id; at !== undefined; at = from.get(at)) steps.unshift(at.replace("#root", ""));
      return steps;
    };
    const reasons = [];
    for (const file of looked) {
      const covering = coveringPath(paths, file);
      if (covering === undefined) continue;
      reached.add(file);
      const { by, line } = paths.get(covering);
      const steps = by === undefined ? [] : chain(by);
      reasons.push({ file, text: by === undefined ? "the test itself changed" : `${steps.join(" > ")}:${line} ${covering === file ? "uses it" : `uses ${covering}`}` });
    }
    if (every.length > 0) reasons.push({ file: every[0], text: "a change to it can affect every test" });
    if (whole !== undefined) reasons.push({ file: undefined, text: whole });
    if (reasons.length > 0) picked.set(test, reasons);
  }
  const unread = every.length > 0 ? [] : changed.filter((file) => !reached.has(file) && !reached.has(file.replace(/^brain\//, ".agents/skills/")));
  return { tests, picked, every, unread };
}

function coveringPath(paths, file) {
  if (paths.has(file)) return file;
  for (let at = file.lastIndexOf("/"); at !== -1; at = file.lastIndexOf("/", at - 1)) {
    if (paths.has(file.slice(0, at))) return file.slice(0, at);
    if (at === 0) break;
  }
  for (const path of paths.keys()) if (path.endsWith("*") && file.startsWith(path.slice(0, -1))) return path;
  return undefined;
}

export const readerOf = (root) => (file) => readFileSync(resolve(root, file), "utf8");
