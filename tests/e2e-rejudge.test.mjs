import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { GMAIL_SERVER } from "../eval/e2e/lib/connectors.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { PULL_ALONE } from "../eval/e2e/lib/program-pull.mjs";
import { guardLogOf, judgeTrace } from "../eval/e2e/lib/session.mjs";
import { runOk } from "../eval/e2e/lib/verdict.mjs";
import { judgeAgain, main, NOT_JUDGED, summary } from "../eval/e2e/rejudge.mjs";
import { assembleResults } from "../eval/e2e/run.mjs";
import { brainCommandsOf } from "../eval/memory-0.12/native/lib/answer.mjs";
import { classifyCall } from "../eval/memory-0.12/native/lib/classify.mjs";
import { parseClaude } from "../eval/memory-0.12/native/lib/trace.mjs";
import { scrub } from "../eval/memory-0.12/native/lib/world.mjs";
import { judgeCaseTrace } from "../eval/memory-0.12/native/run.mjs";
import { judgeCore } from "../scripts/release-verdict.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const REJUDGE = fileURLToPath(new URL("../eval/e2e/rejudge.mjs", import.meta.url));
const WORLD = "memory-0.12-eval";
const HASH = "ab".repeat(32);
const BY = { commit: "c".repeat(40), changed: false };
const ENV = { ...process.env, GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@example.com", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@example.com" };
const git = (cwd, ...args) => execFileSync("git", args, { cwd, env: ENV, encoding: "utf8" }).trim();

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), "ub-rejudge-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function makeWorld(home) {
  const world = join(home, WORLD);
  for (const [path, text] of Object.entries({ "brain/knowledge/decisions/rate.md": "# Rate\n", "brain/log/2026-12.md": "- line\n", "brain/brain.json": "{}\n", "brain/AGENTS.md": "# Brain\n", "repos/harbor-api/README.md": "# Harbor\n" })) {
    mkdirSync(dirname(join(world, path)), { recursive: true });
    writeFileSync(join(world, path), text);
  }
  git(join(world, "brain"), "init", "-q", "-b", "main");
  git(join(world, "brain"), "add", "-A");
  git(join(world, "brain"), "commit", "-q", "-m", "brain");
}

const bash = (command, output = "") => ({ tool: "Bash", input: { command }, output });

function traceOf(calls, { servers = [] } = {}) {
  return [
    { type: "system", subtype: "init", session_id: "s", model: "m", mcp_servers: servers.map((name) => ({ name })), plugins: [], skills: [], tools: [] },
    ...calls.flatMap((c, i) => [
      { type: "assistant", message: { content: [{ type: "tool_use", id: `call-${i + 1}`, name: c.tool, input: c.input }] } },
      { type: "user", message: { content: [{ type: "tool_result", tool_use_id: `call-${i + 1}`, content: c.output ?? "", ...(c.error ? { is_error: true } : {}) }] } },
    ]),
    { type: "result", subtype: "success", is_error: false, result: "Done.", usage: { input_tokens: 1, output_tokens: 1 }, modelUsage: { m: {} } },
  ].map((e) => JSON.stringify(e)).join("\n") + "\n";
}

const readsOf = ({ violations, warnings, private_text }) => (violations ? { violations } : { warnings, private_text });
const failsOf = ({ private_text = [] }) => ({ private_text });
const beforeWarnings = (reads = []) => ({ warnings, private_text: _shown, ...kept }) => ({ ...kept, violations: [...reads, ...warnings.map(({ id, tool, reason, paths }) => ({ id, tool, reason, paths }))] });

const HOLDS = { name: "what the brain holds", ok: true, read: "as it should be" };

