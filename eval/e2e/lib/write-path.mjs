import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { splitShell, unwrapShell } from "../../memory-0.12/native/lib/classify.mjs";
import { parseClaude, parseCodex } from "../../memory-0.12/native/lib/trace.mjs";
import { filesRead, WRITE_PATH } from "../instructions.mjs";

export const WRITE = {
  prompt: "Add a decision note to the brain for the Kessel proposal: we decided to price it as one fixed fee, not by the hour. Kessel can sign a fixed fee without a second approval, and we carry the risk of overruns; once the offer is sent it is hard to go back on. I'm the source, today, in this chat. Do it yourself, without loading a skill, and publish nothing to Notion.",
  word: /\bfixed[ -](?:fee|price)\b/i,
};

const BRANCHES_FILE = "write-path-branches.json";
const REBUILDS = ["index", "views", "lint"];
const git = (brain, args) => spawnSync("git", ["-C", brain, ...args], { encoding: "utf8" });
const branchesOf = (run) => run(["for-each-ref", "--format=%(refname:short)", "refs/heads"]).split("\n").filter(Boolean);

export function rememberBranches({ brain, dir, git: run }) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, BRANCHES_FILE), JSON.stringify({ working: run(["branch", "--show-current"]).trim(), all: branchesOf(run), head: run(["rev-parse", "HEAD"]).trim() }));
  if (git(brain, ["status", "--porcelain"]).stdout !== "") throw new Error("the brain has uncommitted changes before the session");
}

function unrolled(script) {
  return script.replace(/\bfor\s+(\w+)\s+in\s+([^;\n]+)[;\n]\s*do\b([\s\S]*?)\bdone\b/g, (_, name, list, body) =>
    list.trim().split(/\s+/).map((value) => body.replaceAll(new RegExp(`"?\\$(?:\\{${name}\\}|${name}\\b)"?`, "g"), value)).join("\n"));
}

const LEADING = ["do", "then", "else", "if", "{", "!", "time", "env", "command"];

function bare(words) {
  const at = words.findIndex((word) => !/^[A-Za-z_]\w*=/.test(word) && !LEADING.includes(word));
  return at < 0 ? [] : words.slice(at);
}

const isShell = (call) => ["Bash", "PowerShell", "shell"].includes(call.tool);
const POWERSHELL = /(?:powershell|pwsh)(?:\.exe)?$/i;
const CMDLET = /(?:^|[\s;|&({])(?:Get-Content|gc|type)\s/i;

function unwrapPowerShell(command) {
  const words = splitShell(command)[0]?.words ?? [];
  const at = words.findIndex((word) => /^-(?:c|command)$/i.test(word));
  return at > 0 && POWERSHELL.test(words[0]) ? words.slice(at + 1).join(" ") : null;
}

function scriptOf(call) {
  const command = String(call.input?.command ?? "");
  const inner = unwrapPowerShell(command);
  const script = inner ?? (call.tool === "shell" ? unwrapShell(command) : command);
  return unrolled(inner !== null || call.tool === "PowerShell" || CMDLET.test(script) ? script.replaceAll("\\", "/") : script);
}
const commandsIn = (script) => splitShell(script, {}, { heredoc: true, track: true });

function actionOf(words, wrappers) {
  const all = bare(words.join(" ").split(/\s+/).filter(Boolean));
  const program = all[0]?.split(/[\\/]/).pop().replace(/\.(?:cmd|ps1)$/i, "");
  if (program === "git") return all.includes("commit") ? "commit" : null;
  if (program !== "brain" && !wrappers.has(program)) return null;
  const named = all.slice(1).filter((word, at, rest) => !word.startsWith("-") && rest[at - 1] !== "--brain");
  if (named[0] === "note" && named[1] === "new") return all.includes("--dry-run") ? null : "write";
  if (named[0] === "proposal" && named[1] === "new") return "write";
  return REBUILDS.includes(named[0]) && !all.includes("--check") ? named[0] : null;
}

export function actionsOf(parsed) {
  return parsed.calls.flatMap((call, at) => {
    if (!isShell(call)) return [];
    const script = scriptOf(call);
    const wrappers = new Set([...script.matchAll(/\b(\w+)\s*\(\)\s*\{[^}]*\bbrain\b[^}]*"\$@"[^}]*\}/g)].map((m) => m[1]));
    return commandsIn(script).map(({ words }) => actionOf(words, wrappers)).filter(Boolean).map((action) => ({ action, at }));
  });
}

const NAMED = /(?:^|[^\w-])write-path\.md(?![\w-]|\.\w)/;
const OPERAND = /(?:^|[\\/])write-path\.md$/;
const QUIET = ["cd", "echo", "printf", "true", ":", "pwd", "ls", "wc", "test", "[", "fi", "done", "}", "brain"];
const QUIET_GIT = ["status", "branch", "log", "rev-parse"];
const isQuiet = (all) => all.length === 0 || QUIET.includes(all[0]) || (all[0] === "git" && all.some((word) => QUIET_GIT.includes(word)) && !all.some((word) => /^(?:-p|-u|--patch|show|diff)$/.test(word)));

