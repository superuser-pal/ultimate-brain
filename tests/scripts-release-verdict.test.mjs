import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { agentsFor, atLeast, packageHash } from "../eval/e2e/lib/verdict.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { candidateAt, checkOf, judgeShort, judgeWhole, verdictGate } from "../scripts/release-verdict.mjs";
import { test, temporaryRoot, runAsync, command } from "./scripts-helpers.mjs";
import { skillsRelease } from "./skills-release-fixture.mjs";

const HASH = "a".repeat(64);
const OTHER = "b".repeat(64);
const ALL = [
  { id: "lint", run: "none" },
  { id: "trust-one", run: "agent", trust: true },
  { id: "weekly", run: "agent" },
  { id: "only-claude", run: "agent", agents: ["claude"] },
  { id: "new-here", run: "agent", since: "0.23.0" },
  { id: "spanish", run: "agent", since: "0.24.0" },
  { id: "later", run: "agent", since: "0.25.0" },
  { id: "setup-copy", run: "agent", setupCopy: true },
  { id: "listed-only", run: "agent", blockingSince: "0.26.0" },
];
const pass = () => ({ verdict: "pass", runs: [{ ok: true, checks: [{ ok: true }] }] });
const failed = (extra = {}) => ({ verdict: "fail", runs: [{ ok: false, checks: [{ ok: false }], ...extra }] });

function wholeRecord({ version = "0.23.0-rc.2", hash = HASH, edit = () => {}, all = ALL, release = "0.23.0" } = {}) {
  const results = {
    identity: { package: { version, hash } }, plan: { name: "once-rerun" }, whole: true,
    scenarios: all.map((s) => {
      if (s.since && !atLeast(release, s.since)) return { id: s.id, skipped: `added in ${s.since}`, agents: {} };
      if (s.setupCopy) return { id: s.id, skipped: "runs only when the release changes setup", agents: {} };
      const agents = s.run === "none" ? ["none"] : agentsFor(s, ["claude", "codex"]);
      return { id: s.id, run: s.run, agents: Object.fromEntries(agents.map((a) => [a, pass()])) };
    }),
  };
  edit(results);
  return { file: `results-${hash.slice(0, 16)}.json`, results };
}

const at = (record, id) => record.results.scenarios.find((s) => s.id === id);
const judge = (record, more = {}) => judgeWhole({ record, version: "0.23.0", candidate: "0.23.0-rc.2", hash: HASH, all: ALL, ...more });

test("a whole run where every scenario passed in both agents releases, and the commit names the record (CC-519)", () => {
  const { problems, lines } = judge(wholeRecord());
  assert.deepEqual(problems, []);
  assert.deepEqual(lines, [`End-to-end verdict: results-${HASH.slice(0, 16)}.json, 0.23.0-rc.2`]);
});

test("one failed scenario stops the release and is named", () => {
  const record = wholeRecord({ edit: (r) => { r.scenarios.find((s) => s.id === "weekly").agents.codex = failed(); } });
  assert.deepEqual(judge(record).problems, ["weekly, codex: failed"]);
});

test("a scenario missing for one agent, or missing from the record, stops the release", () => {
  const record = wholeRecord({ edit: (r) => { delete r.scenarios.find((s) => s.id === "trust-one").agents.codex; r.scenarios = r.scenarios.filter((s) => s.id !== "new-here"); } });
  assert.deepEqual(judge(record).problems, ["trust-one, codex: no verdict", "new-here: no verdict"]);
});

test("an unfinished or unrun scenario stops the release, a skip that isn't conditional too", () => {
  const record = wholeRecord({ edit: (r) => {
    r.scenarios.find((s) => s.id === "weekly").agents.claude = { verdict: "incomplete", rule: "not rerun on this candidate, though named or failed", runs: [] };
    Object.assign(r.scenarios.find((s) => s.id === "only-claude"), { skipped: "runs only in claude", agents: {} });
  } });
  assert.deepEqual(judge(record).problems, ["weekly, claude: incomplete (not rerun on this candidate, though named or failed)", "only-claude: skipped (runs only in claude)"]);
});

test("a scenario added after the version, a conditional skip and one reported until a later release need no verdict", () => {
  const record = wholeRecord({ edit: (r) => { r.scenarios.find((s) => s.id === "listed-only").agents.claude = failed(); } });
  assert.deepEqual(judge(record).problems, []);
});

test("a record of another package, or of another candidate, stops the release", () => {
  assert.deepEqual(judge(wholeRecord({ hash: OTHER })).problems, [`results-${OTHER.slice(0, 16)}.json's package hash ${OTHER} is not 0.23.0-rc.2's on npm, ${HASH}`]);
  assert.deepEqual(judge(wholeRecord({ version: "0.23.0-rc.1" })).problems, [`results-${HASH.slice(0, 16)}.json is the run of 0.23.0-rc.1; HEAD is the candidate 0.23.0-rc.2`]);
  assert.match(judge(wholeRecord({ version: "0.22.0-rc.3" })).problems.join("\n"), /is the run of 0\.22\.0-rc\.3, not a candidate of 0\.23\.0/);
});

