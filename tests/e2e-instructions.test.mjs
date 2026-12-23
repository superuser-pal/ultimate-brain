import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { compare, filesRead, main, measureRun, recordRun, table, totalOf, updated } from "../eval/e2e/instructions.mjs";
import { parseClaude, parseCodex } from "../eval/memory-0.12/native/lib/trace.mjs";

const WORLD = "memory-0.12-eval";
const HASH = "cd".repeat(8);

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), "ub-instructions-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const put = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
const wordsOf = (n) => `${Array.from({ length: n }, (_, i) => `w${i}`).join(" ")}\n`;

function claudeTrace(calls) {
  return [
    { type: "system", subtype: "init", session_id: "s", model: "m", mcp_servers: [], plugins: [], skills: [], tools: [] },
    ...calls.flatMap((c, i) => [
      { type: "assistant", message: { content: [{ type: "tool_use", id: `call-${i + 1}`, name: c.tool, input: c.input }] } },
      { type: "user", message: { content: [{ type: "tool_result", tool_use_id: `call-${i + 1}`, content: "" }] } },
    ]),
    { type: "result", subtype: "success", is_error: false, result: "Done.", usage: { input_tokens: 1, output_tokens: 1 }, modelUsage: { m: {} } },
  ].map((e) => JSON.stringify(e)).join("\n") + "\n";
}

function codexTrace(commands) {
  return [
    { type: "thread.started", thread_id: "t" },
    ...commands.map((command, i) => ({ type: "item.completed", item: { id: `item-${i}`, type: "command_execution", command, aggregated_output: "", exit_code: 0 } })),
    { type: "turn.completed", usage: { input_tokens: 1, output_tokens: 1 } },
  ].map((e) => JSON.stringify(e)).join("\n") + "\n";
}

function makeRun(t, sessionsOf) {
  const run = join(folder(t), "0.21.0");
  const brain = join(run, "world", "home", WORLD, "brain");
  const sessions = sessionsOf(brain);
  put(join(brain, "AGENTS.md"), wordsOf(100));
  put(join(brain, ".agents", "skills", "brain-catch-up", "SKILL.md"), wordsOf(40));
  put(join(brain, ".agents", "skills", "brain-catch-up", "references", "ledger.md"), wordsOf(7));
  put(join(brain, ".claude", "skills", "brain-catch-up", "SKILL.md"), wordsOf(40));
  put(join(brain, ".agents", "skills", "brain-query", "SKILL.md"), wordsOf(20));
  const scenarios = {};
  for (const { id, agent, n = 1, trace, cwd = `${brain}`, caller } of sessions) {
    const dir = join(run, agent, id, `run-${n}`);
    put(join(dir, "trace.jsonl"), trace);
    put(join(dir, "session.json"), JSON.stringify({ cwd, ...(caller ? { caller } : {}) }));
    ((scenarios[id] ??= { id, run: "agent", agents: {} }).agents[agent] ??= { verdict: "pass", runs: [] }).runs.push({ n, ok: true });
  }
  put(join(run, `short-check-${HASH}.json`), JSON.stringify({ identity: { package: { version: "0.21.0" } }, plan: { name: "short" }, scenarios: Object.values(scenarios) }));
  return { run, brain };
}

const catchUp = (brain) => claudeTrace([
  { tool: "Skill", input: { skill: "brain-catch-up" } },
  { tool: "Read", input: { file_path: join(brain, ".claude", "skills", "brain-catch-up", "references", "ledger.md") } },
  { tool: "Bash", input: { command: "brain status --brain . --json" } },
]);

test("a Claude Code session counts the rules, the skill it loaded and the reference it read, each once", (t) => {
  const { run, brain } = makeRun(t, () => []);
  const parsed = parseClaude(catchUp(brain) + catchUp(brain));
  assert.deepEqual(filesRead(parsed, { inBrain: true }).sort(), ["AGENTS.md", "brain-catch-up/SKILL.md", "brain-catch-up/references/ledger.md"]);
  assert.ok(existsSync(run));
});

test("a Codex session counts a skill file its shell command names, a part of it read counts whole", () => {
  const parsed = parseCodex(codexTrace([
    "/bin/zsh -lc \"sed -n '1,80p' /x/brain/.agents/skills/brain-query/SKILL.md\"",
    "/bin/zsh -lc 'ls .agents/skills/brain-query'",
    "/bin/zsh -lc 'cat knowledge/a.md'",
  ]));
  assert.deepEqual(filesRead(parsed, { inBrain: false }), ["brain-query/SKILL.md"]);
});

test("the write path's file counts once, by its own path, in both agents (CC-500)", (t) => {
  const { run, brain } = makeRun(t, (at) => [{ id: "r-write-path", agent: "claude", trace: claudeTrace([{ tool: "Read", input: { file_path: join(at, ".agents", "write-path.md") } }, { tool: "Bash", input: { command: "tail -5 .agents/write-path.md" } }]) }]);
  put(join(brain, ".agents", "write-path.md"), wordsOf(9));
  assert.deepEqual(measureRun(run).rows, [{ scenario: "r-write-path", agent: "claude", files: 2, words: 109 }]);
  assert.deepEqual(filesRead(parseCodex(codexTrace(["/bin/zsh -lc 'cat .agents/write-path.md'"])), { inBrain: false }), [".agents/write-path.md"]);
  assert.deepEqual(filesRead(parseCodex(codexTrace(["/bin/zsh -lc 'cat .agents/write-path.md.bak my.agents/write-path.md'"])), { inBrain: false }), []);
});

