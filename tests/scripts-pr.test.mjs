import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "yaml";

import { MACOS_CI_JOB, REQUIRED_CI_JOBS, sharedDecisionNumberProblem } from "../scripts/common.mjs";
import { PLANNING_FILES } from "../scripts/passed-suite.mjs";
import { test, temporaryRoot, run, fakeCommands, taskRows, mergeReviewPath, claudeTask, prFormatPath, historyFormatPath, mergeabilityPath, guardRepo, guardPath, mergeReadyPath, ownRowPath } from "./scripts-helpers.mjs";

const MACOS_SUITE_JOBS = ["test-macos-part", "test-macos-package"];
const SUITE_JOBS = ["test-part", "test-package", "test-windows-part", "test-windows-package", ...MACOS_SUITE_JOBS];

test("merge dry-run requires a green, mergeable PR and does not merge it", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = fakeCommands(root, {
    gh: `case "$1 $2" in
      "pr view") printf '%s' '{"headRefName":"codex/CX-1-one","headRefOid":"abcdef0","title":"CX-1: One","body":"- [x] checked","mergeable":"MERGEABLE","state":"OPEN"}' ;;
      "repo view") printf owner/repo ;;
      "api repos/owner/repo/commits/abcdef0/check-runs") printf 'test\\tcompleted\\tsuccess\\ntest-windows\\tcompleted\\tsuccess\\ntest-macos\\tcompleted\\tsuccess\\n' ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=abcdef0") printf '%s' '${taskRows("### CX-1 · One · `done` (#12)\n**Release:** 0.4.0\n**Changelog:** One\n")}' ;;
      "api repos/owner/repo/pulls/12/reviews") printf '%s' '[[{"user":{"login":"owner"},"body":"Review (Claude Code): pass at abcdef0"}]]' ;;
      "pr merge") exit 99 ;;
    esac`,
  });
  const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: path } });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Would merge #12/);
});

test("merge refuses an unchecked PR checklist", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = fakeCommands(root, {
    gh: `case "$1 $2" in
      "pr view") printf '%s' '{"headRefName":"codex/CX-1-one","headRefOid":"abcdef0","title":"CX-1: One","body":"- [ ] review","mergeable":"MERGEABLE","state":"OPEN"}' ;;
      "repo view") printf owner/repo ;;
      "api repos/owner/repo/commits/abcdef0/check-runs") printf 'test\\tcompleted\\tsuccess\\ntest-windows\\tcompleted\\tsuccess\\ntest-macos\\tcompleted\\tsuccess\\n' ;;
    esac`,
  });
  const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: path } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /checklist/);
});

test("PR format accepts its task id and rejects an unscoped branch", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = fakeCommands(root, {
    gh: `case "$1 $2" in
      "pr view") printf '%s' '{"headRefName":"codex/CX-1-one","headRefOid":"head","baseRefOid":"base","title":"CX-1: One"}' ;;
      "repo view") printf owner/repo ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=base"|"api repos/owner/repo/contents/build/TASKS.md?ref=head") printf '%s' '${taskRows("### CX-1 · One · `review`\n**Release:** 0.4.0\n**Changelog:** One\n")}' ;;
    esac`,
  });
  assert.equal(run("pr-format.mjs", ["1"], { root, env: { PATH: path } }).status, 0);
  const invalidPath = fakeCommands(root, {
    gh: `case "$1 $2" in
      "pr view") printf '%s' '{"headRefName":"feature/no-id","title":"CX-1: One"}' ;;
    esac`,
  });
  const invalid = run("pr-format.mjs", ["1"], { root, env: { PATH: invalidPath } });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /branch/);
});