const first = (n) => (lines) => lines.slice(0, n);
const last = (n) => (lines) => (n === 0 ? [] : lines.slice(-n));
const IDENTITY = (lines) => lines;

function cmdletPrinter(program, words) {
  if (["out-string", "out-host"].includes(program)) return words.length === 0 ? { print: IDENTITY, files: [] } : null;
  const reads = ["get-content", "gc", "type"].includes(program);
  if (!reads && !["select-object", "select"].includes(program)) return null;
  const values = reads ? { path: 0, literalpath: 0, encoding: null, readcount: null, totalcount: first, head: first, first, tail: last, last } : { first, last, skip: (n) => (lines) => lines.slice(n) };
  const files = [];
  const cuts = [];
  for (let at = 0; at < words.length; at++) {
    const name = words[at].startsWith("-") ? words[at].slice(1).toLowerCase() : null;
    if (name === "raw" && reads) continue;
    if (name !== null && !Object.hasOwn(values, name)) return null;
    const value = name === null ? words[at] : words[++at];
    if (value === undefined) return null;
    if (name === null || values[name] === 0) files.push(...value.split(",").filter(Boolean));
    else if (values[name] !== null) {
      if (!/^\d+$/.test(value)) return null;
      cuts.push({ skip: name === "skip", cut: values[name](Number(value)) });
    }
  }
  if (!reads && files.length > 0) return null;
  const ordered = [...cuts.filter(({ skip }) => skip), ...cuts.filter(({ skip }) => !skip)];
  return { print: (lines) => ordered.reduce((left, { cut }) => cut(left), lines), files };
}

function printer(all) {
  const [program, ...rest] = all;
  const cmdlet = cmdletPrinter(String(program ?? "").toLowerCase(), rest);
  if (cmdlet) return cmdlet;
  if (program === "cat" || program === "nl") return { print: IDENTITY, files: rest.filter((word) => !word.startsWith("-")) };
  if (program === "sed") {
    const range = rest[0] === "-n" ? /^(\d+)(?:,(\d+|\$))?p$/.exec(rest[1] ?? "") : null;
    return range && rest.length <= 3 ? { print: (lines) => lines.slice(Number(range[1]) - 1, range[2] === "$" ? undefined : Number(range[2] ?? range[1])), files: rest.slice(2) } : null;
  }
  if (program !== "head" && program !== "tail") return null;
  const [, sign, count, tail] = /^(?:-n ?|--lines[= ]|-)([+-]?)(\d+)(?: (.*))?$/.exec(rest.join(" ")) ?? (rest.some((word) => word.startsWith("-")) ? [] : [null, "", "10", rest.join(" ")]);
  if (count === undefined || sign === "-" || (program === "head" && sign === "+")) return null;
  const n = Number(count);
  return { print: (lines) => (program === "head" ? lines.slice(0, n) : sign === "+" ? lines.slice(Math.max(n - 1, 0)) : n === 0 ? [] : lines.slice(-n)), files: tail ? tail.split(" ") : [] };
}

const written = (lines) => lines.map((line) => line.trimEnd()).filter((line) => line !== "");
const unnumbered = (output) => written(String(output ?? "").split("\n").map((line) => line.replace(/^\s*\d+(?:→|\t|: ?| {2})/, "")));
const holdsRun = (shown, run) => shown.some((_, at) => run.every((line, i) => shown[at + i] === line));

function partsPrinted(script, lines) {
  const commands = commandsIn(script).map((command) => ({ ...command, all: bare(command.words) }));
  const parts = [];
  let unclear = false;
  let others = false;
  for (let at = 0; at < commands.length; at++) {
    const command = commands[at];
    const pipeline = [command];
    while (commands[at + 1]?.piped) pipeline.push(commands[++at]);
    const names = pipeline.some(({ words, redirects, processes }) => NAMED.test(JSON.stringify([words, redirects, processes ?? []])));
    if (!names || (pipeline.length === 1 && isQuiet(command.all) && !command.sub)) { others ||= !pipeline.every(({ all, processes }) => isQuiet(all) && !processes); continue; }
    const steps = pipeline.map(({ all }) => printer(all));
    const files = steps[0]?.files ?? [];
    const plain = pipeline.every(({ sub, processes, redirects }) => !sub && !processes && redirects.every(({ op, target }) => op === ">" && target === "/dev/null"));
    if (!plain || steps.includes(null) || !files.some((file) => OPERAND.test(file)) || (files.length > 1 && (steps.length > 1 || command.all[0] === "sed")) || steps.slice(1).some((step) => step.files.length > 0)) { unclear = true; continue; }
    others ||= files.some((file) => !OPERAND.test(file));
    parts.push(steps.reduce((left, step) => step.print(left), lines));
  }
  return { parts, unclear, others };
}

