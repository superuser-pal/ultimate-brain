import assert from "node:assert/strict";
import { test } from "node:test";

import { agentCommand, agentEnvironment, readOutcome, startAgent, windowsCommandLine, type AgentProcess, type AgentResult } from "../src/lib/agent-start.ts";
import { keychainArgs, noStore, tokenItem, windowsScripts } from "../src/lib/secure-store.ts";

const result = (answer: Partial<AgentResult>): AgentResult => ({ code: 0, stdout: "", stderr: "", timedOut: false, signIn: false, ...answer });

test("readOutcome reads timeout, sign-in, the exit code, Not run, Run outcome, then no outcome, from the last line that is one", () => {
  assert.deepEqual(readOutcome(result({ timedOut: true, signIn: true, stdout: "Run outcome: complete. Done." }), "catch-up"), { outcome: "failed", reason: "timeout" });
  assert.deepEqual(readOutcome(result({ signIn: true, stdout: "Run outcome: complete. Done." }), "catch-up"), { outcome: "failed", reason: "sign-in" });
  assert.deepEqual(readOutcome(result({ stdout: "work\nNot run: skill-missing.\n\n" }), "catch-up"), { outcome: "not-run", reason: "skill-missing" });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: waiting. Two rows need you." }), "catch-up"), { outcome: "waiting", says: "Two rows need you." });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: nothing. Nothing new." }), "catch-up"), { outcome: "complete", nothing: true, says: "Nothing new." });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: complete. Done.\n\nThe week's row is in Notion.\n", code: 0 }), "catch-up"), { outcome: "complete", nothing: false, says: "Done." });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: complete. First.\nmore\nRun outcome: waiting. Two rows need you.\nBye." }), "catch-up"), { outcome: "waiting", says: "Two rows need you." }, "the last of two counts");
  for (const text of ["", "All done.", "I end with Run outcome: complete. as asked.", "The line `Run outcome: complete.` comes next.", "Run outcome: complete"]) {
    assert.deepEqual(readOutcome(result({ stdout: text }), "catch-up"), { outcome: "failed", reason: "no-outcome" }, text);
  }
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: complete. Done.\nthen more", code: 2 }), "catch-up"), { outcome: "failed", reason: "exit", exit: 2 });
  for (const line of ["Run outcome: complete. Done.", "Run outcome: nothing. Nothing new.", "Run outcome: waiting. Which one?", "Not run: off-working-branch. Elsewhere."]) {
    assert.deepEqual(readOutcome(result({ stdout: line, code: 1 }), "catch-up"), { outcome: "failed", reason: "exit", exit: 1 }, line);
    assert.deepEqual(readOutcome(result({ stdout: line, code: null }), "catch-up"), { outcome: "failed", reason: "exit", exit: -1 }, line);
  }
  assert.deepEqual(readOutcome(result({ code: null }), "catch-up"), { outcome: "failed", reason: "exit", exit: -1 });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: incomplete. The report; not published: no plan." }), "weekly-review"), { outcome: "failed", reason: "not-published", says: "The report; not published: no plan." });
  assert.deepEqual(readOutcome(result({ stdout: "Run outcome: incomplete. Half." }), "catch-up"), { outcome: "failed", reason: "no-outcome" }, "only the weekly review has that word");
  const long = readOutcome(result({ stdout: `Run outcome: complete. ${"word ".repeat(80)}` }), "catch-up");
  assert.ok(long.says!.length <= 200 && long.says!.endsWith("…"));
});

test("a run its spending limit stopped is read from Claude Code's own line, never from a sentence that names it (CC-716)", () => {
  assert.deepEqual(readOutcome(result({ stdout: "Error: Exceeded USD budget (6)\n", code: 1 }), "catch-up"), { outcome: "failed", reason: "spending-limit" });
  assert.deepEqual(readOutcome(result({ stdout: "It said Error: Exceeded USD budget (6)", code: 1 }), "catch-up"), { outcome: "failed", reason: "exit", exit: 1 });
  assert.deepEqual(readOutcome(result({ stdout: "Error: Exceeded USD budget (6)\nRun outcome: complete. Done.", code: 0 }), "catch-up"), { outcome: "complete", nothing: false, says: "Done." });
});

