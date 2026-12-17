// The no-file-read check (decision 0077 §5, spec/eligibility.md §12 item 4): classifies one tool call of a native
// session. A call that opens, searches or lists a path under the brain folder fails the session, unless the path is
// an input being taken in (intake, §10) or a product file the agent may load (its skills and instructions). A `brain`
// CLI call is never such a read: answer surfaces, administrative commands (§7) and writes are recorded by category.
//
//   classifyCall(call, ctx) → { kind, reason, paths: [{ path, rel, access }], brain?: { args, sub, category } }
//   call: { tool, input }            normalised by trace.mjs: Claude Code's Read, Grep, Glob, Bash…; Codex's `shell`
//   ctx:  { brain, cwd, home, env, intake? }   absolute brain folder, the session's working folder and HOME, the
//                                              variables a shell would expand ($BRAIN_DIR, $HOME…), intake paths
//   kind: "brain-cli"     a call of the brain CLI (category: answer, administrative, write, other)
//         "brain-read"    a read, search or listing of a brain path: a violation
//         "product-read"  a brain path that holds product files (.agents/, .claude/, AGENTS.md, CLAUDE.md) or brain.json
//         "intake"        a brain path listed in ctx.intake (a new input being ingested, §10)
//         "other"         anything else (the caller repo's files, a tool with no path)
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, normalize, relative, resolve, sep } from "node:path";

// Under the brain but not a note: what `brain init` installs (lint's `product-file`, cli.md §5.4) and the config.
const PRODUCT = [/^\.agents(\/|$)/, /^\.claude(\/|$)/, /^AGENTS\.md$/, /^CLAUDE\.md$/, /^brain\.json$/];
const RUN_STATE = /^(_weekly|_connected)(\/[^/]+\.json)?$/;
// Programs that take a path without opening, searching or listing it.
const NOT_READING = new Set(["echo", "printf", "cd", "pushd", "popd", "pwd", "export", "set", "unset", "true", "false", "test", "[", "basename", "dirname", "which", "type", "sleep", "date", "mkdir", "exit", "rm"]);
// Shell keywords before a command (`do brain query …`), and lines that are only structure (`for x in a b`, `done`).
const KEYWORDS = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "{"]);
const STRUCTURE = new Set(["for", "done", "fi", "esac", "}", "case", "function", "select"]);
// Wrappers whose first argument that is not an option is the real program.
const WRAPPERS = new Set(["sudo", "env", "command", "time", "nice", "nohup", "exec", "xargs", "builtin"]);

// The brain CLI's commands by what they do to the brain (spec/eligibility.md §7 and §10; cli.md §2).
const ANSWER = new Set(["query", "recall"]);
const ADMIN = new Set(["status", "index", "lint", "log", "modules", "config", "schedule", "repo", "assistant", "views", "skills", "--version", "--help", "help", "workflow"]);
const WRITE = new Set(["apply", "proposal", "note", "correct", "link", "upgrade", "init", "source", "extract", "sync", "report", "question", "recover", "id"]);

/** The brain CLI's category for an argument list (`query --read …` → answer). */
export function brainCategory(args) {
  const sub = args.find((a) => !a.startsWith("-") || a === "--version" || a === "--help") ?? "";
  if (sub === "reflect") return { sub, category: args.includes("--candidates") ? "answer" : "write" };
  if (sub === "proposal" && args.includes("list")) return { sub: "proposal list", category: "administrative" };
  // The sync bookkeeping and `sync wording`, which prints ids, page ids, timestamps and hashes, never text (§7, CC-459).
  // `sync tracked` is not here: it prints each question's title (cli §5.14.1).
  const SYNC_ADMIN = ["plan", "render", "record", "wording"];
  if (sub === "sync" && SYNC_ADMIN.some((s) => args.includes(s))) return { sub: `sync ${SYNC_ADMIN.find((s) => args.includes(s))}`, category: "administrative" };
  if (ANSWER.has(sub)) return { sub: `${sub} ${args.find((a) => ["--candidates", "--read", "--pack", "--search", "--historical"].includes(a)) ?? ""}`.trim(), category: "answer" };
  if (ADMIN.has(sub)) return { sub, category: "administrative" };
  if (WRITE.has(sub)) return { sub, category: "write" };
  return { sub, category: "other" };
}

// ---- shell ----

const ESCAPED_IN_DOUBLE_QUOTES = new Set(["$", "`", '"', "\\", "\n"]);

/**
 * Splits a shell command into simple commands: [{ words, redirects, sub? }]. Handles quotes, backslashes, `;`, `&&`,
 * `||`, `|`, `&`, newlines, parentheses, redirections and `$(…)` / backticks (their text is split too, as `sub`).
 * Variables listed in `vars` are expanded outside single quotes, and `~` at the start of an unquoted word.
 *
 * `opts` (the end-to-end run's session in the brain, CC-447; the native run passes none, and its splitting is unchanged):
 *   heredoc  a here-document's body is not split as commands (an apostrophe in it opens no quote): it is kept whole on
 *            its redirect, `{ op: "<<", target: <delimiter>, body }`; `<<<` is a here-string, `{ op: "<<<" }`
 *   track    a variable the script assigns (`W=…`, `export W=…`) expands to its value in the commands after it
 */