test("a part of a run, a refused or stopped run and a short check are no whole run's record", () => {
  for (const [edit, message] of [
    [(r) => { r.whole = false; }, /is not a whole run's record \(whole: false/],
    [(r) => { r.refused = "refused: no space"; }, /is a refused run: refused: no space/],
    [(r) => { r.aborted = "the run stopped: Notion"; }, /stopped: the run stopped: Notion/],
    [(r) => { r.plan.name = "short"; r.short = { stops: [] }; delete r.whole; }, /is not a whole run's record/],
  ]) assert.match(judge(wholeRecord({ edit })).problems.join("\n"), message);
});

const carried = (from) => ({ verdict: "pass", carried_from: from, runs: [] });
const after = (r) => { r.after = { version: "0.23.0-rc.1", hash: OTHER, results: `results-${OTHER.slice(0, 16)}.json` }; r.touched = { "CC-701": ["weekly"] }; };

test("a pass carried from an earlier candidate of the release counts, as 0135 allows", () => {
  const record = wholeRecord({ edit: (r) => { after(r); at({ results: r }, "trust-one").agents.codex = carried({ version: "0.23.0-rc.1", hash: OTHER }); } });
  assert.deepEqual(judge(record).problems, []);
});

test("a carried pass 0135 doesn't allow stops the release", () => {
  const record = wholeRecord({ edit: (r) => {
    after(r);
    at({ results: r }, "weekly").agents.claude = carried({ version: "0.23.0-rc.1", hash: OTHER });
    at({ results: r }, "lint").agents.none = carried({ version: "0.23.0-rc.1", hash: OTHER });
    at({ results: r }, "trust-one").agents.claude = carried({ version: "0.22.0-rc.4", hash: OTHER });
    at({ results: r }, "new-here").agents.codex = carried({ version: "0.23.0-rc.3", hash: OTHER });
  } });
  assert.deepEqual(judge(record).problems, [
    "lint, none: carried from 0.23.0-rc.1, but a scenario without a model runs on every new candidate (0135 §2)",
    "trust-one, claude: carried from 0.22.0-rc.4, not an earlier candidate of 0.23.0",
    "weekly, claude: carried from 0.23.0-rc.1, but CC-701 touches it since (0135 §3)",
    "new-here, codex: carried from 0.23.0-rc.3, not an earlier candidate of 0.23.0",
  ]);
  const noAfter = wholeRecord({ edit: (r) => { at({ results: r }, "weekly").agents.claude = carried({ version: "0.23.0-rc.1", hash: OTHER }); } });
  assert.deepEqual(judge(noAfter).problems, ["weekly, claude: carried from 0.23.0-rc.1 in a record that follows no candidate"]);
});

test("a rerun of the same candidate carries its own no-model verdicts (0135 §5)", () => {
  const record = wholeRecord({ edit: (r) => { r.after = { version: "0.23.0-rc.2", hash: HASH, results: "x" }; r.touched = {}; at({ results: r }, "lint").agents.none = carried({ version: "0.23.0-rc.2", hash: HASH }); } });
  assert.deepEqual(judge(record).problems, []);
});

test("a reviewed reading named on the command line releases a failed verdict and is written for the commit (0142 §4.2)", () => {
  const record = wholeRecord({ edit: (r) => { at({ results: r }, "trust-one").agents.claude = failed(); } });
  const readings = [{ scenario: "trust-one", agent: "claude", record: "0.23.0-rc.2 FINDINGS; scorer fix CC-710" }];
  const { problems, lines } = judge(record, { readings });
  assert.deepEqual(problems, []);
  assert.equal(lines[1], "Reviewed reading (0083): trust-one (claude): 0.23.0-rc.2 FINDINGS; scorer fix CC-710");
});

test("a reading never releases an isolation failure, an unrun scenario or a carried verdict, and one that names nothing is refused", () => {
  const record = wholeRecord({ edit: (r) => {
    at({ results: r }, "trust-one").agents.claude = failed({ problems: ["read outside the brain"] });
    at({ results: r }, "weekly").agents.codex = { verdict: "incomplete", rule: "incomplete: agent unavailable", runs: [] };
  } });
  const readings = [{ scenario: "trust-one", agent: null, record: "r" }, { scenario: "weekly", agent: "codex", record: "r" }, { scenario: "lint", agent: null, record: "r" }];
  assert.deepEqual(judge(record, { readings }).problems, [
    "trust-one, claude: failed; --reading refused: a no-file-read or isolation failure is never released on a reading (0083 §1.4)",
    "weekly, codex: incomplete (incomplete: agent unavailable); --reading refused: the verdict is incomplete, not a failure a scorer misread",
    "--reading lint names no verdict that stops the release",
  ]);
});

function shortRecord({ version = "0.24.0-rc.1", hash = HASH, part = false, stops = [], only = null } = {}) {
  const wanted = ALL.filter((s) => (!s.since || atLeast("0.24.0", s.since)) && !s.setupCopy && (!only || only.includes(s.id)));
  return {
    file: `short-check-${hash.slice(0, 16)}.json`,
    results: {
      identity: { package: { version, hash } }, plan: { name: "short" },
      scenarios: wanted.map((s) => ({ id: s.id, agents: s.run === "none" ? { none: pass() } : agentsFor(s, ["claude"]).length ? { claude: pass() } : {} })),
      short: { part, left_out: [], stops, list: [] },
    },
  };
}
const judgeS = (records, more = {}) => judgeShort({ records, version: "0.24.0", candidate: records.at(-1).results.identity.package.version, hash: records.at(-1).results.identity.package.hash, all: ALL, ...more });

test("0.24.0's short check releases when nothing stops it on the latest candidate each scenario ran on", () => {
  const first = shortRecord({ hash: OTHER, stops: [{ scenario: "spanish", agent: "claude", why: ["a trust scenario failed"], read: "x" }] });
  const part = shortRecord({ version: "0.24.0-rc.2", part: true, only: ["lint", "spanish"] });
  assert.deepEqual(judgeS([first, part]).problems, []);
  assert.deepEqual(judgeS([first]).problems, ["spanish, claude: stops the release on 0.24.0-rc.1: a trust scenario failed"]);
  assert.deepEqual(judgeS([part]).problems.slice(0, 1), ["no whole short check among the records: give the first candidate's short-check-<hash>.json, then each part after it"]);
});

test("the release's check decides which record it takes, and it never takes the one for the other (0144 §4)", () => {
  assert.deepEqual([checkOf("0.23.0"), checkOf("0.24.0"), checkOf("0.23.0-rc.1"), checkOf("0.22.0"), checkOf("0.23.1")].map((c) => c.kind), ["whole", "short", "candidate", "before", "unknown"]);
  const root = temporaryRoot();
  try {
    const whole = wholeRecord({ release: "0.24.0", version: "0.24.0-rc.1" });
    const short = shortRecord({ version: "0.23.0-rc.2" });
    writeFileSync(join(root, whole.file), JSON.stringify(whole.results));
    writeFileSync(join(root, short.file), JSON.stringify(short.results));
    const gate = (version, file, tags) => verdictGate({ version, paths: [join(root, file)], readingTexts: [], tags, hashOf: () => ({ hash: HASH }), all: ALL });
    assert.match(gate("0.24.0", whole.file, "v0.24.0-rc.1").problems.join(), /is the whole run's results-<hash>\.json, and this release's check is the short check's short-check-<hash>\.json: one is never read as the other/);
    assert.match(gate("0.23.0", short.file, "v0.23.0-rc.2").problems.join(), /is the short check's short-check-<hash>\.json, and this release's check is the whole run's results-<hash>\.json/);
    assert.deepEqual(gate("0.24.0", short.file, "v0.24.0-rc.1").problems, [`short-check-${HASH.slice(0, 16)}.json is the run of 0.23.0-rc.2, not a candidate of 0.24.0`, `short-check-${HASH.slice(0, 16)}.json is the run of 0.23.0-rc.2; HEAD is the candidate 0.24.0-rc.1`]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a candidate is cut without a verdict, and a release without one, or from a commit no candidate has, is refused", () => {
  const gate = (version, more = {}) => verdictGate({ version, paths: [], readingTexts: [], tags: "", hashOf: () => assert.fail("no hash is read"), all: ALL, ...more });
  assert.deepEqual(gate("0.23.0-rc.1"), { problems: [], lines: [], warnings: [] });
  assert.deepEqual(gate("0.23.0-rc.1", { readingTexts: ["lint=x"] }).warnings, ["0.23.0-rc.1 is not checked against an end-to-end verdict: --results and --reading are ignored"]);
  assert.deepEqual(gate("0.23.0").problems, ["0.23.0's check is the whole end-to-end run: give its record with --results (docs/releasing.md, step 5)"]);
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
  const record = wholeRecord({ version, hash, all: scenarios(), edit });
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
  const trust = scenarios().find((s) => s.trust && !s.agents).id;
  const out = realRecord(`${root}-pkg`, "0.23.0-rc.2", tarball.hash, (r) => { r.scenarios.find((s) => s.id === trust).agents.codex = failed(); });

  const refused = await runAsync("release.mjs", ["0.23.0", "--dry-run"], { root, env });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /0\.23\.0's check is the whole end-to-end run: give its record with --results/);

  const failing = await runAsync("release.mjs", ["0.23.0", "--dry-run", "--results", out], { root, env });
  assert.equal(failing.status, 1);
  assert.match(failing.stderr, new RegExp(`${trust}, codex: failed`));

  const reading = `${trust}/codex=0.23.0-rc.2 FINDINGS, scorer fix CC-710`;
  const result = await runAsync("release.mjs", ["0.23.0", "--results", out, "--reading", reading], { root, env });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(command(root, ["log", "-1", "--format=%B"]).trim(), `0.23.0\n\nEnd-to-end verdict: results-${tarball.hash.slice(0, 16)}.json, 0.23.0-rc.2\nReviewed reading (0083): ${trust} (codex): 0.23.0-rc.2 FINDINGS, scorer fix CC-710`);
});