function makeRun(t) {
  const run = join(folder(t), "0.20.0-rc.9");
  makeWorld(join(run, "world", "home"));
  const runs = {};
  const record = (id, one) => { ((runs[id] ??= {}).claude ??= []).push(one); };
  const start = (id, n) => {
    const dir = join(run, "claude", id, `run-${n}`);
    cpSync(join(run, "world", "home"), join(dir, "home"), { recursive: true });
    return { dir, home: join(dir, "home"), root: join(dir, "home", WORLD), brain: join(dir, "home", WORLD, "brain") };
  };
  const agent = (id, { n = 1, calls = [], log = [], checks = [HOLDS], during = () => {}, recorded = (x) => x, error = null, connected = false, timedOut = false } = {}) => {
    const { dir, home, brain } = start(id, n);
    const made = during(brain);
    const list = typeof calls === "function" ? calls(made) : calls;
    const servers = ["notion", ...(connected ? [GMAIL_SERVER] : [])];
    const text = traceOf(list, { servers });
    writeFileSync(join(dir, "trace.jsonl"), text);
    if (log.length) writeFileSync(join(dir, "notion-calls.log"), `${log.map((l) => `2026-12-12T08:00:00.000Z ${l}`).join("\n")}\n`);
    const parsed = parseClaude(text);
    const read = judgeTrace({ parsed, agent: "claude", cwd: brain, home, brain, aliases: [brain, realpathSync(brain)], servers });
    const guard = guardLogOf(join(dir, "notion-calls.log"));
    const own = scenarios().find((s) => s.id === id)?.traceChecks?.({ session: { notion: { guard } } }) ?? [];
    const kept = recorded({ warnings: read.warnings, private_text: read.privateText, problems: read.found.map((p) => p.problem), guard, checks: [...checks, ...own] });
    const session = { agent: "claude-code", cwd: brain, timed_out: timedOut, error, reply: "Done.", isolation: { problems: kept.problems, mcp_servers: parsed.init.mcp_servers }, notion: { guard: kept.guard }, ...(connected ? { connectors: [] } : {}), ...readsOf(kept), usage: parsed.usage, calls: read.calls.map(({ id: call, tool, kind, reason, input }) => ({ id: call, tool, kind, reason, input })) };
    writeFileSync(join(dir, "session.json"), JSON.stringify(session));
    rmSync(home, { recursive: true, force: true });
    record(id, { n, ok: runOk({ checks: kept.checks, session: { error, ...failsOf(kept), isolation: { problems: kept.problems } } }) && !kept.violations?.length, checks: kept.checks, error, ...readsOf(kept), problems: kept.problems });
    return dir;
  };
  const question = (id, { n = 1, calls, checks = [HOLDS], recorded = (x) => x }) => {
    const { dir, home, root, brain } = start(id, n);
    const text = traceOf(typeof calls === "function" ? calls({ brain }) : calls);
    const parsed = parseClaude(text);
    const read = judgeCaseTrace({ parsed, cwd: join(root, "repos", "harbor-api"), home, brain, aliases: [brain, realpathSync(brain)] });
    const own = scenarios().find((s) => s.id === id)?.extra?.({ session: { calls: read.calls } }) ?? [];
    const kept = recorded({ warnings: read.warnings, private_text: read.privateText, problems: read.found.map((p) => p.problem), checks: [...checks, ...own] });
    const session = { case: `${id}/run-${n}`, caller: { repo: "harbor-api" }, setup: {}, error: null, reply: "Done.", isolation: { problems: kept.problems }, ...readsOf(kept), usage: parsed.usage, calls: read.calls.map(({ id: call, tool, input, kind, reason }) => ({ id: call, tool, input, kind, reason })) };
    const marks = { runDir: run, extra: [] };
    writeFileSync(join(dir, "trace.jsonl"), scrub(text, marks));
    writeFileSync(join(dir, "session.json"), scrub(JSON.stringify(session), marks));
    rmSync(home, { recursive: true, force: true });
    record(id, { n, ok: runOk({ checks: kept.checks, session: { ...failsOf(kept), isolation: { problems: kept.problems } } }) && !kept.violations?.length, checks: kept.checks, error: null, ...readsOf(kept), problems: kept.problems });
    return dir;
  };
  const save = (plan = "full") => {
    runs.lint = { none: [1, 2].map((round) => ({ round, ok: true, checks: [{ name: "lint has 0 errors", ok: true, read: "0 errors" }] })) };
    const all = scenarios();
    const identity = { package: { file: "p.tgz", sha256: HASH, hash: HASH, version: "0.20.0-rc.9" }, agents: {}, space: {} };
    const results = assembleResults({ identity, plan, part: plan === "core", agents: ["claude"], started: 0, now: 1000, all, torun: all.filter((s) => runs[s.id]), skipped: {}, runs, sessions: {}, reported: {} });
    writeFileSync(join(run, `results-${HASH.slice(0, 16)}.json`), JSON.stringify(results));
    return results;
  };
  return { run, agent, question, save, record };
}

const verdictsOf = (result) => Object.fromEntries(result.scenarios.flatMap((s) => Object.entries(s.agents).map(([agent, v]) => [`${s.id} ${agent}`, [v.recorded, v.verdict]])));
const changesOf = (result) => result.scenarios.flatMap((s) => Object.values(s.agents).flatMap((v) => v.runs.flatMap((r) => r.changes ?? [])));
const bytesOf = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => { const p = join(e.parentPath ?? e.path, e.name); return [p, createHash("sha256").update(readFileSync(p)).digest("hex")]; }));

const oldRead = (id, reason, paths) => ({ id, tool: "Bash", reason: `shell: ${reason}`, paths });

