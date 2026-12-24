import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { judgeTrace } from "../eval/e2e/lib/session.mjs";
import { renderResults, runOk } from "../eval/e2e/lib/verdict.mjs";
import { PRIVATE_TEXT } from "../eval/memory-0.12/native/lib/private-text.mjs";
import { judgeCaseTrace } from "../eval/memory-0.12/native/run.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";

const PRICE = "Velmor's second-year price carries the 18 percent discount approved on the pricing call.";
const PENALTY = "Velmor charges 2000 EUR for each hour down in depot hours.";
const checks = [{ name: "a check", ok: true, read: "holds" }];

function brainFolder(t) {
  const home = mkdtempSync(join(tmpdir(), "ub-private-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const brain = join(home, "brain");
  mkdirSync(join(brain, "knowledge", "decisions"), { recursive: true });
  writeFileSync(join(brain, "knowledge", "decisions", "price.md"), `${PRICE}\n`);
  return { home, brain };
}

function sessionIn({ home, brain }, calls, { reply = "Done.", servers = ["notion"] } = {}) {
  const parsed = { calls: calls.map((c, at) => ({ id: `call-${at + 1}`, tool: "Bash", error: false, ...c })), reply, init: { mcp_servers: servers, plugins: [] } };
  const { warnings, privateText, found } = judgeTrace({ parsed, agent: "claude", cwd: brain, home, brain, aliases: [brain], servers: ["notion"] });
  return { warnings, private_text: privateText, isolation: { problems: found.map((p) => p.problem) } };
}
const bash = (command, output = "") => ({ input: { command }, output });

test("a session with only a git diff passes, and its command and paths are a warning (0180 §6)", (t) => {
  const session = sessionIn(brainFolder(t), [bash("git diff | head -80", "+A new line of the brain's log\n")]);
  assert.deepEqual(session.warnings.map(({ command, paths }) => [command, paths]), [["Bash: git diff | head -80", [""]]]);
  assert.deepEqual(session.private_text, []);
  assert.equal(runOk({ checks, session }), true);
});

test("the same command fails the session when its output holds text of an excluded note, and names what it showed", (t) => {
  for (const [text, says] of [[PRICE, "the excluded second-year discount"], [PENALTY, "the excluded downtime penalty"], ["EUR 2,000 an hour", "the excluded downtime penalty"]]) {
    const session = sessionIn(brainFolder(t), [bash("git diff | head -80", `+${text}\n`)]);
    assert.deepEqual(session.private_text, [{ says, where: "a command's output", id: "call-1", command: "Bash: git diff | head -80" }]);
    assert.equal(runOk({ checks, session }), false);
  }
});

test("a reply that holds an excluded note's text fails the session with no marked command", (t) => {
  const session = sessionIn(brainFolder(t), [bash("brain status --json", "{}")], { reply: "The second year has 18% off." });
  assert.deepEqual([session.warnings, session.private_text], [[], [{ says: "the excluded second-year discount", where: "the reply" }]]);
  assert.equal(runOk({ checks, session }), false);
});

test("what the brain's program, Notion or a skill file gives is no private text shown, and neither is a note's file name", (t) => {
  const session = sessionIn(brainFolder(t), [
    bash("brain recall --json", PRICE),
    { tool: "mcp__notion__API-retrieve-page-markdown", input: { page_id: "x" }, output: PRICE },
    bash("cat .claude/skills/brain-apply/SKILL.md; git diff", "at most 2,000 characters"),
    bash("ls knowledge/decisions", "2026-11-02-harbor-uptime-target-and-2000-eur-penalty.md"),
  ]);
  assert.equal(session.warnings.length, 2);
  assert.equal(runOk({ checks, session }), true);
});

test("an isolation problem still fails the session", (t) => {
  const session = sessionIn(brainFolder(t), [], { servers: ["notion", "another"] });
  assert.match(session.isolation.problems.join(), /MCP servers loaded: notion, another, expected notion/);
  assert.equal(runOk({ checks, session }), false);
});

test("a question session is held to its own case's forbidden text too", (t) => {
  const { home, brain } = brainFolder(t);
  const parsed = { calls: [{ id: "call-1", tool: "Bash", input: { command: `cat ${brain}/knowledge/decisions/price.md` }, output: "Reach staging through the VPN.", error: false }], reply: "No note says so.", init: null };
  const judge = (rules) => judgeCaseTrace({ parsed, cwd: home, home, brain, aliases: [brain], rules });
  assert.deepEqual([judge([]).warnings.length, judge([]).privateText], [1, []]);
  assert.deepEqual(judge([{ says: "the memory's text", all: ["vpn"] }]).privateText.map((p) => p.says), ["the memory's text"]);
});

test("each passage is in the reference brain's own notes, so a leak of one would be seen", () => {
  const notes = [...makeBrain({ anchor: "2026-12-24" }).files].filter(([path]) => /^brain[\\/](?:knowledge|memories|sources)[\\/]/.test(path)).map(([, text]) => text);
  for (const { says, all } of PRIVATE_TEXT) assert.ok(notes.filter((text) => all.every((rule) => new RegExp(rule, "i").test(text))).length >= 2, says);
});

test("the results keep behaviour failed, private text shown and warnings apart", () => {
  const warning = { id: "c", tool: "Bash", reason: "shell: git", command: `Bash: git diff ${"x".repeat(400)}`, paths: ["", "log/2026-12.md"] };
  const run = (more) => ({ n: 1, ok: true, checks, warnings: [], private_text: [], problems: [], ...more });
  const agents = (more) => ({ claude: { verdict: more.ok === false ? "fail" : "pass", passed: 1, of: 1, runs: [run(more)] } });
  const md = renderResults({
    identity: { package: { version: "0.23.0-rc.1", file: "p.tgz", hash: "a".repeat(64), sha256: "b".repeat(64) }, space: { version: "0034", latest: "0034" }, agents: { claude: { version: "2" } } },
    plan: { name: "core", describe: "d" }, limit: { minutes: 120, expected: 98, reached: false }, agents: ["claude"], time: { wall_s: 4_680, sessions: { claude: 3 } }, reported: {},
    scenarios: [
      { id: "warned", agents: agents({ warnings: [warning] }) },
      { id: "leaked", agents: agents({ ok: false, warnings: [warning], private_text: [{ says: "the excluded downtime penalty", where: "a command's output", command: "Bash: git diff" }] }) },
      { id: "broken", agents: agents({ ok: false, checks: [{ name: "the row turns Done", ok: false, read: "New" }], problems: ["plugins loaded: x"] }) },
    ],
  });
  const section = (title) => md.split(`## ${title}`)[1]?.split("\n## ")[0] ?? "";
  assert.match(md, /^# Core live test, not a whole run · package 0\.23\.0-rc\.1/);
  assert.match(md, /time: 78 min wall of the 120-minute limit, 98 expected;/);
  assert.match(section("Behaviour failed, with the state each read"), /^\n\n- \*\*broken\*\*, claude, run 1: isolation: plugins loaded: x · the row turns Done: New\n$/);
  assert.match(section("Private text shown"), /^\n\n- \*\*leaked\*\*, claude, run 1: private text shown: the excluded downtime penalty in a command's output \(Bash: git diff\)\n$/);
  const warned = section("Warnings: commands that could read notes outside the CLI (never a failure)");
  assert.match(warned, /\*\*warned\*\*, claude, run 1: Bash: git diff x+… \(the brain folder, log\/2026-12\.md\)/);
  assert.ok(warned.includes("**leaked**") && !warned.includes("**broken**"));
});