test("PR format rejects a task id another open PR plans under another title, and accepts a stacked PR's same row (CC-300)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const base = "### CC-1 · Old · `done` (#1)\n**Release:** 0.4.0\n**Changelog:** Old\n";
  const head = `${base}\n### CC-2 · Plan · \`review\`\n**Release:** 0.4.0\n**Changelog:** Plan\n\n### CC-3 · Planned here · \`todo\`\n**Release:** 0.4.0\n**Changelog:** Here\n`;
  const gh = (otherRows, list = `printf '%s' '[{"number":7,"headRefOid":"head"},{"number":8,"headRefOid":"other"}]'`) => fakeCommands(root, {
    gh: `case "$1 $2" in
      "pr view") printf '%s' '{"headRefName":"claude/CC-2-plan","headRefOid":"head","baseRefOid":"base","title":"CC-2: Plan"}' ;;
      "pr list") ${list} ;;
      "repo view") printf owner/repo ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=base") printf '%s' '${taskRows(base)}' ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=head") printf '%s' '${taskRows(head)}' ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=other") printf '%s' '${taskRows(otherRows)}' ;;
    esac`,
  });
  const clash = run("pr-format.mjs", ["7"], { root, env: { PATH: gh(`${base}\n### CC-3 · Planned there · \`in progress\`\n**Release:** 0.4.0\n**Changelog:** There\n`) } });
  assert.equal(clash.status, 1);
  assert.match(clash.stderr, /PR adds task id\(s\) that open PR #8 uses for another task: CC-3\. Take free ids: node scripts\/task\.mjs next-id/);
  const stacked = run("pr-format.mjs", ["7"], { root, env: { PATH: gh(`${head.replace("Planned here · \`todo\`", "Planned here · \`in progress\`")}`) } });
  assert.equal(stacked.status, 0, stacked.stderr);
  assert.equal(run("pr-format.mjs", ["7"], { root, env: { PATH: gh(base) } }).status, 0);
  const unlisted = run("pr-format.mjs", ["7"], { root, env: { PATH: gh(base, "echo 'gh: rate limited' >&2; exit 1") } });
  assert.equal(unlisted.status, 1);
  assert.match(unlisted.stderr, /Cannot list the open PRs: gh: rate limited/);
});

test("two decisions that share a number are refused with both paths, on the tree the merge would produce (CC-580)", () => {
  const [one, two, three] = ["decisions/0001-one.md", "decisions/0002-two.md", "decisions/0003-three.md"];
  const problem = (start, main, head) => sharedDecisionNumberProblem({ start, main, head });
  const refused = (number, ...paths) => `PR merged into main has more than one decision numbered ${number} (${paths.join(", ")}): take a free number (node scripts/task.mjs next-id)`;

  assert.equal(problem([one], [one], [one, two, three]), undefined);
  assert.equal(problem([one], [one], [one, two, "decisions/0002-other.md"]), refused("0002", "decisions/0002-other.md", two));

  assert.equal(problem([one], [one, two], [one, "decisions/0002-late.md"]), refused("0002", "decisions/0002-late.md", two), "taken on main after the branch started");
  assert.equal(problem([one], [one, two], [one, three]), undefined);

  assert.equal(problem([one, two], [one, two], [one, "decisions/0002-renamed.md"]), undefined, "renamed on the branch, same number");
  assert.equal(problem([one, two], [one, "decisions/0002-renamed.md"], [one, two, three]), undefined, "renamed on main");
  assert.equal(problem([one, two], [one, two], [two, "decisions/0001-new.md"]), undefined, "deleted, and its number reused");
  assert.equal(problem([one, two], [one, two], [one, "decisions/0001-two.md"]), refused("0001", one, "decisions/0001-two.md"), "renumbered onto a taken number");

  const others = ["decisions/_template.md", "decisions/README.md", "decisions/0001-diagram.svg", "decisions/0001-notes/a.md"];
  assert.equal(problem([one], [one], [one, ...others]), undefined, "files that aren't decisions");
  assert.equal(problem([], [], [""]), undefined);

  const twice = [one, "decisions/0001-uno.md"];
  assert.equal(problem(twice, twice, [...twice, two]), undefined, "already shared on main");
  assert.equal(problem([one], twice, [one, two]), undefined, "shared on main since the branch started");
  assert.equal(problem(twice, twice, [one, two]), undefined, "the branch repairs it");
  assert.equal(problem(twice, twice, [...twice, "decisions/0001-third.md"]), refused("0001", one, "decisions/0001-third.md", "decisions/0001-uno.md"));
});