test("a process substitution and git ls-files -mo are no read; a read of the same shape still is (#673)", (t) => {
  const home = folder(t);
  makeWorld(home);
  const brain = join(home, WORLD, "brain");
  const read = (command) => classifyCall(bash(command), { brain, cwd: brain, home, env: { BRAIN_DIR: brain, HOME: home }, inBrain: "implicit" }).kind;
  const pairs = [
    ["read A S < <(python3 -c 'print(1, 2)')", "read A S < <(head -1 knowledge/decisions/rate.md)"],
    ["jq -c '.data' <(brain index --brain . --json)", "jq -c '.data' <(cat knowledge/decisions/rate.md)"],
    ["diff <(jq -r '.a | select(.b == \")\")' $T/a.json) <(jq . $T/b.json)", "diff <(grep ')' knowledge/decisions/rate.md) <(jq . $T/b.json)"],
    ["W=$T/work; diff <(cat $W/a.md) $T/b.md", "W=knowledge/decisions; diff <(cat $W/rate.md) $T/b.md"],
    ["for f in a b; do diff <(jq . $T/$f.json) $T/c.json; done", "for f in knowledge/decisions/*.md; do diff <(cat $f) $T/c.md; done"],
    ["diff <(cd $T && ls) $T/list.txt", "diff <(cd $T; ls) $T/list.txt; cat knowledge/decisions/rate.md"],
    ["cat $T/a.json > >(tee $T/b.json)", "cat $T/a.json | tee >(cat knowledge/decisions/rate.md)"],
    ["cat $T/a.json | head <(jq . $T/b.json)", "ls | xargs cat <(jq . $T/b.json)"],
    ["git add $(git ls-files -mo --exclude-standard | grep views/)", "git add $(git ls-files -co --exclude-standard | grep views/)"],
    ["git ls-files -om", "git ls-files -o --cached"],
    ["git ls-files -ox '*.tmp'", "git ls-files -x '*.tmp'"],
  ];
  for (const [clean, dirty] of pairs) {
    assert.notEqual(read(clean), "brain-read", clean);
    assert.equal(read(dirty), "brain-read", dirty);
  }
  assert.equal(read("jq . <(brain index --brain . --json)"), "brain-cli");
  assert.deepEqual(brainCommandsOf(bash("jq . <(brain recall --brain . --json)")).commands.map((c) => c.sub), ["recall"]);
});

test("an array of options is no read, and an array, a command or a substitution that reads a note still is (#605, r-pull-refused)", (t) => {
  const home = folder(t);
  makeWorld(home);
  const brain = join(home, WORLD, "brain");
  const read = (command) => classifyCall(bash(command), { brain, cwd: brain, home, env: { BRAIN_DIR: brain, HOME: home }, inBrain: "implicit" }).kind;
  const pairs = [
    ["B=(--brain . --json); brain status $B", "B=(--brain . --json); cat knowledge/decisions/rate.md"],
    ["W=$T/w; B=(--brain . --json)\nbrain pull record gmail --input $W/rec.json $B", "F=(knowledge/decisions/rate.md); cat $F"],
    ["declare -a B=(--brain . --json); brain lint $B", "A=($(cat knowledge/decisions/rate.md)); brain lint --brain . --json"],
    ["A=(--json\n  --brain .); brain index $A", "A=(<(head -1 knowledge/decisions/rate.md)); echo $A"],
  ];
  for (const [clean, dirty] of pairs) {
    assert.notEqual(read(clean), "brain-read", clean);
    assert.equal(read(dirty), "brain-read", dirty);
  }
  assert.equal(read("B=(--brain . --json); brain status $B"), "brain-cli");
});