test("startAgent reads each agent's sign-in failure from its own words", async () => {
  const fake = (stdout: string, stderr: string): AgentProcess => ({ run: async () => ({ code: 1, stdout, stderr, timedOut: false }) });
  const base = { command: ["x"], root: ".", job: "catch-up" as const, slot: "2026-11-21T06:30:00Z", runId: "run-a1b2c3d4", folder: "files", token: null, env: {}, output: { write: () => undefined } };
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
  const without = agentEnvironment({ env: inherited, job: "weekly-review", slot: "2026-11-23T07:00:00Z", runId: "run-a1b2c3d4", folder: "/tmp/a run/files", token: null });
  assert.deepEqual(without, { PATH: "/bin", UB_RUN_FOLDER: "/tmp/a run/files", UB_RUN_JOB: "weekly-review", UB_RUN_SLOT: "2026-11-23T07:00:00Z", UB_RUN_ID: "run-a1b2c3d4" });
  const weekly = agentEnvironment({ env: inherited, job: "weekly-review", slot: "2026-11-23T07:00:00Z", runId: "run-a1b2c3d4", folder: "/tmp/f", savedReplies: "/tmp/f/notion/replies", token: null });
  assert.deepEqual([weekly.UB_RUN_REPLIES, weekly.MAX_MCP_OUTPUT_TOKENS], ["/tmp/f/notion/replies", "1000000"], "the hook gets a whole page of 100 rows (CC-716)");
  const withToken = agentEnvironment({ env: inherited, job: "catch-up", slot: "2026-11-23T07:00:00Z", runId: "run-a1b2c3d4", folder: "/tmp/a run/files", token: "from-the-store" });
  assert.equal(withToken.CLAUDE_CODE_OAUTH_TOKEN, "from-the-store");
  assert.equal(inherited.CLAUDE_CODE_OAUTH_TOKEN, "inherited", "the caller's environment is not changed");
});

const PLACES = {
  macOS: { executable: "/Users/jo doe/.local/bin/claude", limits: "/private/var/T/ultimate-brain-run-a1b2c3d4/limits.json", files: "/private/var/T/ultimate-brain-run-a1b2c3d4/files", weekly: "/Users/jo doe/.ultimate-brain/weekly" },
  Windows: { executable: "C:\\Program Files\\nodejs\\claude.cmd", limits: "C:\\Users\\jo doe\\Temp\\ultimate-brain-run-a1b2c3d4\\limits.json", files: "C:\\Users\\jo doe\\Temp\\ultimate-brain-run-a1b2c3d4\\files", weekly: "C:\\Users\\jo doe\\.ultimate-brain\\weekly" },
};

test("agentCommand limits both jobs' Claude Code command on macOS and Windows, spaces kept, and leaves Codex's as it was (0153 §2)", () => {
  for (const { executable, limits, files, weekly } of Object.values(PLACES)) {
    const folders = { limits, folders: [files, weekly] };
    const limited = ["--permission-mode", "dontAsk", "--settings", limits, "--add-dir", files, weekly];
    assert.deepEqual(agentCommand({ agent: "claude", executable, model: "m", prompt: "catch up unattended", ...folders }), [executable, "-p", "catch up unattended", "--model", "m", ...limited]);
    assert.deepEqual(agentCommand({ agent: "claude", executable, model: "m", prompt: "weekly review unattended", budget: 3, ...folders }), [executable, "-p", "weekly review unattended", "--model", "m", "--max-budget-usd", "3", ...limited]);
    for (const prompt of ["catch up unattended", "weekly review unattended"]) {
      assert.deepEqual(agentCommand({ agent: "codex", executable: "codex", model: "m", prompt, ...folders }), [
        "codex", "exec", "--model", "m", "--sandbox", "workspace-write", "-c", "approval_policy=never",
        "-c", "sandbox_workspace_write.network_access=true", "-c", "shell_environment_policy.inherit=all", prompt,
      ]);
    }
  }
  const { executable, limits, files, weekly } = PLACES.Windows;
  const line = windowsCommandLine(agentCommand({ agent: "claude", executable, model: "m", prompt: "catch up unattended", limits, folders: [files, weekly] }));
  assert.equal(line, `""${executable}" "-p" "catch up unattended" "--model" "m" "--permission-mode" "dontAsk" "--settings" "${limits}" "--add-dir" "${files}" "${weekly}""`);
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