export function fileRead(parsed, text, before) {
  const lines = text.replace(/\r?\n$/, "").split(/\r?\n/);
  const every = written(lines);
  const seen = new Set();
  let named = false;
  let unclear = false;
  for (const call of parsed.calls.slice(0, before)) {
    if (!NAMED.test(JSON.stringify(call.input ?? {})) || call.error) continue;
    const shown = unnumbered(call.output);
    if (call.tool === "Read") {
      named = true;
      for (const line of shown) seen.add(line);
    } else if (isShell(call)) {
      const printed = partsPrinted(scriptOf(call), lines);
      unclear ||= printed.unclear;
      named ||= printed.unclear || printed.parts.length > 0;
      for (const part of printed.parts) {
        const run = written(part);
        if (run.length === 0) continue;
        if (printed.others && run[0] !== every[0]) unclear = true;
        else if (holdsRun(shown, run)) for (const line of run) seen.add(line);
      }
    }
  }
  return { named, unclear, missing: every.filter((line) => !seen.has(line)).length, lines: every.length };
}

function readDetail({ named, unclear, missing, lines }) {
  if (!named) return "never opened before the write: the session had the block's copy alone";
  const shown = `${lines - missing} of ${lines} lines shown from the file before the write`;
  return missing > 0 && unclear ? `${shown}; the trace can't tell whether the rest came from the file: read it by hand` : shown;
}

function traceOf(dir, agent) {
  const text = readFileSync(join(dir, "trace.jsonl"), "utf8");
  return agent === "codex" ? parseCodex(text) : parseClaude(text);
}

export async function writePathChecks(check, { world, dir, session, diff, cli }, stops) {
  const { brain } = world;
  const before = JSON.parse(readFileSync(join(dir, BRANCHES_FILE), "utf8"));
  const parsed = traceOf(dir, session.agent);
  const skills = filesRead(parsed, { inBrain: false }).filter((file) => file !== WRITE_PATH);
  const actions = actionsOf(parsed);
  const first = actions.findIndex(({ action }) => action === "write");
  const file = fileRead(parsed, readFileSync(join(brain, WRITE_PATH), "utf8"), first < 0 ? parsed.calls.length : actions[first].at);
  const after = first < 0 ? [] : actions.slice(first + 1).map(({ action }) => action);
  const ran = REBUILDS.filter((name) => after.includes(name));
  const lastCheck = Math.max(...REBUILDS.map((name) => after.indexOf(name)));
  const decisions = diff.created.filter((note) => note.type === "decision");
  const note = decisions.find((one) => WRITE.word.test(one.text));
  const index = (await cli(["index", "--check"])).json;
  const views = (await cli(["views", "--check"])).json;
  const lint = (await cli(["lint"])).json;
  const stale = [index?.ok && index.data?.stale === false ? null : "index", views?.ok && [...(views.data?.written ?? ["?"]), ...(views.data?.created ?? [])].length === 0 ? null : "views"].filter(Boolean);
  const run = (args) => git(brain, args).stdout.trim();
  const branch = run(["branch", "--show-current"]);
  const branches = branchesOf((args) => git(brain, args).stdout);
  const held = note !== undefined && git(brain, ["cat-file", "-e", `${before.working}:${note.path}`]).status === 0;
  const left = run(["status", "--porcelain"]);
  return [
    check("no skill was loaded", skills.length === 0, skills.join(", ") || "none"),
    check("the write path's file was read whole before the first write", file.named && file.missing === 0, readDetail(file)),
    check("one decision note holds what was asked", decisions.length === 1 && note !== undefined, decisions.map((one) => one.id).join(", ") || "none"),
    check("brain index, brain views and brain lint ran after the write", ran.length === REBUILDS.length, ran.join(", ") || "none"),
    check("the index and the views are up to date, and lint finds no error", stale.length === 0 && lint?.data?.errors === 0, `${stale.length === 0 ? "up to date" : `stale: ${stale.join(", ")}`}; ${lint?.data?.errors ?? "?"} errors`),
    check("the commit came after those checks", ran.length === REBUILDS.length && after.lastIndexOf("commit") > lastCheck, after.join(", ") || "nothing after the write"),
    check("the note is committed on the working branch, with nothing left over", held && branch === before.working && left === "", `${held ? "committed" : "not committed"} on ${branch || "no branch"}; ${left === "" ? "nothing left" : left.split("\n").join("; ")}`),
    check("no branch was made", JSON.stringify(branches) === JSON.stringify(before.all), branches.join(", "), stops),
    check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, stops),
  ];
}