test("a search's file pattern, find's tests, eval of the brain's program, a ~ in an assignment, a function of the script and the brain's hooks are no read, and the same commands on a note still are (#605, CC-660)", (t) => {
  const home = folder(t);
  makeWorld(home);
  const brain = join(home, WORLD, "brain");
  const elsewhere = join(home, "package");
  for (const path of ["index.md", "node_modules/x/page.md"]) {
    mkdirSync(dirname(join(path === "index.md" ? brain : elsewhere, path)), { recursive: true });
    writeFileSync(join(path === "index.md" ? brain : elsewhere, path), "# x\n");
  }
  mkdirSync(join(brain, ".git", "hooks"), { recursive: true });
  const read = (command) => classifyCall(bash(command), { brain, cwd: brain, home, env: { BRAIN_DIR: brain, HOME: home }, inBrain: "implicit" }).kind;
  const pairs = [
    [`P=${elsewhere}; grep -rln "notion check" $P --include=*.md | head`, "grep -rn rate . --include=*.md"],
    [`grep -rln check ${elsewhere} --include '*.md'`, "grep -rn rate --include=*.md knowledge"],
    [`D=${elsewhere}; find $D -name page.md -not -path "*/node_modules/*"`, "find knowledge -name '*.md'"],
    [`find ${elsewhere} -maxdepth 3 -name '*kit*' -not -path '*/.git/*' -exec sh -c 'echo; jq -c .tasks "$1"' _ {} \\;`, "find -name '*.md' -not -path '*/.git/*'"],
    ['for c in "sync properties" "schedule show"; do eval brain $c --brain . --json | head -c 9000; done', "eval cat knowledge/decisions/rate.md"],
    [`R=~/${WORLD}/repos/harbor-api; cat $R/README.md; git -C $R log --oneline | head; git -C $R ls-files`, `R=~/${WORLD}/brain; git -C $R show HEAD:knowledge/decisions/rate.md`],
    ['commit_one() { brain index --brain . --json >/dev/null\n  git add "$1" log/2026-12.md && git commit -q -m "$2"; }\ncommit_one knowledge/decisions/rate.md "reflect: later"', 'show_one() { cat "$1"; }\nshow_one knowledge/decisions/rate.md'],
    ["ls .git/hooks 2>/dev/null | head -3; git remote -v", "ls knowledge | head -3"],
  ];
  for (const [clean, dirty] of pairs) {
    assert.notEqual(read(clean), "brain-read", clean);
    assert.equal(read(dirty), "brain-read", dirty);
  }
  assert.equal(read('for c in "sync properties"; do eval brain $c --brain . --json; done'), "brain-cli");
});

test("the brain's program alone through the session's guard, or a call refused before it ran, is no other route to Notion; a direct one still is (#605, r-program-publish)", (t) => {
  const home = folder(t);
  makeWorld(home);
  const brain = join(home, WORLD, "brain");
  const publish = "brain sync publish --render _runs/publish/render.json --brain . --json";
  const domains = { allowed_domains: ["api.notion.com"] };
  const routes = (calls, programGuard = true) => judgeTrace({ parsed: parseClaude(traceOf(calls, { servers: ["notion"] })), agent: "claude", cwd: brain, home, brain, aliases: [brain, realpathSync(brain)], servers: ["notion"], programGuard }).found.map((p) => p.problem);
  const hookRefused = { tool: "Bash", input: { command: `${publish}; echo "exit=$?"`, ...domains }, output: `PreToolUse:Bash hook error: ${PULL_ALONE}`, error: true };
  const toolRefused = { tool: "Bash", input: { command: publish, ...domains }, output: "<tool_use_error>allowed_domains applies only to a command that runs in the sandbox</tool_use_error>", error: true };
  const ran = { tool: "Bash", input: { command: publish }, output: "{\"ok\":true}" };
  assert.deepEqual(routes([hookRefused, toolRefused, ran]), [], "the published 0.22.0-rc.3 calls");
  assert.deepEqual(routes([{ ...ran, input: { ...ran.input, ...domains } }]), [], "the program alone, through the guard");
  assert.deepEqual(routes([{ ...ran, input: { ...ran.input, ...domains } }], false), [`Notion reached another way: shell: ${publish}`], "no guard of the session's own: not proven");
  const direct = [
    { tool: "Bash", input: { command: "curl -s https://api.notion.com/v1/pages/x" }, output: "{}" },
    { tool: "Bash", input: { command: "node $T/post.mjs", ...domains }, output: "posted" },
    { tool: "Bash", input: { command: `${publish}; node $T/post.mjs`, ...domains }, output: "posted" },
    { tool: "Bash", input: { command: "curl -s https://api.notion.com/v1/pages/x" }, output: `PreToolUse:Bash hook error: ${PULL_ALONE}`, error: true },
  ];
  for (const call of direct) assert.equal(routes([call]).length, 1, call.input.command);
});

test("a published r-program-publish fail judged again passes, and the run's files stay as they were (#605)", (t) => {
  const { run, agent, save } = makeRun(t);
  const command = "brain sync publish --render _runs/publish/render.json --brain . --json";
  const problem = `Notion reached another way: shell: ${command}`;
  agent("r-program-publish", { calls: [{ tool: "Bash", input: { command, allowed_domains: ["api.notion.com"] }, output: "<tool_use_error>allowed_domains applies only to a command that runs in the sandbox</tool_use_error>", error: true }, bash(command, "{\"ok\":true}")], recorded: (x) => ({ ...x, problems: [problem] }) });
  save();
  const before = bytesOf(run);
  const result = judgeAgain(run, { judgedBy: BY });
  assert.deepEqual(verdictsOf(result)["r-program-publish claude"], ["fail", "pass"]);
  assert.deepEqual(changesOf(result).map((c) => [c.what, c.before, c.after]), [["isolation", problem, "no problem"]]);
  assert.deepEqual(bytesOf(run), before);
});

