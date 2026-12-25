import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { CORE } from "../eval/e2e/lib/core.mjs";
import { packageHash } from "../eval/e2e/lib/verdict.mjs";
import { candidateAt, checkOf, judgeCore, verdictGate } from "../scripts/release-verdict.mjs";
import { test, temporaryRoot, runAsync, command } from "./scripts-helpers.mjs";
import { skillsRelease } from "./skills-release-fixture.mjs";

const HASH = "a".repeat(64);
const OTHER = "b".repeat(64);
const SESSIONS = [{ scenario: "trust-one", agent: "claude" }, { scenario: "weekly", agent: "claude" }, { scenario: "pull", agent: "claude" }];
const pass = (extra = {}) => ({ verdict: "pass", runs: [{ n: 1, ok: true, checks: [{ ok: true }], warnings: [], private_text: [], problems: [], ...extra }] });
const failed = (extra = {}) => ({ verdict: "fail", runs: [{ n: 1, ok: false, checks: [{ ok: false }], warnings: [], private_text: [], problems: [], ...extra }] });
const incomplete = { verdict: "incomplete", rule: "incomplete: environment", runs: [{ n: 1, ok: false, environment: "not run: the limit" }] };
const read = { command: "Bash: git diff", paths: [""], reason: "shell: git" };

function coreRecord({ version = "0.23.0-rc.1", hash = HASH, sessions = SESSIONS, change = {}, edit = () => {}, judged = null } = {}) {
  const results = {
    ...(judged ? { judged_again: { run: "/none", results: `results-${hash.slice(0, 16)}.json`, by: { commit: "c".repeat(40), changed: false }, ...judged } } : {}),
    identity: { package: { version, hash } }, plan: { name: "core" }, whole: false,
    scenarios: sessions.map(({ scenario, agent }) => ({ id: scenario, run: "agent", agents: { [agent]: change[scenario] ?? pass() } })),
  };
  edit(results);
  const own = `results-${hash.slice(0, 16)}.json`;
  return judged ? { file: "judged.json", hashIn: own, results } : { file: own, results };
}
const judge = (records, more = {}) => {
  const last = records.at(-1).results.identity.package;
  return judgeCore({ records, version: "0.23.0", candidate: last.version, hash: last.hash, sessions: SESSIONS, ...more });
};

test("a core live test whose every session passed releases, and the commit names the record (0180 §4)", () => {
  assert.deepEqual(judge([coreRecord()]), { problems: [], lines: [`End-to-end verdict: the core live test, results-${HASH.slice(0, 16)}.json (0.23.0-rc.1)`], warnings: [] });
});

test("a listed session that failed, didn't finish or didn't run stops the release and is named", () => {
  const record = coreRecord({ sessions: SESSIONS.slice(0, 2), change: { "trust-one": failed(), weekly: incomplete } });
  assert.deepEqual(judge([record]).problems, ["trust-one, claude: failed on 0.23.0-rc.1", "weekly, claude: incomplete (incomplete: environment) on 0.23.0-rc.1", "pull, claude: not run"]);
  const cut = coreRecord({ edit: (r) => { Object.assign(r.scenarios[2], { not_run: "the 120-minute limit was reached", agents: {} }); } });
  assert.deepEqual(judge([cut]).problems, ["pull, claude: not run (the 120-minute limit was reached) on 0.23.0-rc.1"]);
});