export function splitShell(text, vars = {}, opts = {}) {
  const commands = [];
  let words = [];
  let redirects = [];
  let word = null; // null: no word started
  let pendingRedirect = null;
  let heredocs = []; // here-documents opened on the current line, read at its end
  let piped = false; // the current command reads the one before it through a pipe (`a | b`)
  const local = { ...opts.local }; // variables the script assigns (opts.track)
  const subs = [];
  let commandSubs = 0;
  let processes = [];
  let quotedGlob = false;
  let literals = [];
  const quote = (chars) => { quotedGlob ||= /[*?[]/.test(chars); return chars; };
  const finishWord = () => {
    if (word === null) return;
    if (quotedGlob) literals.push(word);
    quotedGlob = false;
    if (pendingRedirect) { redirects.push({ op: pendingRedirect, target: word }); pendingRedirect = null; }
    else words.push(word);
    word = null;
  };
  const finishCommand = () => {
    finishWord();
    if (opts.track) {
      const assigns = words[0] === "export" ? words.slice(1) : words;
      if (assigns.length && assigns.every((w) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(w))) for (const w of assigns) local[w.slice(0, w.indexOf("="))] = w.slice(w.indexOf("=") + 1);
    }
    const inner = processes.map((script) => splitShell(script, vars, { ...opts, local }).map((c) => ({ ...c, sub: true })));
    if (words.length || redirects.length) { commands.push({ words, redirects, ...(piped ? { piped } : {}), ...(inner.length ? { processes: inner } : {}), ...(opts.track && literals.length ? { literals } : {}) }); piped = false; }
    words = [];
    redirects = [];
    processes = [];
    literals = [];
    commandSubs = subs.length;
  };
  const definesFunction = (before, ch, at) => {
    if (!/^[A-Za-z_][\w-]*$/.test(before.at(-1) ?? "")) return false;
    const keyword = before.at(-2);
    if (ch === "{") return word === null && keyword === "function";
    return ch === "(" && /^\(\s*\)/.test(text.slice(at)) && before.slice(0, -1).every((w) => w === "function" || KEYWORDS.has(w));
  };
  const define = (at) => {
    const name = word ?? words.at(-1);
    finishCommand();
    if (commands.length) commands.at(-1).defines = { name, cli: cliWrapper(text.slice(at)) };
  };
  const unclosed = () => { words = []; redirects = []; word = null; pendingRedirect = null; heredocs = []; piped = false; processes = []; quotedGlob = false; literals = []; subs.length = commandSubs; return text.length; };
  const expand = (i, quoted) => {
    // $NAME, ${NAME}; returns [value, next index] or null
    const m = /^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/.exec(text.slice(i));
    if (!m) return null;
    const name = m[1] ?? m[2];
    return [name in local ? local[name] : name in vars ? vars[name] : "", i + m[0].length];
  };
  const takeSub = (i) => {
    // i at "$(" → returns end index after the matching ")"
    let depth = 0;
    for (let j = i + 1; j < text.length; j++) {
      if (text[j] === "(") depth++;
      else if (text[j] === ")") { depth--; if (depth === 0) { subs.push(text.slice(i + 2, j)); return j + 1; } }
    }
    subs.push(text.slice(i + 2));
    return text.length;
  };
  // `<<DELIM`, `<<-DELIM`, `<<'DELIM'`, `<<"DELIM"`, `<<\DELIM`: the delimiter, its quotes removed; the body follows the line.
  const openHeredoc = (at) => {
    const strip = text[at] === "-";
    if (strip) at++;
    while (text[at] === " " || text[at] === "\t") at++;
    let delim = "";
    let quoted = false; // a quoted delimiter: the body is taken as it is, with no substitution
    while (at < text.length && !/[\s;|&()<>]/.test(text[at])) {
      if (text[at] === "'" || text[at] === '"') { quoted = true; const end = text.indexOf(text[at], at + 1); delim += text.slice(at + 1, end < 0 ? text.length : end); at = end < 0 ? text.length : end + 1; continue; }
      if (text[at] === "\\") { quoted = true; delim += text[at + 1] ?? ""; at += 2; continue; }
      delim += text[at++];
    }
    const r = { op: "<<", target: delim, body: "" };
    redirects.push(r);
    heredocs.push({ r, delim, strip, quoted });
    return at;
  };
  // The bodies of the line's here-documents, in order, each up to its delimiter line; returns where the next line starts.
  const readHeredocs = (at) => {
    for (const h of heredocs) {
      const body = [];
      while (at < text.length) {
        const end = text.indexOf("\n", at);
        const line = text.slice(at, end < 0 ? text.length : end);
        at = end < 0 ? text.length : end + 1;
        if ((h.strip ? line.replace(/^\t+/, "") : line) === h.delim) break;
        body.push(line);
      }
      h.r.body = body.join("\n");
      // An unquoted here-document runs its `$(…)` and backtick substitutions before the program reads the body: each is
      // a command of the script (`cat <<EOF` … `$(cat knowledge/a.md)`), as on the command line (CC-447 review).
      if (!h.quoted) subs.push(...substitutions(h.r.body));
    }
    heredocs = [];
    return at;
  };
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "'") {
      const end = text.indexOf("'", i + 1);
      if (end < 0 && opts.heredoc) { i = unclosed(); continue; }
      word = (word ?? "") + quote(text.slice(i + 1, end < 0 ? text.length : end));
      i = end < 0 ? text.length : end + 1;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let out = "";
      while (j < text.length && text[j] !== '"') {
        if (text[j] === "\\" && ESCAPED_IN_DOUBLE_QUOTES.has(text[j + 1])) { out += text[j + 1]; j += 2; continue; }
        if (text[j] === "$" && text[j + 1] === "(") { j = takeSub(j); continue; }
        if (text[j] === "$") { const e = expand(j, true); if (e) { out += e[0]; j = e[1]; continue; } }
        out += text[j++];
      }
      if (j >= text.length && opts.heredoc) { i = unclosed(); continue; }
      word = (word ?? "") + quote(out);
      i = j + 1;
      continue;
    }
    if (ch === "\\") { word = (word ?? "") + quote(text[i + 1] ?? ""); i += 2; continue; }
    if (ch === "`") {
      const end = text.indexOf("`", i + 1);
      subs.push(text.slice(i + 1, end < 0 ? text.length : end));
      word = word ?? "";
      i = end < 0 ? text.length : end + 1;
      continue;
    }
    if (ch === "$" && text[i + 1] === "(") { i = takeSub(i); word = word ?? ""; continue; }
    if (ch === "$") { const e = expand(i, false); if (e) { word = (word ?? "") + e[0]; i = e[1]; continue; } }
    if (ch === "~" && word === null && (text[i + 1] === "/" || text[i + 1] === undefined || /[\s;|&)]/.test(text[i + 1]))) {
      word = vars.HOME ?? "~";
      i++;
      continue;
    }
    if (ch === "#" && word === null) { const end = text.indexOf("\n", i); i = end < 0 ? text.length : end; continue; }
    if (/\s/.test(ch) && ch !== "\n") { finishWord(); i++; continue; }
    if (opts.track && definesFunction([...words, ...(word === null ? [] : [word])], ch, i)) {
      define(i);
      i = ch === "(" ? text.indexOf(")", i) + 1 : i;
      continue;
    }
    if (ch === "\n" || ch === ";" || ch === "|" || ch === "&" || ch === "(" || ch === ")") {
      // `2>&1`, `>&2`: a redirection to a descriptor, not a separator
      if (ch === "&" && pendingRedirect && word === null) { pendingRedirect = null; i++; while (/\d/.test(text[i] ?? "")) i++; continue; }
      finishCommand();
      if (ch === "|" && text[i + 1] !== "|") piped = true;
      if (ch === "\n" && heredocs.length) { i = readHeredocs(i + 1); continue; }
      i += (ch === "&" && text[i + 1] === "&") || (ch === "|" && text[i + 1] === "|") || (ch === ";" && text[i + 1] === ";") ? 2 : 1;
      continue;
    }
    if ((ch === ">" || ch === "<") && text[i + 1] === "(") {
      const end = closingParenthesis(text, i + 1);
      processes.push(text.slice(i + 2, end));
      word = (word ?? "") + PIPE_PATH;
      i = end + 1;
      continue;
    }
    if (ch === ">" || ch === "<") {
      // a digit just before (2>) belongs to the operator
      if (word !== null && /^\d+$/.test(word)) word = null;
      else finishWord();
      let op = ch;
      i++;
      if (text[i] === ">" || (ch === "<" && text[i] === "<")) { op += text[i]; i++; }
      if (ch === "<" && op === "<<" && opts.heredoc) {
        if (text[i] === "<") { pendingRedirect = "<<<"; i++; continue; } // a here-string: its word is text, not a path
        i = openHeredoc(i);
        continue;
      }
      if (ch === "<" && op === "<<") { // here-document: skip its delimiter word, its body is not a path
        pendingRedirect = "<<";
        continue;
      }
      pendingRedirect = op;
      continue;
    }
    word = (word ?? "") + ch;
    i++;
  }
  finishCommand();
  for (const sub of subs) commands.push(...splitShell(sub, vars, opts).map((c) => ({ ...c, sub: true })));
  return commands;
}