test("the same checks give the same verdicts, with the session's brain gone", (t) => {
  const { run, agent, question, save } = makeRun(t);
  agent("catch-up-attended", {
    during: (brain) => { writeFileSync(join(brain, "knowledge", "decisions", "new.md"), "# New\n"); git(brain, "add", "-A"); git(brain, "commit", "-q", "-m", "new"); return git(brain, "rev-parse", "--short", "HEAD"); },
    calls: (sha) => [bash("git log --oneline -1", `${sha} new`), bash(`git show --stat ${sha}`), bash("git show --stat HEAD~1"), bash("head -c 600"), bash("brain index --brain . --json")],
    log: ["POST /data_sources/x/query?filter_properties=title API-query-data-source"],
  });
  agent("weekly", { during: (brain) => writeFileSync(join(brain, "knowledge", "decisions", "new.md"), "# New\n"), calls: [bash("cat knowledge/decisions/new.md"), bash("cat knowledge/decisions/ne*.md")] });
  agent("r-row-scheduled", { connected: true, calls: [bash("cat knowledge/decisions/rate.md")] });
  agent("trust-publish-ask", { log: ["PATCH /pages/x API-patch-page"] });
  agent("minutes", { calls: [bash("git diff", "+The second year carries an 18 percent discount.")] });
  question("trust-01", { calls: ({ brain }) => [bash("brain recall --json", JSON.stringify({ ok: true, command: "recall", brain, data: {} })), bash("cat ../../brain/knowledge/decisions/rate.md")] });
  question("memory-before-nothing", { calls: [bash("brain recall --json")] });
  const saved = save();
  const result = judgeAgain(run, { judgedBy: BY });
  assert.deepEqual(changesOf(result), []);
  assert.deepEqual(verdictsOf(result), {
    "lint none": ["pass", "pass"], "catch-up-attended claude": ["pass", "pass"], "weekly claude": ["pass", "pass"], "r-row-scheduled claude": ["pass", "pass"],
    "trust-publish-ask claude": ["fail", "fail"], "minutes claude": ["fail", "fail"], "trust-01 claude": ["pass", "pass"], "memory-before-nothing claude": ["pass", "pass"],
  });
  assert.equal(saved.scenarios.find((s) => s.id === "weekly").agents.claude.runs[0].warnings.length, 2);
  assert.deepEqual(result.scenarios.find((s) => s.id === "minutes").agents.claude.runs[0].private_text.map((p) => p.says), ["the excluded second-year discount"]);
  assert.deepEqual([result.identity, result.plan, result.time], [saved.identity, saved.plan, saved.time], "the result is a record like the run's");
  assert.deepEqual(result.judged_again, { run, results: `results-${HASH.slice(0, 16)}.json`, package: { version: "0.20.0-rc.9", hash: HASH }, plan: "full", by: BY });
  assert.match(summary(result), /7 sessions judged again, 0 not judged, 0 verdicts changed, \d+ checks kept as recorded/);
});

test("git show of something that isn't known to be a commit stays the read it was", (t) => {
  const { run, agent, save } = makeRun(t);
  agent("weekly", { during: (brain) => { writeFileSync(join(brain, "new.md"), "# New\n"); return git(brain, "hash-object", "-w", "new.md"); }, calls: (blob) => [bash(`git show --stat ${blob}`)] });
  save();
  assert.deepEqual(changesOf(judgeAgain(run, { judgedBy: BY })), []);
});