test("a later candidate's part answers for the sessions it ran, and only for them", () => {
  const first = coreRecord({ hash: OTHER, change: { weekly: failed() } });
  const part = coreRecord({ version: "0.23.0-rc.2", sessions: [SESSIONS[1]] });
  assert.deepEqual(judge([part, first], { candidate: "0.23.0-rc.2", hash: HASH }).problems, [], "in the candidates' order, whatever the order given");
  assert.deepEqual(judge([first]).problems, ["weekly, claude: failed on 0.23.0-rc.1"]);
  assert.deepEqual(judge([part]).problems, ["trust-one, claude: not run", "pull, claude: not run"]);
  const again = coreRecord({ version: "0.23.0-rc.2", change: { "trust-one": failed() } });
  assert.deepEqual(judge([first, again]).problems, ["trust-one, claude: failed on 0.23.0-rc.2"], "an earlier pass doesn't stand once the session ran again");
  const cut = coreRecord({ version: "0.23.0-rc.2", sessions: SESSIONS.slice(1), edit: (r) => { Object.assign(r.scenarios[1], { not_run: "the limit", agents: {} }); } });
  assert.deepEqual(judge([first, cut]).problems, ["pull, claude: not run (the limit) on 0.23.0-rc.2"], "a session the later candidate didn't reach isn't answered by the earlier one");
});

test("warnings stop nothing and are named; private text shown or an isolation problem stops the release, with a reading too (0180 §6)", () => {
  const warned = judge([coreRecord({ change: { weekly: pass({ warnings: [read] }) } })]);
  assert.deepEqual([warned.problems, warned.warnings], [[], ["commands that could read notes outside the CLI, in weekly/claude: listed in the results, and they stop nothing (0180 §6)"]]);
  const readings = [{ scenario: "weekly", agent: "claude", record: "FINDINGS" }];
  for (const extra of [{ warnings: [read], private_text: [{ says: "the excluded downtime penalty", where: "a command's output" }] }, { problems: ["MCP servers loaded"] }]) {
    const record = coreRecord({ change: { weekly: failed(extra) } });
    assert.deepEqual(judge([record]).problems, ["weekly, claude: failed on 0.23.0-rc.1"]);
    assert.deepEqual(judge([record], { readings }).problems, ["weekly, claude: failed on 0.23.0-rc.1; --reading refused: private text shown or an isolation failure is never released on a reading (0083 §1.4, 0180 §6)"]);
  }
});