test("PR format refuses a decision number main took after the branch started, and an unreadable or cut list (CC-580)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const list = (...names) => `printf '%s\\n' ${names.map((name) => `decisions/${name}`).join(" ")}`;
  const start = list("0001-one.md", "_template.md");
  const format = ({ compare = "printf 'start\\tmainnow'", main = list("0001-one.md", "_template.md", "0002-on-main.md"), head }) => run("pr-format.mjs", ["1"], { root, env: { PATH: fakeCommands(root, {
    gh: `case "$1 $2" in
      "pr view") printf '%s' '{"headRefName":"claude/CC-1-one","headRefOid":"head","baseRefOid":"stale","title":"CC-1: One"}' ;;
      "repo view") printf owner/repo ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=stale"|"api repos/owner/repo/contents/build/TASKS.md?ref=head") printf '%s' '${taskRows(claudeTask)}' ;;
      "api repos/owner/repo/compare/main...head") ${compare} ;;
      "api repos/owner/repo/git/trees/start?recursive=1") ${start} ;;
      "api repos/owner/repo/git/trees/mainnow?recursive=1") ${main} ;;
      "api repos/owner/repo/git/trees/head?recursive=1") ${head} ;;
    esac`,
  }) } });

  const clash = format({ head: list("0001-one.md", "_template.md", "0002-on-branch.md") });
  assert.equal(clash.status, 1);
  assert.equal(clash.stderr, "PR merged into main has more than one decision numbered 0002 (decisions/0002-on-branch.md, decisions/0002-on-main.md): take a free number (node scripts/task.mjs next-id)\n");

  const free = format({ head: list("0001-one.md", "_template.md", "0003-on-branch.md") });
  assert.equal(free.status, 0, free.stderr);

  const cut = format({ head: "echo 'GitHub cut the file list short' >&2; exit 1" });
  assert.equal(cut.status, 1);
  assert.match(cut.stderr, /Cannot list decisions\/: GitHub cut the file list short/);
  const uncompared = format({ compare: "echo 'gh: rate limited' >&2; exit 1", head: start });
  assert.equal(uncompared.status, 1);
  assert.match(uncompared.stderr, /Cannot compare the PR with main: gh: rate limited/);
});

test("merge dry-run accepts every valid done-suffix form that names its PR", (t) => {
  for (const suffix of ["(#12)", "(#9, #12)", "(#12; note)"]) {
    const root = temporaryRoot();
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const task = `### CX-1 · One · \`done\` ${suffix}\n**Release:** 0.4.0\n**Changelog:** One\n`;
    const path = mergeReviewPath(root, '[[{"user":{"login":"owner"},"body":"Review (Claude Code): pass at abcdef0"}]]', task);
    const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: path } });
    assert.equal(result.status, 0, result.stderr);
  }
});

test("merge dry-run refuses a task in review or a suffix for another PR", (t) => {
  for (const task of [
    "### CX-1 · One · `review`\n**Release:** 0.4.0\n**Changelog:** One\n",
    "### CX-1 · One · `done` (#13)\n**Release:** 0.4.0\n**Changelog:** One\n",
  ]) {
    const root = temporaryRoot();
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const path = mergeReviewPath(root, '[[{"user":{"login":"owner"},"body":"Review (Claude Code): pass at abcdef0"}]]', task);
    const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: path } });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /not `done` \(#12\)/);
  }
});

test("a claude/ PR passes with the Claude reviewer sub-agent's verdict or Codex's (decision 0063)", (t) => {
  for (const reviewer of ["Claude reviewer", "Codex"]) {
    const root = temporaryRoot();
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const path = mergeReviewPath(root, `[[{"user":{"login":"owner"},"body":"Review (${reviewer}): pass at abcdef0"}]]`, claudeTask, "claude/CC-1-one");
    const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: path } });
    assert.equal(result.status, 0, result.stderr);
  }
});

test("merge dry-run refuses a claude/ PR's pass from its own agent, naming another commit, posted by another account or no user, and no pass", (t) => {
  const pass = (reviewer, at = "abcdef0", user = '"user":{"login":"owner"},') => `[[{${user}"body":"Review (${reviewer}): pass at ${at}"}]]`;
  for (const review of [
    pass("Claude Code"),
    pass("Claude reviewer", "deadbee"),
    pass("Claude reviewer", "abcdef0", '"user":{"login":"someone-else"},'),
    pass("Claude reviewer", "abcdef0", ""),
    "[]",
  ]) {
    const root = temporaryRoot();
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: mergeReviewPath(root, review, claudeTask, "claude/CC-1-one") } });
    assert.equal(result.status, 1, review);
    assert.match(result.stderr, /no pass from the other agent \(Codex or Claude reviewer\) at abcdef0/, review);
  }
});