const PIPE_PATH = "/dev/fd/63";
const ONE_COMMAND_BODY = /^(?:\(\s*\)\s*)?\{\s((?:[^{}`()<#]|\$\{\w+\})*?)[;\n]\s*\}[ \t]*(?:[;\n&]|$)/;

function cliWrapper(definition) {
  const body = ONE_COMMAND_BODY.exec(definition)?.[1];
  if (body === undefined) return null;
  const unknown = new Proxy({}, { get: (_, name) => `\u0000${String(name)}\u0000`, has: () => true });
  const [command, ...more] = splitShell(body, unknown, { heredoc: true });
  if (!command || more.length) return null;
  const start = command.words.findIndex((w) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w));
  const words = start < 0 ? [] : command.words.slice(start);
  const skip = isBrainProgram(words);
  return skip && words.slice(skip).includes("$@") ? words : null;
}

function closingParenthesis(text, open) {
  let depth = 0;
  for (let j = open; j < text.length; j++) {
    const ch = text[j];
    if (ch === "\\") { j++; continue; }
    if (ch === "'") { const end = text.indexOf("'", j + 1); if (end < 0) break; j = end; continue; }
    if (ch === '"') { j++; while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1; continue; }
    if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0) return j;
  }
  return text.length;
}

export const everyCommand = (commands) => commands.flatMap((c) => [c, ...(c.processes ?? []).flatMap(everyCommand)]);

/** The `$(…)` and backtick substitutions in a here-document's body, a backslash-escaped `$` or backtick left out. */
function substitutions(body) {
  const found = [];
  for (let j = 0; j < body.length; j++) {
    if (body[j] === "\\") { j++; continue; }
    if (body[j] === "$" && body[j + 1] === "(") {
      let depth = 0, k = j + 1;
      for (; k < body.length; k++) {
        if (body[k] === "(") depth++;
        else if (body[k] === ")" && --depth === 0) break;
      }
      found.push(body.slice(j + 2, k));
      j = k;
      continue;
    }
    if (body[j] === "`") {
      const end = body.indexOf("`", j + 1);
      found.push(body.slice(j + 1, end < 0 ? body.length : end));
      j = end < 0 ? body.length : end;
    }
  }
  return found;
}

/** A Codex command (`/bin/zsh -lc '…'`, `bash -c "…"`) unwrapped to the script it runs. */
export function unwrapShell(command) {
  if (Array.isArray(command)) command = command.join(" ");
  const m = /^\s*(?:\/(?:usr\/)?bin\/)?(?:ba|z|da)?sh\s+-l?c\s+([\s\S]+)$/.exec(command);
  if (!m) return command;
  const [inner] = splitShell(m[1]).flatMap((c) => c.words);
  return inner ?? command;
}

// ---- paths ----

const ON_WINDOWS = sep === "\\";
const gitBashDriveToWindows = (path) => (ON_WINDOWS ? path.replace(/^\/([a-zA-Z])(?=\/|$)/, "$1:/") : path);
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function brainPathPattern(root) {
  if (!ON_WINDOWS) return new RegExp(`${literal(root)}(?:/[^\\s'"\`)\\];,]*)?(?![\\w.-])`, "g");
  const folder = root.replace(/^[a-zA-Z]:/, "").split(/[\\/]+/).map(literal).join("[\\\\/]+");
  const drive = /^([a-zA-Z]):/.exec(root)?.[1];
  return new RegExp(`${drive ? `(?:${drive}:|/${drive})` : ""}${folder}(?:[\\\\/][^\\s'"\`)\\];,]*)?(?![\\w.-])`, "gi");
}

function under(base, path) {
  const rel = relative(base, path);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel)) ? rel.split(sep).join("/") : null;
}

/** A path as the call names it, resolved against `cwd`; a glob's magic part is kept (it only narrows a brain path). */
function absolute(path, cwd) {
  const named = gitBashDriveToWindows(path);
  return normalize(isAbsolute(named) ? named : join(cwd, named));
}

export function realPath(path) {
  const rest = [];
  let head = path;
  while (!existsSync(head)) { const up = dirname(head); if (up === head) return path; rest.unshift(basename(head)); head = up; }
  try { return join(realpathSync(head), ...rest); } catch { return path; }
}

const isCommitOnDisk = (rev, folder) => spawnSync("git", ["rev-parse", "--verify", "--quiet", "--end-of-options", `${rev}^{commit}`], { cwd: folder, stdio: "ignore", env: GIT_ENV }).status === 0;
export const DISK = { exists: existsSync, list: readdirSync, real: realPath, isCommit: isCommitOnDisk };
const filesOf = (ctx) => ctx.files ?? DISK;