test("a record from before 0180 is judged again first, and the judged file is read as the run's record", () => {
  const old = coreRecord({ change: { weekly: { verdict: "fail", runs: [{ n: 1, ok: false, checks: [{ ok: true }], violations: [read], problems: [] }] } } });
  const file = `results-${HASH.slice(0, 16)}.json`;
  assert.deepEqual(judge([old]).problems, [`${file} was recorded when a brain-file read still failed a session: judge the saved run again with eval/e2e/rejudge.mjs and give the file it writes`, "weekly, claude: fail, by the rule before 0180 §6 on 0.23.0-rc.1"]);
  assert.match(judge([old], { readings: [{ scenario: "weekly", agent: null, record: "r" }] }).problems[1], /--reading refused: it doesn't say whether private text was shown/);
  assert.deepEqual(judge([coreRecord({ judged: {}, change: { weekly: pass({ warnings: [read] }) } })]).problems, []);
  assert.deepEqual(judge([coreRecord({ judged: { by: { commit: "c", changed: true } } })]).problems, ["judged.json was judged with uncommitted changes in eval/: judge the run again from a commit"]);
  const other = coreRecord({ judged: {}, change: { weekly: pass({ needs_rerun: true }) } });
  assert.deepEqual(judge([other]).problems, ["weekly, claude: passes only because a check changed after the run, so it runs again (0083) on 0.23.0-rc.1"]);
  assert.deepEqual(judge([other], { readings: [{ scenario: "weekly", agent: null, record: "FINDINGS; fix CC-710" }] }).lines[1], "Reviewed reading (0083): weekly (claude): FINDINGS; fix CC-710");
});

test("a record of another package, candidate, release or plan, a refused, stopped or planted-break run stops the release", () => {
  const file = `results-${HASH.slice(0, 16)}.json`;
  assert.deepEqual(judge([coreRecord()], { hash: OTHER }).problems, [`${file}'s package hash ${HASH} is not 0.23.0-rc.1's on npm, ${OTHER}`]);
  assert.deepEqual(judge([coreRecord()], { candidate: "0.23.0-rc.2" }).problems, [`${file} is the run of 0.23.0-rc.1; HEAD is the candidate 0.23.0-rc.2`]);
  for (const [edit, message] of [
    [(r) => { r.identity.package.version = "0.22.0-rc.3"; }, /is the run of 0\.22\.0-rc\.3, not a candidate of 0\.23\.0/],
    [(r) => { r.identity.package.hash = OTHER; }, /does not carry its package's hash/],
    [(r) => { r.plan.name = "once-rerun"; r.whole = true; }, /is not a core live test's record \(plan once-rerun\)/],
    [(r) => { r.plan.name = "short"; }, /is not a core live test's record \(plan short\)/],
    [(r) => { r.refused = "refused: no space"; }, /is a refused run: refused: no space/],
    [(r) => { r.aborted = "the run stopped: Notion"; }, /stopped: the run stopped: Notion/],
    [(r) => { r.break = {}; }, /is a planted-break run/],
  ]) assert.match(judge([coreRecord({ edit })]).problems.join("\n"), message);
});

test("a reviewed reading named on the command line releases a failed session, and one that names nothing is refused (0142 §4.2)", () => {
  const record = coreRecord({ change: { "trust-one": failed(), weekly: incomplete } });
  const readings = [{ scenario: "trust-one", agent: "claude", record: "FINDINGS; scorer fix CC-710" }, { scenario: "weekly", agent: null, record: "r" }, { scenario: "pull", agent: null, record: "r" }];
  const { problems, lines } = judge([record], { readings });
  assert.equal(lines[1], "Reviewed reading (0083): trust-one (claude): FINDINGS; scorer fix CC-710");
  assert.deepEqual(problems, ["weekly, claude: incomplete (incomplete: environment) on 0.23.0-rc.1; --reading refused: the verdict is incomplete, not a failure a scorer misread", "--reading pull names no verdict that stops the release"]);
});

test("0.23.0 and 0.24.0 take the core live test's record, its folder or its judged file, and no other file (0180 §4)", () => {
  assert.deepEqual([checkOf("0.23.0"), checkOf("0.24.0"), checkOf("0.23.0-rc.1"), checkOf("0.22.0"), checkOf("0.23.1")].map((c) => c.kind), ["core", "core", "candidate", "before", "unknown"]);
  const root = temporaryRoot();
  try {
    const { file, results } = coreRecord();
    writeFileSync(join(root, file), JSON.stringify(results));
    writeFileSync(join(root, "a-run-judged-cccccccc.json"), JSON.stringify(coreRecord({ judged: { run: root } }).results));
    writeFileSync(join(root, "short-check-0123456789abcdef.json"), JSON.stringify(results));
    writeFileSync(join(root, "broken.json"), "{");
    const gate = (path) => verdictGate({ version: "0.23.0", paths: [path], readingTexts: [], tags: "v0.23.0-rc.1", hashOf: () => ({ hash: HASH }), sessions: SESSIONS }).problems;
    for (const path of [root, join(root, file), join(root, "a-run-judged-cccccccc.json")]) assert.deepEqual(gate(path), [], path);
    assert.match(gate(join(root, "short-check-0123456789abcdef.json")).join(), /is not the core live test's results-<hash>\.json/);
    assert.match(gate(join(root, "broken.json")).join(), /is not JSON/);
    assert.match(gate(join(root, "nothing.json")).join(), /no end-to-end results at/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a candidate is cut without a verdict, and a release without one, or from a commit no candidate has, is refused", () => {
  const gate = (version, more = {}) => verdictGate({ version, paths: [], readingTexts: [], tags: "", hashOf: () => assert.fail("no hash is read"), ...more });
  assert.deepEqual(gate("0.23.0-rc.1"), { problems: [], lines: [], warnings: [] });
  assert.deepEqual(gate("0.23.0-rc.1", { readingTexts: ["weekly=x"] }).warnings, ["0.23.0-rc.1 is not checked against an end-to-end verdict: --results and --reading are ignored"]);
  assert.deepEqual(gate("0.23.0").problems, ["0.23.0's check is the core live test: give its record with --results (docs/releasing.md, step 5)"]);
  assert.deepEqual(gate("0.23.0", { paths: ["/nowhere"] }).problems, ["HEAD is no candidate of 0.23.0: cut one (step 2), run its check, then release from its commit"]);
  assert.deepEqual(gate("0.23.0", { readingTexts: ["no-equals"] }).problems[0], "--reading takes <scenario>[/<agent>]=<where the reading is recorded>: no-equals");
  assert.match(gate("0.23.1").warnings[0], /knows no end-to-end check for 0\.23\.1/);
  assert.equal(candidateAt("v0.22.0\nv0.23.0-rc.1\nv0.23.0-rc.10\nv0.23.0-rc.2\n", "0.23.0"), "0.23.0-rc.10");
});

function candidateTarball(root, version) {
  const dir = join(root, "tarball", "package");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), `{"name":"fixture","version":"${version}"}\n`);
  const file = join(root, "candidate.tgz");
  execFileSync("tar", ["-czf", file, "-C", join(root, "tarball"), "package"]);
  return { file, hash: packageHash(file) };
}

function realRecord(root, version, hash, edit = () => {}) {
  const record = coreRecord({ version, hash, sessions: CORE.sessions, edit });
  const out = join(root, "run");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, record.file), JSON.stringify(record.results));
  return out;
}

const packNpm = (tarball, log) => (published) => `printf '%s\\n' "$*" >> '${log}'; case "$1" in whoami) printf tester ;; owner) printf "tester <t@example.test>\\n" ;; view) [ -f '${published}' ] && printf 0.23.0 || exit 1 ;; publish) touch '${published}' ;; pack) cp '${tarball}' "$4/fixture-0.23.0-rc.2.tgz"; printf 'fixture-0.23.0-rc.2.tgz\\n' ;; esac`;

test("release.mjs 0.23.0 reads the candidate's package from npm and the run's record, and writes the verdict and the reading into the release commit", async (t) => {
  const work = temporaryRoot();
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const tarball = candidateTarball(`${work}-pkg`, "0.23.0-rc.2");
  t.after(() => rmSync(`${work}-pkg`, { recursive: true, force: true }));
  const log = join(`${work}-pkg`, "npm.log");
  const { root, env } = skillsRelease(t, { npm: packNpm(tarball.file, log) });
  writeFileSync(join(root, "CHANGELOG.md"), "# Changelog\n");
  writeFileSync(join(root, "build/TASKS.md"), "### CX-1 · One · `done` (#1)\n**Release:** 0.23.0\n**Changelog:** One\n");
  command(root, ["commit", "-am", "0.23.0-rc.2"]);
  command(root, ["tag", "-a", "v0.23.0-rc.2", "-m", "0.23.0-rc.2"]);
  command(root, ["push", "origin", "main"]);
  const trust = "trust-publish-ask";
  const out = realRecord(`${root}-pkg`, "0.23.0-rc.2", tarball.hash, (r) => { r.scenarios.find((s) => s.id === trust).agents.claude = failed(); });

  const refused = await runAsync("release.mjs", ["0.23.0", "--dry-run"], { root, env });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /0\.23\.0's check is the core live test: give its record with --results/);

  const failing = await runAsync("release.mjs", ["0.23.0", "--dry-run", "--results", out], { root, env });
  assert.equal(failing.status, 1);
  assert.match(failing.stderr, new RegExp(`${trust}, claude: failed`));

  const reading = `${trust}/claude=0.23.0-rc.2 FINDINGS, scorer fix CC-710`;
  const result = await runAsync("release.mjs", ["0.23.0", "--results", out, "--reading", reading], { root, env });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(command(root, ["log", "-1", "--format=%B"]).trim(), `0.23.0\n\nEnd-to-end verdict: the core live test, results-${tarball.hash.slice(0, 16)}.json (0.23.0-rc.2)\nReviewed reading (0083): ${trust} (claude): 0.23.0-rc.2 FINDINGS, scorer fix CC-710`);
});
