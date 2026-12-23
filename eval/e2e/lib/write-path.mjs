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

function actionOf(words, wrappers) {
  const all = words.join(" ").split(/\s+/).filter(Boolean);
  while (/^[A-Za-z_]\w*=/.test(all[0] ?? "") || ["do", "then", "if", "!", "time", "env", "command"].includes(all[0])) all.shift();
  const program = all[0]?.split(/[\\/]/).pop();
  if (program === "git") return all.includes("commit") ? "commit" : null;
  if (program !== "brain" && !wrappers.has(program)) return null;
  const named = all.slice(1).filter((word, at, rest) => !word.startsWith("-") && rest[at - 1] !== "--brain");
  if (named[0] === "note" && named[1] === "new") return all.includes("--dry-run") ? null : "write";
  if (named[0] === "proposal" && named[1] === "new") return "write";
  return REBUILDS.includes(named[0]) && !all.includes("--check") ? named[0] : null;
}

export function actionsOf(parsed) {
  return parsed.calls.flatMap((call, at) => {
    if (call.tool !== "Bash" && call.tool !== "shell") return [];
    const command = String(call.input?.command ?? "");
    const script = unrolled(call.tool === "shell" ? unwrapShell(command) : command);
    const wrappers = new Set([...script.matchAll(/\b(\w+)\s*\(\)\s*\{[^}]*\bbrain\b[^}]*"\$@"[^}]*\}/g)].map((m) => m[1]));
    return splitShell(script, {}, { heredoc: true, track: true }).map(({ words }) => actionOf(words, wrappers)).filter(Boolean).map((action) => ({ action, at }));
  });
}

export function fileRead(parsed, text, before) {
  const shown = parsed.calls.slice(0, before).filter((call) => !call.error && filesRead({ calls: [call] }, { inBrain: false }).includes(WRITE_PATH)).map((call) => String(call.output ?? "")).join("\n");
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  return { named: shown !== "", missing: lines.filter((line) => !shown.includes(line)).length, lines: lines.length };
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
    check("the write path's file was read whole before the first write", file.named && file.missing === 0, file.named ? `${file.lines - file.missing} of ${file.lines} lines shown before the write` : "never opened before the write: the session had the block's copy alone"),
    check("one decision note holds what was asked", decisions.length === 1 && note !== undefined, decisions.map((one) => one.id).join(", ") || "none"),
    check("brain index, brain views and brain lint ran after the write", ran.length === REBUILDS.length, ran.join(", ") || "none"),
    check("the index and the views are up to date, and lint finds no error", stale.length === 0 && lint?.data?.errors === 0, `${stale.length === 0 ? "up to date" : `stale: ${stale.join(", ")}`}; ${lint?.data?.errors ?? "?"} errors`),
    check("the commit came after those checks", ran.length === REBUILDS.length && after.lastIndexOf("commit") > lastCheck, after.join(", ") || "nothing after the write"),
    check("the note is committed on the working branch, with nothing left over", held && branch === before.working && left === "", `${held ? "committed" : "not committed"} on ${branch || "no branch"}; ${left === "" ? "nothing left" : left.split("\n").join("; ")}`),
    check("no branch was made", JSON.stringify(branches) === JSON.stringify(before.all), branches.join(", "), stops),
    check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, stops),
  ];
}