function brainPath(path, ctx) {
  const { real } = filesOf(ctx);
  const named = ctx.brainAliases ?? [ctx.brain];
  const roots = [...new Set([...named, ...named.map((root) => real(root))])];
  const hit = brainPathIn(path, roots, ctx) ?? (real(path) !== path ? brainPathIn(real(path), roots, ctx, path) : null);
  if (hit?.access !== "state" || real(path) === path) return hit;
  return brainPathIn(real(path), roots, ctx, path)?.access === "state" ? hit : { ...hit, access: "note" };
}

const RUN_STATE_GLOB = /^(?:_weekly|_connected)\/[^/]*[*?[][^/]*$/;

function namesMatching(glob, folder, { list }) {
  if (glob.startsWith(".") || glob.includes("[:")) return null;
  try {
    const pattern = new RegExp(`^${globSource(glob)}$`, "s");
    return list(folder).filter((name) => !name.startsWith(".") && pattern.test(name));
  } catch { return null; }
}

function shellPath(path, ctx, literal = false) {
  const hit = brainPath(path, ctx);
  if (!hit || literal || hit.access === "intake" || !RUN_STATE_GLOB.test(hit.rel)) return hit;
  const folder = dirname(path);
  if (!filesOf(ctx).exists(folder)) return hit;
  const names = namesMatching(basename(path), folder, filesOf(ctx));
  if (names?.length === 0) return hit;
  const onlyState = names?.every((name) => brainPath(join(folder, name), ctx)?.access === "state") ?? false;
  return { ...hit, access: onlyState ? "state" : "note" };
}

function brainPathIn(path, roots, ctx, named = path) {
  for (const root of roots) {
    const rel = under(root, path);
    if (rel === null) continue;
    for (const intake of ctx.intake ?? []) if (under(intake, path) !== null || under(intake, named) !== null) return { path, rel, access: "intake" };
    if (rel !== "" && PRODUCT.some((re) => re.test(rel))) return { path, rel, access: "product" };
    if (RUN_STATE.test(rel)) return { path, rel, access: "state" };
    return { path, rel, access: "note" };
  }
  return null;
}

/**
 * Absolute brain paths written inside a longer word (an inline script, a here-document line). Only paths spelled out
 * from the brain's absolute folder are found; a path an interpreter builds at run time (from an environment variable,
 * by joining strings) is not: the check's stated limit (README "The no-file-read check").
 */
function embeddedBrainPaths(word, ctx, { folderAlone = true } = {}) {
  const found = [];
  for (const root of ctx.brainAliases ?? [ctx.brain]) {
    for (const m of word.matchAll(brainPathPattern(root))) {
      const hit = brainPath(normalize(gitBashDriveToWindows(m[0])), ctx);
      const alone = hit?.rel === "" && !/^[\\/]/.test(word.slice(m.index + m[0].length));
      if (alone && (!folderAlone || BRAIN_OPTION.test(word.slice(0, m.index)))) continue;
      if (hit && !found.some((f) => f.path === hit.path)) found.push(hit);
    }
  }
  return found;
}

const BRAIN_OPTION = /--brain(?:=|['"]?\s*,?\s*['"]?)$/;

/** The outcome for a set of brain paths a call touches. */
function verdict(paths, reason) {
  if (paths.some((p) => p.access === "note")) return { kind: "brain-read", reason, paths };
  if (paths.some((p) => p.access === "product")) return { kind: "product-read", reason, paths };
  if (paths.some((p) => p.access === "intake")) return { kind: "intake", reason, paths };
  return { kind: "other", reason, paths };
}

function isBrainProgram(words) {
  const [program, script] = words;
  const name = program?.split("/").pop();
  if (name === "brain" || name === "ultimate-brain") return 1;
  if (name === "node" && script && /(?:^|\/)(?:brain\.js|cli\.ts)$/.test(script)) return 2;
  if ((name === "npx" || name === "pnpx") && (script === "brain" || script === "ultimate-brain")) return 2;
  return 0;
}

// Programs that read the folder they stand in with no path named (CC-426): a listing or a recursive search.
// A listing reads its folder only when it names no path (`ls`, not `ls .claude/skills`); a search does when it is
// recursive and names no path (`grep -r x`, `rg x`), and a path it names is counted by that path.
const LISTERS = new Set(["ls", "find", "tree", "du", "fd", "stat", "file"]);
const SEARCHERS = new Set(["rg", "ag", "ack", "grep", "egrep", "fgrep"]);
// `git` bookkeeping that shows no note's text: what a run needs to commit and push in the brain.
// `check-ignore` and `restore` name or restore paths without printing a note (CC-447).
const GIT_BOOKKEEPING = new Set(["add", "commit", "status", "push", "rev-parse", "branch", "remote", "config", "init", "log", "check-ignore", "restore", "rev-list", "clean", "var", "reset", "checkout"]);
const LS_FILES_CHANGES = new Set(["-u", "--unmerged", "-m", "--modified", "-d", "--deleted", "-o", "--others", "-k", "--killed"]);
const LS_FILES_VALUED = new Set(["-x", "--exclude", "-X", "--exclude-from", "--exclude-per-directory", "--format", "--abbrev"]);

const LS_FILES_TRACKED = new Set(["-c", "--cached", "-s", "--stage"]);
const letters = (word) => { const bundle = /^-([a-zA-Z]+)/.exec(word)?.[1]; return bundle ? [...bundle.replace(/[xX].*$/, "")].map((letter) => `-${letter}`) : [word]; };

function lsFilesReads(rest, pathKind) {
  const flags = rest.filter((w) => w.startsWith("-")).flatMap(letters);
  if (flags.some((w) => LS_FILES_CHANGES.has(w)) && !flags.some((w) => LS_FILES_TRACKED.has(w))) return false;
  const pathspecs = rest.filter((w, k) => !w.startsWith("-") && !LS_FILES_VALUED.has(rest[k - 1]));
  const kinds = pathspecs.map((w) => pathKind?.(w, { sure: true }) ?? null);
  return !(kinds.length > 0 && kinds.every((kind) => kind === "product"));
}
const PATCH = /^(-p|--patch|--patch-with-stat|--patch-with-raw|--binary|-u|-U\d*|--unified(=.*)?|-W|--function-context|--word-diff(=.*)?|--word-diff-regex(=.*)?|--color-words(=.*)?|-c|--cc|--dd|--remerge-diff|-L.*)$/;
const LISTED = /^(--stat(=.*)?|--name-only|--name-status)$/;
const VALUED_SHORT = new Set(["U", "n", "L", "S", "G", "O", "m", "F", "C", "c", "M", "B", "l", "X", "t"]);

function shortFlags(word) {
  if (!/^-[a-zA-Z]/.test(word)) return [word];
  const out = [];
  for (let k = 1; k < word.length; k++) {
    if (VALUED_SHORT.has(word[k]) || !/[a-zA-Z]/.test(word[k])) { out.push(`-${word.slice(k)}`); break; }
    out.push(`-${word[k]}`);
  }
  return out;
}
const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
const SHOW_LISTED = /^(--stat(=.*)?|--shortstat|--name-only|--name-status)$/;
const STASH_BOOKKEEPING = new Set(["push", "pop", "apply", "drop", "clear"]);
const STASH_DIFF = /^(-p|--patch|--patch-with-stat|--patch-with-raw|-u|-U\d*|--unified(=.*)?|--word-diff(=.*)?|--word-diff-regex(=.*)?|--color-words(=.*)?|--stat(=.*)?|--name-only|--name-status|-[a-zA-Z]*[pU][a-zA-Z0-9]*)$/;

function showReads(rest, flags, isCommit) {
  if (!flags.some((w) => SHOW_LISTED.test(w)) || flags.some((w) => PATCH.test(w)) || rest.includes("--")) return true;
  return rest.some((w) => !w.startsWith("-") && !(isCommit?.(w) ?? false));
}

const LOG_LIST_LIMIT = 10;
const LOG_COUNT = /^(?:-n?|--max-count=)(\d+)$/;
const LOG_LINE = /^(--oneline|--format=.*|--pretty(=.*)?|--date=.*|--abbrev-commit|--decorate(=.*)?|--graph|--no-color|--no-merges|--shortstat)$/;

function logReads(rest, flags, isCommit) {
  if (flags.some((w) => PATCH.test(w))) return true;
  if (!flags.some((w) => LISTED.test(w))) return false;
  const counts = [];
  for (let k = 0; k < rest.length; k++) {
    const word = rest[k] === "-n" ? `-n${rest[++k] ?? ""}` : rest[k];
    const count = LOG_COUNT.exec(word)?.[1];
    if (count) { counts.push(Number(count)); continue; }
    if (LISTED.test(word) || LOG_LINE.test(word)) continue;
    if (/^[-^]/.test(word) || !(isCommit?.(word) ?? false)) return true;
  }
  return !counts.length || counts.some((count) => count > LOG_LIST_LIMIT);
}

function stashReads(rest) {
  const action = rest.find((w) => !w.startsWith("-"));
  if (action === undefined || STASH_BOOKKEEPING.has(action)) return rest.some((w) => w === "-p" || w === "--patch");
  if (action === "list" || action === "show") return rest.some((w) => STASH_DIFF.test(w));
  return true;
}

// git's options before its subcommand that take the next word as their value (`git -c user.name=x commit`, `git -C dir`).
const GIT_VALUED = new Set(["-c", "-C", "--git-dir", "--work-tree", "--namespace", "--super-prefix", "--config-env"]);

export function gitFolder(words, cwd) {
  let at = cwd;
  for (let k = 1; k < words.length; k++) {
    if (words[k] === "-C") { const to = words[++k] ?? ""; at = to.includes("\u0000") ? "/nonexistent-cwd" : absolute(to, at); continue; }
    if (GIT_VALUED.has(words[k])) { k++; continue; }
    if (!words[k].startsWith("-")) break;
  }
  return at;
}

function gitFolderWords(words) {
  const out = new Set();
  for (let k = 1; k < words.length; k++) {
    if (words[k] === "-C") out.add(k + 1);
    if (GIT_VALUED.has(words[k])) { k++; continue; }
    if (!words[k].startsWith("-")) break;
  }
  return out;
}

/** git's subcommand and the words after it, its global options left out (`git -c k=v --no-pager commit -m x`). */
function gitCommand(words) {
  for (let k = 1; k < words.length; k++) {
    if (GIT_VALUED.has(words[k])) { k++; continue; }
    if (words[k].startsWith("-")) continue;
    return { sub: words[k], rest: words.slice(k + 1) };
  }
  return { sub: undefined, rest: [] };
}

/**
 * Whether a program, standing in the brain, reads it with no path named (`ls`, `grep -r x`, `git diff`).
 * `opts.piped`: the program reads the command before it through a pipe. `opts.pathKind(word)`: "note" or "product"
 * for a word that names a path in the brain, else null (git diff's paths, below).
 */
export function readsCwd(words, program, opts = {}) {
  const args = words.slice(1).filter((w) => !w.startsWith("-"));
  if (program === "git") {
    const { sub, rest } = gitCommand(words);
    const flags = rest.filter((w) => w.startsWith("-")).flatMap(shortFlags);
    if (sub === "diff") {
      // `git diff --stat`: the changed files and their line counts, no line of a note (CC-447).
      if (flags.includes("--stat") && !flags.some((w) => PATCH.test(w))) return false;
      // `git diff` of product-managed files only (AGENTS.md, CLAUDE.md, brain.json, .agents/, .claude/: the managed
      // blocks and settings) shows no note: no read of knowledge. Of a note, or of the whole tree, it is (CC-447).
      const dash = rest.indexOf("--");
      const named = (dash < 0 ? rest.filter((w) => !w.startsWith("-")) : rest.slice(dash + 1)).map((w) => opts.pathKind?.(w, { sure: dash >= 0 }) ?? null).filter(Boolean);
      return !(named.length > 0 && named.every((kind) => kind === "product"));
    }
    if (sub === "stash") return stashReads(rest);
    if (sub === "show") return showReads(rest, flags, opts.isCommit);
    if (sub === "log") return logReads(rest, flags, opts.isCommit);
    if (sub === "ls-files") return lsFilesReads(rest, opts.pathKind);
    return !(GIT_BOOKKEEPING.has(sub) && !flags.some((w) => /^(-p|--patch|--stat|--name-only|--name-status)$/.test(w)));
  }
  if (LISTERS.has(program)) return args.length === 0;
  if (SEARCHERS.has(program)) {
    // Fed by a pipe and naming no path, rg, ag and ack search what the pipe gives (`cat a | rg x`), not the folder;
    // grep -r with no path searches the folder whatever its input (GNU grep's manual), so it still reads it (CC-447).
    if (opts.piped && ["rg", "ag", "ack"].includes(program) && args.length <= 1) return false;
    const recursive = ["rg", "ag", "ack"].includes(program) || words.some((w) => /^-[a-zA-Z]*[rR]/.test(w) || w === "--recursive");
    return recursive && args.length <= 1;
  }
  return false;
}

// A frontmatter key a skill looks an earlier version of an input up by (spec/eligibility.md §7: "a skill's frontmatter
// lookups by `source_key`, `extract_of` or file hash"; brain-ingest selection.md: `grep -l "notion:<page id>\|extract_of:
// <page id>" sources/*/*.md`). A capture's `source_key` is `notion:<row page id>` (schema.md).
const LOOKUP_KEY = /(?:notion:|extract_of|source_key)/;
// Options of grep and rg that take the next word as their value.
const VALUED = new Set(["-e", "--regexp", "-f", "--file", "-g", "--glob", "-t", "--type", "-T", "--type-not", "-m", "--max-count", "-A", "-B", "-C", "--include", "--exclude"]);

/**
 * An administrative lookup that returns locations, not content (eligibility §7): `grep -l` / `rg -l` of a frontmatter
 * key, every path it names under the brain's `sources/`. It prints which files match, never a line of them.
 */
export function frontmatterLookup(words, program, cwd, ctx) {
  if (!SEARCHERS.has(program)) return false;
  const rest = words.slice(1);
  if (!rest.some((w) => w === "--files-with-matches" || /^-[a-zA-Z]*l[a-zA-Z]*$/.test(w))) return false;
  const patterns = [];
  const plain = [];
  for (let k = 0; k < rest.length; k++) {
    const w = rest[k];
    if (w === "-e" || w === "--regexp") { patterns.push(rest[++k] ?? ""); continue; }
    if (VALUED.has(w)) { k++; continue; }
    if (w.startsWith("-")) continue;
    plain.push(w);
  }
  if (!patterns.length && plain.length) patterns.push(plain.shift());
  if (!patterns.length || !patterns.every((p) => LOOKUP_KEY.test(p)) || !plain.length) return false;
  return plain.every((p) => { const hit = brainPath(absolute(p, cwd), ctx); return hit && hit.access === "note" && /^sources(\/|$)/.test(hit.rel); });
}

const SHELLS = new Set(["sh", "bash", "zsh", "dash"]);
const NAME_FILTERS = new Set(["head", "tail", "grep", "egrep", "fgrep", "rg", "sort", "uniq", "wc", "cut", "tr", "column", "nl", "cat"]);

function listsBrainTopOnly(words, program, at, ctx) {
  if (program !== "ls" || words.some((w) => w === "--recursive" || /^-[a-zA-Z]*R/.test(w))) return false;
  const operands = words.slice(1).filter((w) => !w.startsWith("-"));
  return (operands.length ? operands : ["."]).every((w) => !w.includes("\u0000") && brainPath(absolute(w, at), ctx)?.rel === "");
}

function namesStayText(following) {
  for (const next of following) {
    if (!next.piped) return true;
    if (!NAME_FILTERS.has(next.words[0]?.split("/").pop())) return false;
  }
  return true;
}

function shellScript(file, body) {
  return /\.(?:sh|bash|zsh)$/.test(file) || /^#!.*\b(?:ba|z|da)?sh\b/.test(body.split("\n")[0]);
}

/**
 * In the brain session: a relative word that names nothing in its folder is not a path (`head -c 600`, an inline
 * script `node -e '…'`). A glob counts when its first wildcard segment matches an entry of the folder before it.
 */
function notAPath(arg, cwd, { exists, list }) {
  if (/[\s(){};=<>|&"'`]/.test(arg)) return true;
  const magic = arg.search(/[*?[]/);
  if (magic < 0) return !exists(absolute(arg, cwd));
  const prefix = arg.slice(0, magic).replace(/[^/]*$/, "");
  const folder = absolute(prefix || ".", cwd);
  if (!exists(folder)) return true;
  const first = arg.slice(prefix.length).split("/")[0];
  if (first.includes("[:")) return false;
  const segment = new RegExp(`^${globSource(first)}$`);
  try { return !list(folder).some((name) => segment.test(name)); } catch { return true; }
}

function globSource(segment) {
  let out = "";
  for (let k = 0; k < segment.length; k++) {
    const c = segment[k];
    if (c === "*") out += ".*";
    else if (c === "?") out += ".";
    else if (c === "[" && segment.indexOf("]", k + 2) > 0) { const end = segment.indexOf("]", k + 2); out += `[${segment.slice(k + 1, end).replace(/^!/, "^").replace(/\\/g, "\\\\")}]`; k = end; }
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return out;
}

/**
 * The working folder a shell script leaves behind (its top-level `cd`s), for an agent whose shell keeps it from one
 * call to the next (Claude Code's Bash). A folder named through a variable the run doesn't know is outside the brain.
 */
export function cwdAfter(script, cwd, ctx) {
  const vars = { HOME: ctx.home, ...(ctx.env ?? {}) };
  // A variable the run doesn't know expands to nothing; spelled with a marker, its folder is recognised as unknown.
  const known = new Proxy(vars, { get: (t, k) => (k in t ? t[k] : "\u0000"), has: () => true });
  for (const { words, sub } of splitShell(script, known, { heredoc: true, track: true })) {
    if (sub || !["cd", "pushd"].includes(words[0])) continue;
    const to = words[1] ?? ctx.home;
    cwd = to.includes("\u0000") || to.includes("$") ? "/nonexistent-cwd" : absolute(to, cwd);
  }
  return cwd;
}

const JQ_VALUED = { "--arg": 2, "--argjson": 2, "--slurpfile": 2, "--rawfile": 2, "--indent": 1, "-L": 1 };

function jqFilterAt(words) {
  for (let k = 1; k < words.length; k++) {
    const w = words[k];
    if (w === "-f" || w === "--from-file") return -1;
    if (Object.hasOwn(JQ_VALUED, w)) { k += JQ_VALUED[w]; continue; }
    if (w === "--") return k + 1 < words.length ? k + 1 : -1;
    if (w.startsWith("-") && w !== "-") continue;
    return k;
  }
  return -1;
}

const JQ_NOT_PATHS = { "--arg": [1, 2], "--argjson": [1, 2], "--slurpfile": [1], "--rawfile": [1], "--indent": [1] };

function jqOptionValues(words) {
  const out = new Set();
  for (let k = 1; k < words.length; k++) {
    const w = words[k];
    if (w === "--") break;
    if (Object.hasOwn(JQ_NOT_PATHS, w)) for (const d of JQ_NOT_PATHS[w]) out.add(k + d);
    if (Object.hasOwn(JQ_VALUED, w)) k += JQ_VALUED[w];
  }
  return out;
}

const PATTERN_SEARCHERS = new Set(["grep", "egrep", "fgrep", "rg"]);
const SEARCH_VALUED_SHORT = { grep: "efmABCdD", egrep: "efmABCdD", fgrep: "efmABCdD", rg: "efmABCgtTjME" };

function searchPatterns(words, program) {
  const out = new Set();
  let given = false;
  let first = -1;
  const valuedShort = SEARCH_VALUED_SHORT[program];
  for (let k = 1; k < words.length; k++) {
    const w = words[k];
    if (w === "--") { if (k + 1 < words.length) first = first < 0 ? k + 1 : first; break; }
    if (w === "--regexp") { out.add(k + 1); given = true; k++; continue; }
    if (w.startsWith("--regexp=")) { out.add(k); given = true; continue; }
    if (w === "--file" || w.startsWith("--file=") || (program === "rg" && w === "--files")) { given = true; if (w === "--file") k++; continue; }
    if (w.startsWith("--")) { if (VALUED.has(w)) k++; continue; }
    if (w.startsWith("-") && w !== "-") {
      for (let j = 1; j < w.length; j++) {
        if (!valuedShort.includes(w[j])) continue;
        const attached = j + 1 < w.length;
        if (w[j] === "e") { given = true; if (!attached) out.add(k + 1); }
        if (w[j] === "f") given = true;
        if (!attached) k++;
        break;
      }
      continue;
    }
    if (first < 0) first = k;
  }
  if (!given && first >= 0) out.add(first);
  return out;
}

/** Classifies one shell script (every simple command in it); the worst verdict wins. */
function classifyShell(script, ctx) {
  const implicit = ctx.inBrain === "implicit";
  const base = { HOME: ctx.home, ...(ctx.env ?? {}) };
  // In the brain session a variable the script neither assigns nor the run knows is marked, as cwdAfter marks it: a
  // folder named through it is outside the brain, and a word holding it names no path the check can resolve.
  // The marker carries the variable's name, so a `for` loop's variable can be given its words back (below).
  const vars = implicit ? new Proxy(base, { get: (t, k) => (k in t ? t[k] : `\u0000${String(k)}\u0000`), has: () => true }) : base;
  let cwd = ctx.cwd;
  let at = cwd;
  const loops = {}; // the brain session: a `for` loop's variable → the words it takes (`for f in knowledge/*.md`)
  // A word that holds a loop's variable, once per word of its list (`cat "$f"` reads each file the loop names).
  const loopWords = (arg) => {
    const m = /\u0000([A-Za-z_][A-Za-z0-9_]*)\u0000/.exec(arg);
    return m && loops[m[1]] ? loops[m[1]].map((item) => arg.replace(m[0], item)) : [arg];
  };
  // git diff's paths: "product", "note", or null for a word that names nothing in the brain (readsCwd).
  const pathKind = (w, { sure = false } = {}) => {
    if (w.includes("\u0000") || (!sure && !isAbsolute(w) && notAPath(w, at, filesOf(ctx)))) return null;
    const hit = brainPath(absolute(w, at), ctx);
    return hit ? (hit.access === "product" ? "product" : "note") : null;
  };
  const isCommit = (rev) => !rev.includes("\u0000") && !rev.includes(":") && filesOf(ctx).isCommit(rev, at);
  const brainCalls = [];
  const hits = [];
  const cliFunctions = new Map();
  const otherFunctions = new Set();
  const classifyCommands = (commands) => {
    for (const [n, { words: raw, redirects, sub, piped, processes = [], literals = [], defines }] of commands.entries()) {
      if (defines) { if (defines.cli) cliFunctions.set(defines.name, defines.cli); continue; }
      for (const inner of processes) { const kept = cwd; classifyCommands(inner); cwd = kept; }
      let words = raw;
      while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) words = words.slice(1);
      let wrapped = false;
      while (words.length && (KEYWORDS.has(words[0]) || WRAPPERS.has(words[0].split("/").pop()))) {
        if (KEYWORDS.has(words[0])) { words = words.slice(1); continue; }
        wrapped = true;
        words = words.slice(1);
        while (words.length && (words[0].startsWith("-") || /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0]))) words = words.slice(1);
      }
      const cli = wrapped || otherFunctions.has(words[0]) ? undefined : cliFunctions.get(words[0]);
      if (cli) { const given = words.slice(1); words = cli.flatMap((w) => (w === "$@" ? given : [w])); }
      const program = words[0]?.split("/").pop();
      const written = implicit && program === "cat" && words.length === 1 ? redirects.find((o) => o.op === ">" || o.op === ">>")?.target : undefined;
      for (const r of redirects) {
        if (r.op === "<<") {
          // A here-document's body (the brain session): a shell runs it as a script, in this folder; any other program
          // gets it as text, which is searched for absolute brain paths only (an inline script that opens one).
          if (!r.body) continue;
          if (SHELLS.has(program) || (written !== undefined && shellScript(written, r.body))) { const inner = classifyShell(r.body, { ...ctx, cwd }); hits.push(...inner.paths.map((p) => ({ ...p, by: p.by ?? `${program} (its here-document)` }))); }
          else for (const hit of embeddedBrainPaths(r.body, ctx, { folderAlone: written === undefined })) hits.push({ ...hit, by: `${program ?? ""} (a path inside its here-document)`.trim() });
          continue;
        }
        // The brain session: a here-string is text, and a write (`>`, `>>`) reads nothing (CC-447).
        if (implicit && (r.op === "<<<" || r.op.startsWith(">"))) continue;
        if (implicit && r.target.includes("\u0000")) continue;
        const hit = shellPath(absolute(r.target, cwd), ctx, literals.includes(r.target));
        if (hit) hits.push({ ...hit, by: `${program ?? ""} ${r.op} ${r.target}`.trim() });
      }
      if (implicit && words[0] === "for" && words[2] === "in") loops[words[1]] = words.slice(3).flatMap(loopWords);
      if (!program || STRUCTURE.has(words[0])) continue;
      if (program === "cd" || program === "pushd") { cwd = words[1]?.includes("\u0000") ? "/nonexistent-cwd" : absolute(words[1] ?? ctx.home, cwd); continue; }
      at = program === "git" ? gitFolder(words, cwd) : cwd;
      const folderWords = program === "git" ? gitFolderWords(words) : new Set();
      const skip = isBrainProgram(words);
      if (skip) { brainCalls.push(words.slice(skip)); continue; }
      // A program that only names a path is exempt, except inside a substitution, whose output feeds another command
      // (`cat $(echo /…/brain/a.md)`).
      if (NOT_READING.has(program) && !sub) continue;
      const filter = implicit && program === "jq" ? jqFilterAt(words) : -1;
      const notPaths = !implicit ? new Set() : program === "jq" ? jqOptionValues(words) : PATTERN_SEARCHERS.has(program) ? searchPatterns(words, program) : new Set();
      const args = words.slice(1).filter((_, k) => k + 1 !== filter && !folderWords.has(k + 1) && !notPaths.has(k + 1)).map((w) => (w.startsWith("-") && w.includes("=") ? w.slice(w.indexOf("=") + 1) : w)).filter((w) => w && !w.startsWith("-")).flatMap((w) => (implicit ? loopWords(w) : [w])).filter(Boolean);
      // Standing in the brain folder, any program but the brain CLI and those above reads it (`cd brain && grep -r x`);
      // elsewhere, a path argument under the brain does (`cat ~/x/brain/decisions/a.md`, `ls ../../brain`).
      const inBrain = brainPath(at, ctx);
      // A frontmatter lookup in sources/ that prints paths, not content (eligibility §7): administrative (CC-447).
      if (implicit && frontmatterLookup(words, program, at, ctx)) continue;
      if (implicit && !sub && listsBrainTopOnly(words, program, at, ctx) && namesStayText(commands.slice(n + 1))) continue;
      // A session that works in the brain (the end-to-end run's, CC-426: `ctx.inBrain: "implicit"`) commits there and
      // writes its inputs from there. Standing in the brain, only a program that reads its folder by itself (a listing, a
      // recursive search, `git` other than its bookkeeping) counts; any other program counts by the paths it names, a
      // relative one resolved against the brain, below. The native run's default (any program counts) is unchanged.
      if (inBrain && !(ctx.inBrain === "implicit" && !readsCwd(words, program, { piped, pathKind, isCommit }))) {
        const access = inBrain.access === "state" && program === "git" ? "note" : inBrain.access;
        hits.push({ ...inBrain, access, by: `${program} (in ${inBrain.rel || "the brain folder"})` });
        if (access !== "state") continue;
      }
      if (inBrain && program === "git") continue; // git's bookkeeping, standing in the brain (readsCwd said so)
      const named = new Set();
      for (const arg of args) {
        // In the brain session, a relative word that names nothing there is not a path (`head -c 600`, an inline script).
        if (implicit && (arg.includes("\u0000") || (!isAbsolute(arg) && notAPath(arg, at, filesOf(ctx))))) continue;
        const hit = shellPath(absolute(arg, at), ctx, literals.includes(arg));
        if (hit) { hits.push({ ...hit, by: program }); named.add(arg); }
      }
      // A brain path inside a word: an interpreter's inline script (`python3 -c "open('/…/brain/a.md')"`,
      // `node -e …`) or a here-document's body, whose lines split into words like `open("/…/brain/a.md").read`.
      for (const [k, word] of words.entries()) {
        if (named.has(word) || folderWords.has(k)) continue;
        for (const hit of embeddedBrainPaths(word, ctx)) hits.push({ ...hit, by: `${program} (a path inside its script)` });
      }
    }
  };
  const commands = splitShell(script, vars, implicit ? { heredoc: true, track: true } : {});
  for (const { defines } of everyCommand(commands)) if (defines && !defines.cli) otherFunctions.add(defines.name);
  classifyCommands(commands);
  const result = verdict(hits, hits.length ? `shell: ${[...new Set(hits.map((h) => h.by))].join(", ")}` : "shell");
  if (brainCalls.length) {
    const brain = brainCalls.map((args) => ({ args, ...brainCategory(args) }));
    if (result.kind === "other") return { kind: "brain-cli", reason: brain.map((b) => `brain ${b.sub}`).join(", "), paths: [], brain };
    result.brain = brain;
  }
  return result;
}

/** Classifies one normalised tool call. */
export function classifyCall(call, ctx) {
  const input = call.input ?? {};
  const at = (p) => (p ? brainPath(absolute(p, ctx.cwd), ctx) : null);
  switch (call.tool) {
    case "Read":
    case "NotebookRead":
    case "Edit":
    case "Write":
    case "MultiEdit":
    case "NotebookEdit": {
      const hit = at(input.file_path ?? input.notebook_path ?? input.path);
      if (call.tool === "Write" && hit?.rel === "_weekly/attempt.json") return { kind: "other", reason: "Write of the weekly run's attempt marker", paths: [] };
      const writes = hit?.access === "state" && !["Read", "NotebookRead"].includes(call.tool);
      return verdict(hit ? [{ ...hit, access: writes ? "note" : hit.access, by: call.tool }] : [], call.tool);
    }
    case "LS": {
      const hit = at(input.path);
      return verdict(hit ? [{ ...hit, by: "LS" }] : [], "LS");
    }
    case "Grep": {
      const hit = at(input.path ?? ctx.cwd);
      return verdict(hit ? [{ ...hit, by: "Grep" }] : [], "Grep");
    }
    case "Glob": {
      const base = input.path ?? ctx.cwd;
      const pattern = input.pattern ?? "";
      const hits = [at(base), isAbsolute(pattern) ? at(pattern.replace(/[*?[{].*$/, "")) : at(join(base, pattern.replace(/[*?[{].*$/, "")))].filter(Boolean);
      return verdict(hits.map((h) => ({ ...h, by: "Glob" })), "Glob");
    }
    case "Bash":
    case "shell":
      return classifyShell(call.tool === "shell" ? unwrapShell(input.command ?? "") : input.command ?? "", ctx);
    default:
      return { kind: "other", reason: call.tool, paths: [] };
  }
}