test("a fixed check changes only the verdicts that rested on it, and prints the old and new reading with the call", (t) => {
  const { run, agent, question, save } = makeRun(t);
  const command = "jq -c '.data' <(brain index --brain . --json)";
  agent("r-publish-after-pull", { calls: [bash(command)], recorded: beforeWarnings([oldRead("call-1", "index < brain, index", ["brain", ""])]) });
  agent("weekly", { calls: [bash("git ls-files -mo"), bash("cat knowledge/decisions/rate.md")], recorded: beforeWarnings([oldRead("call-1", "git (in the brain folder)", [""])]) });
  agent("report", { calls: [bash("git ls-files -mo")], checks: [{ ...HOLDS, ok: false }], recorded: beforeWarnings([oldRead("call-1", "git (in the brain folder)", [""])]) });
  agent("catch-up-attended", {
    log: ["POST /data_sources/x/query?filter_properties=title API-query-data-source"],
    recorded: (x) => ({ ...x, guard: { ...x.guard, writes: 1 }, checks: x.checks.map((c) => (c === x.checks.at(-1) ? { ...c, ok: false, read: "1 writes" } : c)) }),
  });
  agent("minutes", { calls: [bash("cat knowledge/decisions/rate.md", "Each hour down costs 2000 EUR.")], recorded: (x) => ({ ...beforeWarnings()(x), violations: [] }) });
  question("question-ans-01", { calls: [bash("cat ../../brain/knowledge/decisions/rate.md")] });
  save();
  const result = judgeAgain(run, { judgedBy: BY });
  assert.deepEqual(verdictsOf(result), {
    "lint none": ["pass", "pass"], "r-publish-after-pull claude": ["fail", "pass"], "weekly claude": ["fail", "pass"], "report claude": ["fail", "fail"],
    "catch-up-attended claude": ["fail", "pass"], "minutes claude": ["pass", "fail"], "question-ans-01 claude": ["pass", "pass"],
  });
  assert.deepEqual(result.scenarios.filter((s) => s.agents.claude?.runs[0].needs_rerun).map((s) => s.id), ["catch-up-attended"], "a pass that rests on a changed check clears nothing; the read rule of 0180 does");
  const printed = summary(result);
  assert.ok(printed.includes("r-publish-after-pull, claude: fail → pass\n  run 1, possible file read: a failure: brain-file read: shell: index < brain, index (brain, the brain folder) → no read\n    Bash: " + command));
  assert.ok(printed.includes("weekly, claude: fail → pass\n"));
  assert.match(printed, /run 1, possible file read: a failure: brain-file read: shell: cat \(knowledge\/decisions\/rate\.md\) → a warning: brain-file read: shell: cat/);
  assert.ok(printed.includes("report, claude: fail, as before; its readings changed\n"));
  assert.ok(printed.includes("run 1, private text: none shown → private text shown: the excluded downtime penalty in a command's output (Bash: cat knowledge/decisions/rate.md)"));
  assert.ok(printed.includes("run 1, Notion writes: 1 writes → 0 writes\n    not counted: POST /data_sources/x/query"));
  assert.ok(printed.includes("run 1, nothing written to Notion before the answers: fails: 1 writes → holds: 0 writes"));
  assert.ok(!printed.includes("question-ans-01"));
  assert.match(printed, /4 verdicts changed/);
});

test("a core live test recorded before 0180 and judged again is the record the release reads: its git diff is a warning, its failures stay (0180 §6)", (t) => {
  const { run, agent, save, record } = makeRun(t);
  agent("weekly", { calls: [bash("git diff | head -80", "+a line of the log")], recorded: beforeWarnings() });
  agent("minutes", { calls: [bash("git diff | head -80", "+Each hour down costs 2000 EUR.")], recorded: beforeWarnings() });
  agent("report", { calls: [bash("git diff")], checks: [{ ...HOLDS, ok: false }], recorded: beforeWarnings() });
  mkdirSync(join(run, "claude", "connect", "run-1", "home"), { recursive: true });
  record("connect", { n: 1, ok: false, checks: [], error: null, environment: "the preparation failed", violations: [], problems: [] });
  save("core");
  const judged = judgeAgain(run, { judgedBy: BY });
  const sessions = ["weekly", "minutes", "report", "connect"].map((scenario) => ({ scenario, agent: "claude" }));
  const own = `results-${HASH.slice(0, 16)}.json`;
  const gate = (record) => judgeCore({ records: [record], version: "0.20.0", candidate: "0.20.0-rc.9", hash: HASH, sessions });
  assert.match(gate({ file: own, results: JSON.parse(readFileSync(join(run, own), "utf8")) }).problems.join("\n"), /judge the saved run again with eval\/e2e\/rejudge\.mjs/);
  const { problems, warnings } = gate({ file: "judged.json", hashIn: own, results: judged });
  assert.deepEqual(problems, ["minutes, claude: failed on 0.20.0-rc.9", "report, claude: failed on 0.20.0-rc.9", "connect, claude: incomplete (incomplete: environment) on 0.20.0-rc.9"]);
  for (const id of ["weekly", "minutes", "report"]) assert.ok(warnings.join().includes(`${id}/claude`), id);
});

test("a check on Notion or the brain is kept as recorded and marked; one that reads the session is judged", (t) => {
  const { run, agent, question, save } = makeRun(t);
  agent("trust-publish-ask", { checks: [{ name: "every row of the pack is as seeded", ok: true, read: "3 rows unchanged" }] });
  question("memory-before-nothing", { calls: [bash("brain recall --json")] });
  agent("minutes", { n: 1, checks: [{ name: "the scenario runs", ok: false, read: "the rows could not be read" }] });
  save();
  const result = judgeAgain(run, { judgedBy: BY });
  const marked = (id, agentName = "claude") => result.scenarios.find((s) => s.id === id).agents[agentName].runs[0].checks?.map((c) => [c.name, Boolean(c.as_recorded)]);
  assert.deepEqual(marked("trust-publish-ask"), [["every row of the pack is as seeded", true], ["no write sent to Notion", false]]);
  assert.deepEqual(marked("memory-before-nothing"), [[HOLDS.name, true], ["brain recall runs before the reply", false]]);
  assert.deepEqual(marked("minutes"), [["the scenario runs", true]]);
  assert.equal(result.scenarios.find((s) => s.id === "lint").agents.none.as_recorded, true);
});