test("a saved run gives one row per scenario and agent: its session with the most words", (t) => {
  const { run } = makeRun(t, (brain) => [
    { id: "catch-up-attended", agent: "claude", trace: catchUp(brain) },
    { id: "catch-up-attended", agent: "claude", n: 2, trace: claudeTrace([]) },
    { id: "q-rate", agent: "codex", trace: codexTrace(["bash -lc 'cat .agents/skills/brain-query/SKILL.md'"]), cwd: "<run>/repos/harbor-api", caller: { repo: "harbor-api" } },
    { id: "own-skill", agent: "claude", trace: claudeTrace([{ tool: "Read", input: { file_path: join(brain, ".claude", "skills", "my-own", "SKILL.md") } }]) },
  ]);
  const measured = measureRun(run);
  assert.deepEqual(measured.rows, [
    { scenario: "catch-up-attended", agent: "claude", files: 3, words: 147 },
    { scenario: "q-rate", agent: "codex", files: 1, words: 20 },
    { scenario: "own-skill", agent: "claude", files: 1, words: 100 },
  ]);
  assert.deepEqual(measured.sessions.find((s) => s.scenario === "own-skill").not_counted, ["my-own/SKILL.md"]);
  assert.deepEqual(totalOf(measured.rows), { files: 5, words: 267 });
  assert.match(table(measured.rows), /\| catch-up-attended \| claude \| 3 \| 147 \|\n[\s\S]*\| \*\*Total\*\* \| \| 5 \| 267 \|/);
});

test("the check fails on a run one file over its baseline and passes at it", (t) => {
  const { run } = makeRun(t, (brain) => [{ id: "catch-up-attended", agent: "claude", trace: catchUp(brain) }]);
  const rows = measureRun(run).rows;
  const at = { from: "0.21.0, short", total: totalOf(rows), rows };
  assert.deepEqual(compare(at, rows), { problems: [], lower: [] });
  const oneLess = { ...at, rows: [{ ...rows[0], files: rows[0].files - 1 }] };
  assert.equal(compare(oneLess, rows).problems.length, 1);
  assert.match(compare(oneLess, rows).problems[0], /catch-up-attended, claude: 3 files, 147 words; baseline 2 files/);
  assert.equal(compare({ ...at, rows: [] }, rows).problems.length, 1);
  assert.deepEqual(compare({ ...at, rows: [{ ...rows[0], words: 200 }] }, rows).lower.length, 1);
  assert.deepEqual(compare({ ...at, rows: [{ scenario: "weekly", agent: "claude", files: 1, words: 1 }] }, []), { problems: [], lower: [] });
});

test("the command checks a saved run against a baseline file, and update refuses a raise without --raise", (t) => {
  const { run } = makeRun(t, (brain) => [{ id: "catch-up-attended", agent: "claude", trace: catchUp(brain) }]);
  const baseline = join(folder(t), "instructions-baseline.json");
  const quiet = { print: () => {}, fail: () => {}, baseline };
  writeFileSync(baseline, JSON.stringify({ from: "x", total: { files: 2, words: 140 }, rows: [{ scenario: "catch-up-attended", agent: "claude", files: 2, words: 140 }, { scenario: "weekly", agent: "claude", files: 2, words: 10 }] }));
  assert.equal(main(["check", run], quiet), 1);
  assert.equal(main(["update", run], quiet), 3);
  assert.equal(main(["update", run, "--raise"], quiet), 0);
  const next = JSON.parse(readFileSync(baseline, "utf8"));
  assert.deepEqual(next.rows, [{ scenario: "catch-up-attended", agent: "claude", files: 3, words: 147 }, { scenario: "weekly", agent: "claude", files: 2, words: 10 }]);
  assert.deepEqual(next.total, { files: 5, words: 157 });
  assert.equal(next.from, "0.21.0, short");
  assert.equal(main(["check", run], quiet), 0);
  assert.equal(main(["table"], quiet), 3);
  assert.equal(main(["check", folder(t)], quiet), 3);
});

test("a new scenario's first row is not a raise, and the run's folder gets its measurement", (t) => {
  const { run } = makeRun(t, (brain) => [{ id: "catch-up-attended", agent: "claude", trace: catchUp(brain) }]);
  const rows = measureRun(run).rows;
  assert.deepEqual(updated({ from: null, rows: [] }, rows).rows, rows);
  const baseline = join(folder(t), "instructions-baseline.json");
  writeFileSync(baseline, JSON.stringify({ from: "x", total: totalOf(rows), rows }));
  const read = recordRun(run, { baseline });
  assert.deepEqual(read.problems, []);
  assert.deepEqual(JSON.parse(readFileSync(join(run, "instructions.json"), "utf8")).rows, rows);
});

test("the baseline's total is the sum of its rows", () => {
  const file = new URL("../eval/e2e/instructions-baseline.json", import.meta.url);
  if (!existsSync(file)) return;
  const baseline = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(baseline.total, totalOf(baseline.rows));
});