test("a codex/ PR merges with no second agent's pass, whatever verdicts it holds (decision 0171)", (t) => {
  for (const [review, task, branch] of [
    ["[]", undefined, undefined],
    ['[[{"user":{"login":"owner"},"body":"Review (Codex): pass at abcdef0"}]]', undefined, undefined],
    ["[]", claudeTask, "codex/CC-1-one"],
  ]) {
    const root = temporaryRoot();
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: mergeReviewPath(root, review, task, branch) } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Would merge #12/);
  }
});

test("merge-ready is green on a codex/ PR with no verdict and red on a claude/ PR without one (decision 0171)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const status = (options) => {
    assert.equal(run("merge-ready.mjs", ["12"], { root, env: { PATH: mergeReadyPath(root, options) } }).status, 0);
    return readFileSync(join(root, "status"), "utf8");
  };
  assert.match(status({ review: "[]", task: claudeTask, branch: "codex/CC-1-one" }), /^description=Ready to merge$/m);
  const claude = status({ review: "[]", task: claudeTask, branch: "claude/CC-1-one" });
  assert.match(claude, /^state=failure$/m);
  assert.match(claude, /^description=no pass from the other agent \(Codex or Claude reviewer\) at abcdef0$/m);
  assert.match(status({ review: '[[{"user":{"login":"owner"},"body":"Review (Claude reviewer): pass at abcdef0"}]]', task: claudeTask, branch: "claude/CC-1-one" }), /^state=success$/m);
});

test("merge-ready reads the reviews again when GitHub fails, and never calls an unread list a missing pass (CC-672)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const status = (failures, answer) => {
    const gh = join(mergeReadyPath(root, { review: '[[{"user":{"login":"owner"},"body":"Review (Claude reviewer): pass at abcdef0"}]]', task: claudeTask, branch: "claude/CC-1-one" }).split(":")[0], "gh");
    const seen = join(root, "seen");
    writeFileSync(seen, "");
    const path = fakeCommands(root, { gh: `if [ "$2" = repos/owner/repo/pulls/12/reviews ] && [ "$(wc -l < '${seen}')" -lt ${failures} ]; then echo x >> '${seen}'; ${answer}; fi\nexec '${gh}' "$@"` });
    const result = run("merge-ready.mjs", ["12"], { root, env: { PATH: path, UB_READ_RETRY_MS: "1" } });
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(join(root, "status"), "utf8");
  };
  for (const answer of ["echo 'HTTP 502: Bad Gateway' >&2; exit 1", "printf '<html>'; exit 0"]) assert.match(status(2, answer), /^state=success$/m, answer);
  const failed = status(9, "echo 'HTTP 502: Bad Gateway' >&2; exit 1");
  assert.match(failed, /^state=failure$/m);
  assert.match(failed, /^description=cannot read the PR's reviews and comments: HTTP 502: Bad Gateway$/m);
  assert.doesNotMatch(failed, /no pass/);
});

test("merge dry-run accepts a user review override with a warning", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = mergeReviewPath(root, "[]");
  const result = run("merge.mjs", ["12", "--dry-run", "--reviewed-by-user"], { root, env: { PATH: path } });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /WARNING: user override/);
});