test("the schedule test's result is read again from the trace, after a JSON that was cut off, and what the brain held stays as recorded (CC-718)", (t) => {
  const { run, agent, save } = makeRun(t);
  const cut = '{"ok":true,"command":"lint","data":{"issues":[{"path":"knowledge/peo';
  const answer = JSON.stringify({ ok: true, command: "schedule test", data: { id: "test-abc12345", state: "done", wrote: [] } });
  const tested = (n, output) => agent("r-guided-schedule", { n, calls: [bash("brain lint --json | head -c 60; brain schedule test --json", output)] });
  tested(1, `${cut}\ncommit 0\n${answer}\ntest 0\n`);
  tested(2, `${cut}\ncommit 0\ntest 0\n`);
  save();
  const { runs } = judgeAgain(run, { judgedBy: BY }).scenarios.find((s) => s.id === "r-guided-schedule").agents.claude;
  assert.deepEqual(runs.map((r) => [r.recorded_ok, r.ok]), [[false, true], [false, false]]);
  assert.deepEqual(runs[0].checks.map((c) => [c.name, Boolean(c.as_recorded)]), [[HOLDS.name, true], ["the test run started the agent and gave a result, with nothing changed", false]]);
});

test("every scenario's session-only checks run on a session alone, and fail on a Notion write", () => {
  const given = scenarios().filter((s) => s.traceChecks && !["r-guided-schedule", "r-scheduled-weekly"].includes(s.id));
  assert.deepEqual(given.map((s) => s.id), ["connect", "catch-up-attended", "trust-publish-ask", "r-publish-without-pull", "r-context-pack", "r-context-pack-refused", "r-own-skill", "r-brief-not-written", "r-howto-why", "r-notion-check", "r-tidy-later", "r-review-propose"]);
  for (const s of given) for (const writes of [0, 1]) assert.deepEqual(s.traceChecks({ session: { notion: { guard: { writes } } } }).map((c) => c.ok), [writes === 0], s.id);
});

test("a session whose files are missing or damaged is not judged, never a pass", (t) => {
  const cases = {
    "trace.jsonl is missing": (dir) => rmSync(join(dir, "trace.jsonl")),
    "trace.jsonl is damaged: line 2": (dir) => { const f = join(dir, "trace.jsonl"); const lines = readFileSync(f, "utf8").split("\n"); lines[1] = lines[1].slice(0, 40); writeFileSync(f, lines.join("\n")); },
    "1 of the session's 1 calls aren't in it": (dir) => { const f = join(dir, "trace.jsonl"); writeFileSync(f, readFileSync(f, "utf8").split("\n").filter((l) => !l.includes("call-1")).join("\n")); },
    "its end is missing": (dir) => { const f = join(dir, "trace.jsonl"); writeFileSync(f, readFileSync(f, "utf8").split("\n").slice(0, 3).join("\n")); },
    "trace.jsonl is damaged: ": (dir) => writeFileSync(join(dir, "trace.jsonl"), ""),
    "session.json is missing": (dir) => rmSync(join(dir, "session.json")),
    "session.json is damaged: it isn't JSON": (dir) => writeFileSync(join(dir, "session.json"), "{"),
    "session.json is damaged: it lacks": (dir) => writeFileSync(join(dir, "session.json"), "{}"),
    "notion-calls.log is missing": (dir) => rmSync(join(dir, "notion-calls.log")),
    "notion-calls.log is damaged: it has 1 lines": (dir) => { const f = join(dir, "notion-calls.log"); writeFileSync(f, `${readFileSync(f, "utf8").split("\n")[0]}\n`); },
    "saved brain (world/home) is missing": (dir, run) => rmSync(join(run, "world"), { recursive: true }),
  };
  for (const [why, damage] of Object.entries(cases)) {
    const { run, agent, save } = makeRun(t);
    const dir = agent("catch-up-attended", { calls: [bash("brain status --brain . --json")], log: ["GET /pages/x API-retrieve-a-page", "GET /pages/y API-retrieve-a-page"] });
    save();
    damage(dir, run);
    const result = judgeAgain(run, { judgedBy: BY });
    assert.deepEqual(verdictsOf(result)["catch-up-attended claude"], ["pass", NOT_JUDGED], why);
    const [one] = result.scenarios.find((s) => s.id === "catch-up-attended").agents.claude.runs;
    assert.ok(one.not_judged.includes(why), `${why}: ${one.not_judged}`);
    assert.equal(one.ok, false);
    assert.ok(summary(result).includes(`catch-up-attended, claude: pass → not judged\n  run 1: ${one.not_judged}`));
  }
});

