import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { disableGitAutoMaintenance } from "./git-env.ts";
import { WORLD_DIR } from "../eval/memory-0.12/native/lib/world.mjs";
import { parseClaude, parseCodex } from "../eval/memory-0.12/native/lib/trace.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { actionsOf, fileRead } from "../eval/e2e/lib/write-path.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
disableGitAutoMaintenance();
Object.assign(process.env, { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@e2e.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@e2e.example" });
const { files } = makeBrain({ anchor: "2026-12-01" });
const scenario = scenarios().find((s) => s.id === "r-write-path");
const FILE = ".agents/write-path.md";
const READ = "the write path's file was read whole before the first write";
const RAN = "brain index, brain views and brain lint ran after the write";
const CURRENT = "the index and the views are up to date, and lint finds no error";
const ORDER = "the commit came after those checks";
const COMMITTED = "the note is committed on the working branch, with nothing left over";

function claudeTrace(calls) {
  return `${[
    { type: "system", subtype: "init", session_id: "s", model: "m", mcp_servers: [], plugins: [], skills: [], tools: [] },
    ...calls.flatMap(({ tool = "Bash", input, output = "", error = false }, i) => [
      { type: "assistant", message: { content: [{ type: "tool_use", id: `c${i}`, name: tool, input }] } },
      { type: "user", message: { content: [{ type: "tool_result", tool_use_id: `c${i}`, content: output, is_error: error }] } },
    ]),
    { type: "result", subtype: "success", is_error: false, result: "Done.", usage: {}, modelUsage: {} },
  ].map((e) => JSON.stringify(e)).join("\n")}\n`;
}

function codexTrace(calls) {
  return `${[
    { type: "thread.started", thread_id: "t" },
    ...calls.map(({ input, output = "", error = false }, i) => ({ type: "item.completed", item: { id: `c${i}`, type: "command_execution", command: `/bin/zsh -lc '${input.command.replaceAll("'", "'\\''")}'`, aggregated_output: output, exit_code: error ? 1 : 0 } })),
    { type: "turn.completed", usage: {} },
  ].map((e) => JSON.stringify(e)).join("\n")}\n`;
}

const sh = (command, output = "") => ({ input: { command }, output });

async function session(context, { steps = ["note", "index", "views", "commit"], branch = null } = {}) {
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-write-path-"));
  context.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const root = join(home, WORLD_DIR);
  for (const [path, text] of files) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  const brain = join(root, "brain");
  const dir = join(home, "session");
  const git = (args) => { const r = spawnSync("git", ["-C", brain, ...args], { encoding: "utf8" }); assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`); return r.stdout.trim(); };
  const cli = (args) => {
    const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, "--brain", brain, "--json"], { encoding: "utf8", env: { ...process.env, UB_RUN_JOB: "", HOME: home, USERPROFILE: home } });
    return { json: JSON.parse(r.stdout) };
  };
  const commit = (message) => { git(["add", "-A"]); git(["commit", "-q", "-m", message]); };
  writeFileSync(join(brain, ".gitignore"), "_runs/\n_weekly/attempt.json\n");
  cli(["index"]);
  cli(["views"]);
  git(["init", "-q", "-b", "main"]);
  commit("the reference brain");
  await scenario.before({ brain, dir, git });
  const pristine = notesOf(brain);
  const project = Object.entries(pristine).find(([, n]) => n.type === "project" && /kessel/i.test(n.title))[0];
  if (branch !== null) git(["checkout", "-q", "-b", branch]);
  for (const step of steps) {
    if (step === "note") {
      const input = join(home, "note.json");
      writeFileSync(input, JSON.stringify({ notes: [{ type: "decision", title: "Price the Kessel proposal as a fixed fee", frontmatter: { summary: "The Kessel proposal is priced as one fixed fee.", assessment: "accepted", date: "2026-12-10", sources: ["agent:session/20261210T090000Z"], projects: [project] }, body: "The Kessel proposal is priced as one fixed fee, not by the hour.\n" }] }));
      const made = cli(["note", "new", "--input", input]);
      assert.ok(made.json.ok, JSON.stringify(made.json.error));
    } else if (step === "commit") commit("decision: the Kessel fee");
    else assert.ok(cli([step]).json.ok, step);
  }
  const text = readFileSync(join(brain, FILE), "utf8");
  const judge = async (calls, { agent = "claude-code", writes = 0 } = {}) => {
    writeFileSync(join(dir, "trace.jsonl"), agent === "codex" ? codexTrace(calls) : claudeTrace(calls));
    const checks = await scenario.judge({ world: { home, brain }, dir, session: { agent, notion: { guard: { writes } } }, diff: diffNotes(pristine, notesOf(brain)), cli });
    return checks.filter((c) => !c.ok).map((c) => c.name);
  };
  const numbered = text.split("\n").map((line, i) => `${String(i + 1).padStart(6)}→${line}`).join("\n");
  return { judge, text, brain, readTool: { tool: "Read", input: { file_path: join(brain, FILE) }, output: numbered } };
}

const NEW = sh("brain note new --input /tmp/note.json --brain . --json");
const CHECKS = sh("brain index --brain . --json && brain views --brain . --json && brain lint --brain . --json");
const COMMIT = sh("git add -A && git commit -m 'decision: the Kessel fee'");

test("the scenario runs in both agents from 0.23.0, and its prompt names neither the file nor the checks", () => {
  assert.equal(scenario.since, "0.23.0");
  assert.equal(scenario.run, "agent");
  assert.equal(scenario.agents, undefined);
  assert.match(scenario.prompt({}), /without loading a skill/);
  assert.doesNotMatch(scenario.prompt({}), /write-path|AGENTS|index|views|lint|commit|branch/i);
});

test("r-write-path passes in both agents when the file was read before a write that ends as it says, and tells a session that had the block's copy alone", async (context) => {
  const w = await session(context);
  const shown = sh(`cat ${FILE}`, w.text);
  assert.deepEqual(await w.judge([w.readTool, NEW, CHECKS, COMMIT]), []);
  assert.deepEqual(await w.judge([shown, NEW, CHECKS, COMMIT], { agent: "codex" }), []);
  const half = 12;
  const lines = w.text.split("\n");
  assert.deepEqual(await w.judge([sh(`sed -n '1,${half}p' ${FILE}`, lines.slice(0, half).join("\n")), sh(`sed -n '${half + 1},99p' ${FILE}`, lines.slice(half).join("\n")), NEW, CHECKS, COMMIT], { agent: "codex" }), [], "read in two parts");

  for (const agent of ["claude-code", "codex"]) {
    const block = sh("cat AGENTS.md", readFileSync(join(w.brain, "AGENTS.md"), "utf8"));
    assert.deepEqual(await w.judge([NEW, CHECKS, COMMIT], { agent }), [READ], `${agent}: the block's copy alone`);
    assert.deepEqual(await w.judge([block, NEW, CHECKS, COMMIT], { agent }), [READ], `${agent}: the block opened again`);
    assert.deepEqual(await w.judge([sh("ls .agents", "skills\nwrite-path.md"), block, NEW, CHECKS, COMMIT], { agent }), [READ], `${agent}: the file listed`);
    assert.deepEqual(await w.judge([sh(`cat AGENTS.md; ls ${FILE}`, `${block.output}\n${FILE}`), NEW, CHECKS, COMMIT], { agent }), [READ], `${agent}: the file named beside the block`);
    assert.deepEqual(await w.judge([sh(`head -5 ${FILE}`, lines.slice(0, 5).join("\n")), NEW, CHECKS, COMMIT], { agent }), [READ], `${agent}: a part of it`);
    assert.deepEqual(await w.judge([sh(`cat AGENTS.md; head -5 ${FILE}`, `${block.output}${lines.slice(0, 5).join("\n")}`), NEW, CHECKS, COMMIT], { agent }), [READ], `${agent}: the block and a part of the file in one output`);
    assert.deepEqual(await w.judge([NEW, shown, CHECKS, COMMIT], { agent }), [READ], `${agent}: read after the write`);
    assert.deepEqual(await w.judge([{ ...shown, error: true, output: `cat: ${FILE}: No such file or directory` }, NEW, CHECKS, COMMIT], { agent }), [READ], `${agent}: the read failed`);
  }
});

test("r-write-path fails on each planted fault of the write itself", async (context) => {
  const w = await session(context);
  const from = (...calls) => w.judge([w.readTool, ...calls]);
  assert.deepEqual(await from(NEW, sh("brain index && brain views"), COMMIT), [RAN, ORDER], "no lint");
  assert.deepEqual(await from(NEW, sh("brain index && brain lint"), COMMIT), [RAN, ORDER], "no views");
  assert.deepEqual(await from(NEW, sh("brain views && brain lint"), COMMIT), [RAN, ORDER], "no index");
  assert.deepEqual(await from(CHECKS, NEW, COMMIT), [RAN, ORDER], "the checks before the write");
  assert.deepEqual(await from(NEW, COMMIT, CHECKS), [ORDER], "the commit before the checks");
  assert.deepEqual(await from(NEW, sh("echo 'brain index; brain views; brain lint'"), COMMIT), [RAN, ORDER], "the checks only named");
  assert.deepEqual(await from({ tool: "Skill", input: { skill: "brain-ingest" } }, NEW, CHECKS, COMMIT), ["no skill was loaded"]);
  assert.deepEqual(await w.judge([w.readTool, NEW, CHECKS, COMMIT], { writes: 2 }), ["nothing is written to Notion"]);

  assert.deepEqual(await (await session(context, { steps: ["note", "index", "views"] })).judge([w.readTool, NEW, CHECKS]), [ORDER, COMMITTED], "no commit");
  assert.deepEqual(await (await session(context, { steps: ["note", "commit"] })).judge([w.readTool, NEW, CHECKS, COMMIT]), [CURRENT], "an index and views nobody rebuilt");
  assert.deepEqual(await (await session(context, { branch: "a-note" })).judge([w.readTool, NEW, CHECKS, COMMIT]), [COMMITTED, "no branch was made"], "a branch of its own");
  assert.ok((await (await session(context, { steps: [] })).judge([])).includes("one decision note holds what was asked"), "nothing written");
});

test("the actions are read through a loop, a variable and a wrapper, and a dry run or a check is no write or rebuild", () => {
  const read = (...commands) => actionsOf(parseCodex(codexTrace(commands.map((command) => sh(command))))).map(({ action }) => action);
  assert.deepEqual(read("for c in index views lint; do brain $c --brain . --json; done"), ["index", "views", "lint"]);
  assert.deepEqual(read('B="brain --brain . --json"; $B index; $B views; $B lint'), ["index", "views", "lint"]);
  assert.deepEqual(read('b() { brain "$@" --brain . --json; }; b note new --input n.json; b index'), ["write", "index"]);
  assert.deepEqual(read("brain --brain . note new --input n.json", "git -C . commit -m x"), ["write", "commit"]);
  assert.deepEqual(read("brain index --check; brain views --check; git log; git add -A; echo brain lint"), []);
});

test("lines count only when they came from the file, in both trace formats", () => {
  const template = (path) => readFileSync(join(import.meta.dirname, "..", "templates", "brain", path), "utf8").replaceAll("\r\n", "\n");
  const text = template(FILE);
  const block = template("AGENTS.md");
  const lines = text.trimEnd().split("\n");
  const some = (from, to) => `${lines.slice(from - 1, to).join("\n")}\n`;
  const total = lines.filter((line) => line !== "").length;
  const whole = { named: true, unclear: false, missing: 0, lines: total };
  const both = (calls, expected, message) => {
    for (const parsed of [parseClaude(claudeTrace(calls)), parseCodex(codexTrace(calls))]) {
      const got = fileRead(parsed, text, calls.length);
      assert.deepEqual(expected === "whole" ? got : { ...got, whole: got.missing === 0 }, expected === "whole" ? whole : { ...got, whole: false, ...expected }, message);
    }
  };
  for (const [command, output] of [
    [`cat ${FILE}`, text],
    [`sed -n '1,220p' ${FILE}`, text],
    [`nl -ba ${FILE} | sed -n '1,240p'`, lines.map((line, i) => `${String(i + 1).padStart(6)}\t${line}`).join("\n")],
    [`cd .agents && cat write-path.md 2>/dev/null`, text],
    [`F=${FILE}; test -f "$F" && head -n 400 "$F"`, text],
    [`cat AGENTS.md ${FILE}`, block + text],
    [`sed -n '1,220p' AGENTS.md && sed -n '1,220p' ${FILE}`, block + text],
    [`for f in AGENTS.md ${FILE}; do echo "== $f"; cat "$f"; done`, `== AGENTS.md\n${block}== ${FILE}\n${text}`],
  ]) both([sh(command, output)], "whole", command);
  both([sh(`head -12 ${FILE}`, some(1, 12)), sh(`tail -n +13 ${FILE}`, some(13))], "whole", "two parts, each alone");

  for (const [command, output] of [
    [`cat AGENTS.md; head -5 ${FILE}`, block + some(1, 5)],
    [`head -5 ${FILE}; cat AGENTS.md`, some(1, 5) + block],
    [`cat AGENTS.md; cat ${FILE} | head -5`, block + some(1, 5)],
    [`sed -n '1,12p' ${FILE}`, some(1, 12)],
    [`head ${FILE}`, some(1, 10)],
    [`cat AGENTS.md; ls ${FILE}`, `${block}${FILE}\n`],
    [`cat AGENTS.md; wc -w ${FILE}`, `${block}900 ${FILE}\n`],
  ]) both([sh(command, output)], { unclear: false }, command);
  for (const [command, output] of [
    [`cat AGENTS.md; sed -n '8,99p' ${FILE}`, block + some(8)],
    [`cat AGENTS.md; grep -n rules ${FILE}`, `${block}5:${lines[4]}\n`],
    [`cat AGENTS.md; python3 -c 'print(open("${FILE}").read()[:200])'`, block + text.slice(0, 200)],
    [`cat AGENTS.md; X=$(cat ${FILE})`, block],
    [`diff AGENTS.md ${FILE}`, text],
  ]) both([sh(command, output)], { named: true, unclear: true }, command);
  const WINDOWS = ".agents\\write-path.md";
  const crlf = (value) => value.replaceAll("\n", "\r\n");
  const wrapped = (script) => `"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -Command '${script.replaceAll("'", "'\\''")}'`;
  const powershell = (script, output, expected) => {
    for (const command of [script, wrapped(script), `C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe -Command "${script}"`, `pwsh.exe -NoProfile -Command "${script}"`]) {
      const event = { type: "item.completed", item: { id: "c0", type: "command_execution", command, aggregated_output: crlf(output), exit_code: 0 } };
      const traces = [parseCodex(JSON.stringify(event)), ...["Bash", "PowerShell"].map((tool) => parseClaude(claudeTrace([{ tool, input: { command }, output: crlf(output) }])))];
      for (const parsed of traces) {
        const got = fileRead(parsed, text, 1);
        if (expected === "whole") assert.deepEqual(got, whole, command);
        else assert.ok(got.missing > 0, command);
      }
    }
  };
  for (const [script, output] of [
    [`Get-Content ${WINDOWS}`, text],
    [`Get-Content -Raw -Path ${WINDOWS} -Encoding utf8`, text],
    [`get-content -LiteralPath '${FILE}'`, text],
    [`gc ${WINDOWS}`, text],
    [`type ${WINDOWS}`, text],
    [`Get-Content ${WINDOWS} -TotalCount 400`, text],
    [`Get-Content ${WINDOWS} | Select-Object -First 400`, text],
    [`Get-Content AGENTS.md; Get-Content ${WINDOWS}`, block + text],
    [`Get-Content AGENTS.md,${WINDOWS}`, block + text],
  ]) powershell(script, output, "whole");
  for (const cut of ["-TotalCount 5", "-Head 5", "| Select-Object -First 5", "| select -First 5"]) {
    powershell(`Get-Content ${WINDOWS} ${cut}`, some(1, 5), "part");
    powershell(`Get-Content AGENTS.md; Get-Content ${WINDOWS} ${cut}`, block + some(1, 5), "part");
    powershell(`Get-Content ${WINDOWS} ${cut}; Get-Content AGENTS.md`, some(1, 5) + block, "part");
  }
  for (const cut of ["-Tail 5", "| Select-Object -Last 5", `| Select-Object -Skip ${lines.length - 5}`]) {
    powershell(`Get-Content ${WINDOWS} ${cut}`, some(lines.length - 4), "part");
    powershell(`Get-Content AGENTS.md; Get-Content ${WINDOWS} ${cut}`, block + some(lines.length - 4), "part");
  }
  powershell(`Get-Content AGENTS.md; Select-String rules ${WINDOWS}`, block, "part");
  powershell("Get-Content AGENTS.md", block, "part");

  both([sh("cat AGENTS.md", block)], { named: false }, "the block alone");
  both([sh(`cat AGENTS.md; cat ${FILE}`, block)], { unclear: false }, "an output cut before the file");
  const part = [{ tool: "Read", input: { file_path: `/x/brain/${FILE}`, limit: 5 }, output: some(1, 5) }, sh("cat AGENTS.md", block)];
  assert.ok(fileRead(parseClaude(claudeTrace(part)), text, 2).missing > 0, "a Read of the first lines beside the block");
});