test("PR format accepts a task row moved from TASKS.md to HISTORY.md and rejects one dropped from both (CC-94)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const one = "### CX-1 · One · `review`\n**Release:** 0.4.0\n**Changelog:** One\n";
  const moved = run("pr-format.mjs", ["1"], { root, env: { PATH: historyFormatPath(root, one, "# Build history\n\n### CC-2 · Two · `done` (#2)\n**Release:** 0.4.0\n**Changelog:** Two\n") } });
  assert.equal(moved.status, 0, moved.stderr);
  const lostChangelog = run("pr-format.mjs", ["1"], { root, env: { PATH: historyFormatPath(root, one, "### CC-2 · Two · `done` (#2)\n**Release:** 0.4.0\n") } });
  assert.match(lostChangelog.stderr, /loses \*\*Changelog:\*\* line\(s\): CC-2/);
  const dropped = run("pr-format.mjs", ["1"], { root, env: { PATH: historyFormatPath(root, one, undefined) } });
  assert.match(dropped.stderr, /loses task heading\(s\): CC-2/);
  const unreadable = run("pr-format.mjs", ["1"], { root, env: { PATH: historyFormatPath(root, one, undefined, "gh: Bad credentials (HTTP 401)") } });
  assert.match(unreadable.stderr, /Cannot read build\/HISTORY\.md: gh: Bad credentials/);
  const network = run("pr-format.mjs", ["1"], { root, env: { PATH: historyFormatPath(root, one, undefined, "connection reset fetching ref 404abcd") } });
  assert.match(network.stderr, /Cannot read build\/HISTORY\.md: connection reset/);
});

test("PR format refuses a task id in more than one table row across TASKS.md and HISTORY.md (#660)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tasks = "| CC-2 | Two | `todo` |\n\n### CX-1 · One · `review`\n**Release:** 0.4.0\n**Changelog:** One\n";
  const history = "| CC-2 | Two | `done` (#2) |\n\n### CC-2 · Two · `done` (#2)\n**Release:** 0.4.0\n**Changelog:** Two\n";
  const result = run("pr-format.mjs", ["1"], { root, env: { PATH: historyFormatPath(root, tasks, history) } });
  assert.equal(result.status, 1);
  assert.equal(result.stderr, "PR has more than one table row for CC-2 (build/TASKS.md:1, build/HISTORY.md:1): keep one row per task\n");
});

test("PR format reads a HISTORY.md over 1 MB in the contents API's raw form (CC-419)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const both = "### CX-1 · One · `review`\n**Release:** 0.4.0\n**Changelog:** One\n\n### CC-2 · Two · `done` (#2)\n**Release:** 0.4.0\n**Changelog:** Two\n";
  const one = "### CX-1 · One · `review`\n**Release:** 0.4.0\n**Changelog:** One\n";
  const big = join(root, "history.md");
  writeFileSync(big, "# Build history\n\n" + "A done row's text.\n".repeat(64_000) + "\n### CC-2 · Two · `done` (#2)\n**Release:** 0.4.0\n**Changelog:** Two\n");
  const path = fakeCommands(root, {
    gh: `raw=no; case "$*" in *"Accept: application/vnd.github.raw"*) raw=yes ;; esac
    case "$1 $2" in
      "pr view") printf '%s' '{"headRefName":"codex/CX-1-one","headRefOid":"head","baseRefOid":"base","title":"CX-1: One"}' ;;
      "repo view") printf owner/repo ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=base") printf '%s' '${taskRows(both)}' ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=head") printf '%s' '${taskRows(one)}' ;;
      "api repos/owner/repo/contents/build/HISTORY.md?ref=base") echo 'gh: Not Found (HTTP 404)' >&2; exit 1 ;;
      "api repos/owner/repo/contents/build/HISTORY.md?ref=head") if [ $raw = yes ]; then cat '${big}'; else echo 'no raw Accept header' >&2; exit 1; fi ;;
      "api repos/owner/repo/contents/CHANGELOG.md?ref=base"|"api repos/owner/repo/contents/CHANGELOG.md?ref=head") printf '' ;;
    esac`,
  });
  const result = run("pr-format.mjs", ["1"], { root, env: { PATH: path } });
  assert.equal(result.status, 0, result.stderr);
});

test("PR format rejects a CHANGELOG.md line lost from another task", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = prFormatPath(root, "## 0.3.1 — unreleased\n\n- CC-2: two\n", "## 0.3.1 — unreleased\n\n- CX-1: one\n");
  const result = run("pr-format.mjs", ["1"], { root, env: { PATH: path } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /loses CHANGELOG\.md line\(s\): CC-2/);
});

test("merge dry-run waits while GitHub reports UNKNOWN mergeability", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = mergeabilityPath(root, ["UNKNOWN", "UNKNOWN", "MERGEABLE"]);
  const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: path, UB_MERGEABLE_POLL_MS: "1" } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(root, "views"), "utf8").trim(), "3");
});

