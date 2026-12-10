import assert from "node:assert/strict";
import { test } from "node:test";

import { agentEnvironment, readOutcome, startAgent, windowsCommandLine, type AgentProcess, type AgentResult } from "../src/lib/agent-start.ts";
import { keychainArgs, noStore, tokenItem, windowsScripts } from "../src/lib/secure-store.ts";

const result = (answer: Partial<AgentResult>): AgentResult => ({ code: 0, stdout: "", stderr: "", timedOut: false, signIn: false, ...answer });

test("readOutcome reads timeout, sign-in, the exit code, Not run, Run outcome, then no outcome, from the last line only", () => {
  assert.deepEqual(readOutcome(result({ timedOut: true, signIn: true, stdout: "Run outcome: complete. Done." })), { outcome: "failed", reason: "timeout" });
  assert.deepEqual(readOutcome(result({ signIn: true, stdout: "Run outcome: complete. Done." })), { outcome: "failed", reason: "sign-in" });
  assert.deepEqual(readOutcome(result({ stdout: "work\nNot run: skill-missing.\n\n" })), { outcome: "not-run", reason: "skill-missing" });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: waiting. Two rows need you." })), { outcome: "waiting", says: "Two rows need you." });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: nothing. Nothing new." })), { outcome: "complete", nothing: true, says: "Nothing new." });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: complete. Done.\nthen more", code: 0 })), { outcome: "failed", reason: "no-outcome" });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: complete. Done.\nthen more", code: 2 })), { outcome: "failed", reason: "exit", exit: 2 });
  for (const line of ["Run outcome: complete. Done.", "Run outcome: nothing. Nothing new.", "Run outcome: waiting. Which one?", "Not run: off-working-branch. Elsewhere."]) {
    assert.deepEqual(readOutcome(result({ stdout: line, code: 1 })), { outcome: "failed", reason: "exit", exit: 1 }, line);
    assert.deepEqual(readOutcome(result({ stdout: line, code: null })), { outcome: "failed", reason: "exit", exit: -1 }, line);
  }
  assert.deepEqual(readOutcome(result({ code: null })), { outcome: "failed", reason: "exit", exit: -1 });
  const long = readOutcome(result({ stdout: `Run outcome: complete. ${"word ".repeat(80)}` }));
  assert.ok(long.says!.length <= 200 && long.says!.endsWith("…"));
});

test("startAgent reads each agent's sign-in failure from its own words", async () => {
  const fake = (stdout: string, stderr: string): AgentProcess => ({ run: async () => ({ code: 1, stdout, stderr, timedOut: false }) });
  const base = { command: ["x"], root: ".", job: "catch-up" as const, slot: "2026-11-21T06:30:00Z", runId: "run-a1b2c3d4", token: null, env: {}, output: { write: () => undefined } };
  assert.equal((await startAgent({ ...base, agent: "claude", process: fake("", "Not logged in · Please run /login") })).signIn, true);
  assert.equal((await startAgent({ ...base, agent: "claude", process: fake("Login expired", "") })).signIn, true);
  assert.equal((await startAgent({ ...base, agent: "codex", process: fake("", "ERROR: unexpected status 401 Unauthorized: Missing bearer or basic authentication in header, url: https://api.openai.com/v1/responses") })).signIn, true);
  assert.equal((await startAgent({ ...base, agent: "codex", process: fake("", "ERROR: unexpected status 401 Unauthorized, url: https://chatgpt.com/backend-api/codex/responses") })).signIn, true);
  assert.equal((await startAgent({ ...base, agent: "codex", process: fake("", "mcp client for `notion` failed: 401 Unauthorized, url: https://mcp.notion.com/mcp\nERROR: unexpected status 401 Unauthorized") })).signIn, false, "an MCP server's 401 is not Codex's sign-in");
  assert.equal((await startAgent({ ...base, agent: "codex", process: fake("401 Unauthorized, url: https://api.openai.com/v1/responses", "") })).signIn, false, "only Codex's standard error counts");
  assert.equal((await startAgent({ ...base, agent: "codex", process: fake("", "Not logged in") })).signIn, false);
});

test("agentEnvironment adds the run's names, and the token only when there is one, over an inherited one", () => {
  const inherited = { PATH: "/bin", CLAUDE_CODE_OAUTH_TOKEN: "inherited" };
  const without = agentEnvironment({ env: inherited, job: "weekly-review", slot: "2026-11-23T07:00:00Z", runId: "run-a1b2c3d4", token: null });
  assert.deepEqual(without, { PATH: "/bin", UB_RUN_JOB: "weekly-review", UB_RUN_SLOT: "2026-11-23T07:00:00Z", UB_RUN_ID: "run-a1b2c3d4" });
  const withToken = agentEnvironment({ env: inherited, job: "catch-up", slot: "2026-11-23T07:00:00Z", runId: "run-a1b2c3d4", token: "from-the-store" });
  assert.equal(withToken.CLAUDE_CODE_OAUTH_TOKEN, "from-the-store");
  assert.equal(inherited.CLAUDE_CODE_OAUTH_TOKEN, "inherited", "the caller's environment is not changed");
});

test("windowsCommandLine quotes each part and the whole line for cmd /s /c", () => {
  assert.equal(windowsCommandLine(["C:\\Program Files\\nodejs\\claude.cmd", "-p", "catch up unattended"]), '""C:\\Program Files\\nodejs\\claude.cmd" "-p" "catch up unattended""');
});

test("the secure store's calls name the item by service and account, and never carry a value", () => {
  const item = tokenItem("/Users/someone/brain");
  assert.equal(item.service, "eu.ultimate-brain.claude-token");
  assert.match(item.account, /^brain-[0-9a-f]+$/);
  assert.equal(item.target, `eu.ultimate-brain/claude-token/${item.account}`);
  const args = keychainArgs(item);
  assert.deepEqual(args.prompt, ["add-generic-password", "-U", "-s", item.service, "-a", item.account, "-l", item.label, "-w"]);
  assert.equal(args.prompt.at(-1), "-w", "-w last, with no value: security asks for it in the terminal");
  assert.deepEqual(args.read, ["find-generic-password", "-s", item.service, "-a", item.account, "-w"]);
  assert.deepEqual(args.presence, ["find-generic-password", "-s", item.service, "-a", item.account]);
  assert.deepEqual(args.remove, ["delete-generic-password", "-s", item.service, "-a", item.account]);

  const scripts = windowsScripts({ ...item, target: "eu.ultimate-brain/claude-token/o'brien", label: "it's" });
  assert.match(scripts.prompt, /Read-Host -AsSecureString/);
  assert.match(scripts.prompt, /\[UbCred\]::Write\('eu\.ultimate-brain\/claude-token\/o''brien', 'it''s', /);
  assert.match(scripts.read, /\[UbCred\]::Read\('eu\.ultimate-brain\/claude-token\/o''brien'\)/);
  assert.match(scripts.read, /if \(\$null -eq \$value\) \{ exit 3 \}/);
  assert.match(scripts.remove, /\[UbCred\]::Delete\(/);
  assert.match(scripts.prompt, /Persist = 2/, "CRED_PERSIST_LOCAL_MACHINE");
  assert.deepEqual(scripts.presence, ["/list:eu.ultimate-brain/claude-token/o'brien"]);
});

test("noStore is what an unsupported system and the status line get: nothing read, nothing written", async () => {
  const store = noStore();
  const item = tokenItem("/srv/brain");
  assert.equal(store.available, false);
  assert.equal(await store.read(item), null);
  assert.equal(await store.presence(item), "unavailable");
  await assert.rejects(store.prompt(item));
});