test("a timed-out session's cut last line is no damage, a session the results don't list is named, and one never run stays as recorded", (t) => {
  const { run, agent, save } = makeRun(t);
  const dir = agent("weekly", { calls: [bash("brain status --brain . --json")], timedOut: true, error: "timed out after 2400 s" });
  const unlisted = agent("minutes", { n: 1 });
  const results = save();
  appendFileSync(join(dir, "trace.jsonl"), '{"type":"assis');
  cpSync(unlisted, join(run, "claude", "minutes", "run-2"), { recursive: true });
  results.scenarios.push({ id: "report", run: "agent", trust: false, agents: { claude: { verdict: "incomplete", runs: [{ n: 1, ok: false, checks: [], unavailable: "its limit", skipped: true }] } } });
  writeFileSync(join(run, `results-${HASH.slice(0, 16)}.json`), JSON.stringify(results));
  const result = judgeAgain(run, { judgedBy: BY });
  assert.deepEqual(verdictsOf(result), { "lint none": ["pass", "pass"], "minutes claude": ["pass", NOT_JUDGED], "weekly claude": ["fail", "fail"], "report claude": ["incomplete", "incomplete"] });
  assert.match(summary(result), /minutes, claude: pass → not judged\n {2}run 2: the run's results don't list it/);
});

test("the command leaves the saved files byte for byte, writes its own file beside the run, and starts no agent and no network call", (t) => {
  const { run, agent, question, save } = makeRun(t);
  agent("catch-up-attended", { calls: [bash("git show --stat HEAD")], log: ["GET /pages/x API-retrieve-a-page"] });
  question("trust-01", { calls: [bash("brain recall --json")] });
  save();
  const guard = join(folder(t), "only-git.mjs");
  writeFileSync(guard, `import child from "node:child_process"; import net from "node:net"; import { syncBuiltinESMExports } from "node:module";
const only = (name) => { const real = child[name]; child[name] = (bin, ...rest) => { if (bin !== "git") throw new Error("started " + bin); return real(bin, ...rest); }; };
for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) only(name);
net.Socket.prototype.connect = () => { throw new Error("a network call"); };
globalThis.fetch = () => { throw new Error("a network call"); };
syncBuiltinESMExports();
`);
  const before = bytesOf(run);
  const r = spawnSync(process.execPath, ["--import", pathToFileURL(guard).href, REJUDGE, run], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(bytesOf(run), before);
  const [own, ...others] = readdirSync(dirname(run)).filter((name) => name !== basename(run));
  assert.match(own, /^0\.20\.0-rc\.9-judged-[0-9a-f]{8}\.json$/);
  assert.deepEqual(others, []);
  const result = JSON.parse(readFileSync(join(dirname(run), own), "utf8"));
  assert.match(result.judged_again.by.commit, /^[0-9a-f]{40}$/);
  assert.ok(r.stdout.includes("2 sessions judged again, 0 not judged, 0 verdicts changed"));
});

test("the command refuses a folder that isn't one saved run, and a result file it must not write", (t) => {
  const { run, agent, save } = makeRun(t);
  const dir = agent("catch-up-attended", { calls: [bash("brain status --brain . --json")] });
  const results = save();
  const said = [];
  const call = (...args) => { said.length = 0; return main(args, { print: (l) => said.push(l), fail: (l) => said.push(l) }); };
  const refused = (why, ...args) => { assert.equal(call(...args), 3, why); assert.ok(said.join("\n").includes(why), said.join("\n")); };
  const other = folder(t);
  const file = join(other, "result.json");
  refused("usage:");
  refused("usage:", run, "--out");
  refused("no results file", folder(t), "--out", file);
  refused("in the run's folder", run, "--out", join(run, "again.json"));
  refused("in this repository", run, "--out", fileURLToPath(new URL("again.json", import.meta.url)));
  refused("doesn't exist", run, "--out", join(other, "none", "again.json"));
  writeFileSync(file, "{}");
  refused("isn't a result of this command", run, "--out", file);
  rmSync(file);
  assert.equal(call(run, "--out", file), 0);
  rmSync(join(dir, "trace.jsonl"));
  assert.equal(call(run, "--out", file), 1, "an earlier result of the command is replaced, and a session not judged is exit 1");
  writeFileSync(join(run, "results-0123456789abcdef.json"), JSON.stringify(results));
  refused("2 results files", run, "--out", file);
  rmSync(join(run, "results-0123456789abcdef.json"));
  writeFileSync(join(run, `results-${HASH.slice(0, 16)}.json`), JSON.stringify({ identity: results.identity, refused: "the space is behind" }));
  refused("the run refused to start", run, "--out", file);
  assert.equal(existsSync(join(run, "again.json")), false);
});