test("merge dry-run refuses UNKNOWN mergeability after the wait, and CONFLICTING at once", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const unknown = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: mergeabilityPath(root, ["UNKNOWN"]), UB_MERGEABLE_POLL_MS: "1" } });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /GitHub has not computed mergeability; retry/);
  assert.equal(readFileSync(join(root, "views"), "utf8").trim(), "11");
  rmSync(join(root, "views"));
  const conflicting = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: mergeabilityPath(root, ["CONFLICTING"]), UB_MERGEABLE_POLL_MS: "1" } });
  assert.equal(conflicting.status, 1);
  assert.match(conflicting.stderr, /not mergeable \(CONFLICTING\)/);
  assert.equal(readFileSync(join(root, "views"), "utf8").trim(), "1");
});

test("main-guard passes a merged PR with no review, as merged on the web page (decision 0040)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { before, after } = guardRepo(root, "CX-1: One");
  const result = run("main-guard.mjs", [before, after], { root, env: { PATH: guardPath(root, after, "[]") } });
  assert.equal(result.status, 0, result.stderr);
});

test("main-guard fails a commit that came from no PR", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { before, after } = guardRepo(root, "Pushed directly.");
  const path = fakeCommands(root, { gh: `case "$1 $2" in
      "repo view") printf owner/repo ;;
      "issue create") exit 0 ;;
    esac` });
  const result = run("main-guard.mjs", [before, after], { root, env: { PATH: path } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, new RegExp(`main-guard rejected: ${after}`));
});

test("merge-ready sets success on a done PR with ticked boxes and a fresh pass", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = run("merge-ready.mjs", ["12"], { root, env: { PATH: mergeReadyPath(root) } });
  assert.equal(result.status, 0, result.stderr);
  const status = readFileSync(join(root, "status"), "utf8");
  assert.match(status, /^state=success$/m);
  assert.match(status, /^context=merge-ready$/m);
  assert.match(status, /^description=Ready to merge$/m);
});

test("merge-ready sets failure naming each problem, and still exits 0", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = mergeReadyPath(root, { task: "### CC-1 · One · `review`\n**Release:** 0.4.0\n**Changelog:** One\n", body: "- [ ] unchecked", review: "[]", branch: "claude/CC-1-one" });
  const result = run("merge-ready.mjs", ["12"], { root, env: { PATH: path } });
  assert.equal(result.status, 0, result.stderr);
  const status = readFileSync(join(root, "status"), "utf8");
  assert.match(status, /^state=failure$/m);
  assert.match(status, /unticked checklist boxes/);
  assert.match(status, /CC-1 is `review`, not `done` \(#12\)/);
  assert.match(status, /no pass from the other agent \(Codex or Claude reviewer\) at abcdef0…?$/m);
  assert.ok(status.split("\n").find((line) => line.startsWith("description=")).length <= "description=".length + 140);
});

test("merge-ready finds the PR's row in build/HISTORY.md (CC-94)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = mergeReadyPath(root, { task: "### CX-2 · Other · `todo`\n**Release:** 0.9.0\n", history: "# Build history\n\n### CX-1 · One · `done` (#12)\n**Release:** 0.4.0\n**Changelog:** One\n" });
  const result = run("merge-ready.mjs", ["12"], { root, env: { PATH: path } });
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(join(root, "status"), "utf8"), /^state=success$/m);
});

test("merge-ready stays red on a stacked PR until its base is main (decision 0046)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = run("merge-ready.mjs", ["12"], { root, env: { PATH: mergeReadyPath(root, { base: "claude/CC-1-below" }) } });
  assert.equal(result.status, 0, result.stderr);
  const status = readFileSync(join(root, "status"), "utf8");
  assert.match(status, /^state=failure$/m);
  assert.match(status, /base is claude\/CC-1-below: merge the PR below first, then retarget this one to main/);
});

test("merge-ready stays red until test, test-windows and test-macos passed on the head commit, naming the job (decisions 0124, 0149)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = run("merge-ready.mjs", ["12"], { root, env: { PATH: mergeReadyPath(root, { checks: "test\\tcompleted\\tsuccess\\ntest-windows\\tin_progress\\t\\ntest-macos\\tcompleted\\tfailure\\n" }) } });
  assert.equal(result.status, 0, result.stderr);
  const status = readFileSync(join(root, "status"), "utf8");
  assert.match(status, /^state=failure$/m);
  assert.match(status, /^description=CI at abcdef0: test-windows is running, test-macos ended failure$/m);
});

test("the merge-ready workflow recomputes when CI completes and may read check runs (decision 0124)", () => {
  const workflow = readFileSync(new URL("../.github/workflows/merge-ready.yml", import.meta.url), "utf8");
  assert.match(workflow, /^  workflow_run:\n    workflows: \[CI\]\n    types: \[completed\]$/m);
  assert.match(workflow, /^      checks: read$/m);
  assert.match(workflow, /github\.event\.workflow_run\.pull_requests\[0\]\.number/);
  const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(ci, /^name: CI$/m);
  for (const job of [...REQUIRED_CI_JOBS, MACOS_CI_JOB]) assert.match(ci, new RegExp(`^  ${job}:$`, "m"));
});

test("CI tests a PR's push once, whatever the PR's base, and every push to main (decision 0143)", () => {
  const ci = parse(readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"));
  assert.deepEqual(ci.on, { push: { branches: ["main"] }, pull_request: null });
  for (const job of SUITE_JOBS.filter((name) => !MACOS_SUITE_JOBS.includes(name))) assert.equal(ci.jobs[job].if, undefined, job);
  assert.deepEqual(ci.concurrency, {
    group: "ci-${{ github.event.pull_request.number || github.run_id }}",
    "cancel-in-progress": "${{ github.event.action == 'synchronize' }}",
  });
});

test("test-macos's jobs run on an Intel Mac what Ubuntu's jobs run, step for step (decisions 0149, 0174, 0184)", () => {
  const { jobs } = parse(readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"));
  for (const job of MACOS_SUITE_JOBS) {
    assert.equal(jobs[job]["runs-on"], "macos-15-intel", job);
    const steps = jobs[job].steps.map((step) => ({ ...step, name: step.name?.replace("test-macos", "test"), run: step.run?.replace("passed-suite.mjs test-macos ", "passed-suite.mjs test ") }));
    assert.deepEqual(steps, jobs[job.replace("-macos", "")].steps.map((step) => ({ ...step, name: step.name, run: step.run })), job);
  }
});

test("each system typechecks before it runs the long checks, so a type error shows in a minute (CC-672)", () => {
  const { jobs } = parse(readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"));
  for (const [job, long] of [["test-package", "npm run test:package"], ["test-windows-package", "npm run test:package"], ["test-macos-package", "npm run test:package"]]) {
    const runs = jobs[job].steps.map((step) => step.run);
    assert.ok(runs.includes("npm run typecheck") && runs.includes(long), job);
    assert.ok(runs.indexOf("npm run typecheck") < runs.indexOf(long), job);
  }
});

test("a CI test job leaves out only the suite's steps, only on a PR and only after an earlier pass; the leak check always runs (decision 0177)", () => {
  const { jobs } = parse(readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"));
  const always = /^(actions\/|git config |"TEMP=|node --no-warnings --experimental-strip-types scripts\/leak-check\.mjs$)/;
  for (const job of SUITE_JOBS) {
    const at = jobs[job].steps.findIndex((step) => step.id === "suite");
    const suite = jobs[job].steps[at];
    assert.deepEqual([suite.if, suite["continue-on-error"]], ["github.event_name == 'pull_request'", true], job);
    assert.match(suite.run, new RegExp(`^node scripts/passed-suite\\.mjs ${job.replace(/-(part|package)$/, "")} "\\$\\{\\{ github\\.event\\.pull_request\\.number \\}\\}" "\\$\\{\\{ github\\.event\\.pull_request\\.head\\.sha \\}\\}"$`));
    for (const [index, step] of jobs[job].steps.entries()) {
      if (index === at) continue;
      const text = step.uses ?? step.run;
      assert.equal(step.if, always.test(text) ? undefined : "steps.suite.outputs.passed == ''", `${job}: ${text}`);
      if (step.if !== undefined) assert.ok(index > at, `${job}: ${text}`);
    }
    const runs = jobs[job].steps.map((step) => step.run);
    const removed = runs.indexOf(`git rm --quiet ${PLANNING_FILES.join(" ")}`);
    const tests = runs.flatMap((run, index) => (/--test-shard|^npm run (pretest|test:package)$/.test(run ?? "") ? [index] : []));
    assert.ok(removed > 0 && tests.length > 0 && tests[0] === removed + 1, job);
  }
  assert.equal(jobs["pr-format"].if, "github.event_name == 'pull_request'");
});

test("merge-ready's runs for one PR wait for each other, and none is cancelled (decision 0143)", () => {
  const { concurrency } = parse(readFileSync(new URL("../.github/workflows/merge-ready.yml", import.meta.url), "utf8"));
  assert.match(concurrency.group, /^merge-ready-\$\{\{ github\.event\.pull_request\.number \|\| github\.event\.issue\.number /);
  assert.deepEqual([concurrency["cancel-in-progress"], concurrency.queue], [false, "max"]);
});

test("merge-ready turns green on a done row below later fixes once CI passes after the reviewer's pass, and never on another commit's pass (decision 0143)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const status = (options) => {
    assert.equal(run("merge-ready.mjs", ["12"], { root, env: { PATH: mergeReadyPath(root, options) } }).status, 0);
    return readFileSync(join(root, "status"), "utf8");
  };
  const listed = JSON.stringify([[{ user: { login: "owner" }, body: "Review (Claude reviewer): pass at abcdef0\n\nSmall findings, for an issue:\n- P2 docs/x.md:3: a typo" }]]);
  const claude = { task: claudeTask, branch: "claude/CC-1-one" };
  const running = status({ ...claude, review: listed, checks: "test\\tin_progress\\t\\ntest-windows\\tqueued\\t\\ntest-macos\\tqueued\\t\\n" });
  assert.match(running, /^state=failure$/m);
  assert.match(running, /^description=CI at abcdef0: test is running, test-windows is running, test-macos is running$/m);
  assert.match(status({ ...claude, review: listed }), /^state=success$/m);
  assert.match(status({ ...claude, review: JSON.stringify([[{ user: { login: "owner" }, body: "Review (Claude reviewer): pass at 1234567" }]]) }), /^state=failure$/m);
});

test("merge refuses while test-windows failed on the head commit (decision 0124)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = fakeCommands(root, {
    gh: `case "$1 $2" in
      "pr view") printf '%s' '{"baseRefName":"main","headRefName":"codex/CX-1-one","headRefOid":"abcdef0","title":"CX-1: One","body":"- [x] checked","mergeable":"MERGEABLE","state":"OPEN"}' ;;
      "repo view") printf owner/repo ;;
      "api repos/owner/repo/commits/abcdef0/check-runs") printf 'test\\tcompleted\\tsuccess\\ntest-windows\\tcompleted\\tfailure\\ntest-macos\\tcompleted\\tsuccess\\n' ;;
      "api repos/owner/repo/contents/build/TASKS.md?ref=abcdef0") printf '%s' '${taskRows("### CX-1 · One · `done` (#12)\n**Release:** 0.4.0\n**Changelog:** One\n")}' ;;
      "api repos/owner/repo/pulls/12/reviews") printf '%s' '[[{"user":{"login":"owner"},"body":"Review (Claude Code): pass at abcdef0"}]]' ;;
      "pr merge") exit 99 ;;
    esac`,
  });
  const result = run("merge.mjs", ["12", "--dry-run"], { root, env: { PATH: path } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CI at abcdef0: test-windows ended failure/);
});

test("PR format names a head that has no row for its own task (CC-116)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const two = "### CC-2 · Two · `done` (#2)\n**Release:** 0.4.0\n**Changelog:** Two\n";
  const dropped = run("pr-format.mjs", ["1"], { root, env: { PATH: ownRowPath(root, two) } });
  assert.equal(dropped.status, 1);
  assert.match(dropped.stderr, /PR has no row for its task CX-1/);
  assert.doesNotMatch(dropped.stderr, /CHANGELOG\.md/);
  const kept = run("pr-format.mjs", ["1"], { root, env: { PATH: ownRowPath(root, `### CX-1 · One · \`review\`\n**Release:** 0.4.0\n**Changelog:** One\n\n${two}`) } });
  assert.equal(kept.status, 0, kept.stderr);
});
