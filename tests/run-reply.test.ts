import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { codexRunPrompt, limitsFor, makeRunFolder, removeRunFolder, runPrompt, thisLauncher } from "../src/lib/run-folder.ts";

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
const BRAIN_JS = join(import.meta.dirname, "..", "bin", "brain.js");
const REPLY = `{"object":"list","results":[{"object":"page","id":"p1","properties":{"Name":{"title":[{"plain_text":"Acme é \u2028 \\"q\\""}]}}}],"has_more":false,"next_cursor":null}`;

const hookInput = (fields: Record<string, unknown> = {}) => JSON.stringify({
  session_id: "s", hook_event_name: "PostToolUse", tool_name: "mcp__notion__API-query-data-source", tool_input: { data_source_id: "d" },
  tool_response: [{ type: "text", text: REPLY }], tool_use_id: "toolu_1", mcp_server: { name: "notion", source: "user" }, ...fields,
});

async function runFolder(context: TestContext, name = "ultimate-brain-run-a1b2c3d4"): Promise<{ root: string; files: string; replies: string }> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "run reply (é) ")));
  context.after(() => rm(root, { recursive: true, force: true }));
  const files = join(root, name, "files");
  const replies = join(files, "notion", "replies");
  await mkdir(replies, { recursive: true });
  return { root, files, replies };
}

async function reply(into: string | null, input: string, env: NodeJS.ProcessEnv = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(["run-due", "reply", ...(into === null ? [] : ["--into", into])], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => err.push(String(value)) } },
    stdin: { isTTY: false, async read() { return input; } }, env,
  });
  return { code, stdout: out.join(""), stderr: err.join("") };
}

function asProcess(args: readonly string[], input: string): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args], { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

const linked = (target: string, path: string) => symlink(target, path, "junction").then(() => true, () => false);

const hookArgs = (limits: ReturnType<typeof limitsFor>) => limits.hooks!.PostToolUse[0]!.hooks[0]!.args;

test("limits.json carries the reply hook in exec form, the same on macOS and Windows, beside the save rule (CC-636)", () => {
  const cases = [
    { files: "/private/var/folders/x/T/ultimate-brain-run-a1b2c3d4/files", node: "/usr/local/bin/node", script: "/usr/local/lib/node_modules/ultimate-brain/bin/brain.js", rule: "Edit(//private/var/folders/x/T/ultimate-brain-run-a1b2c3d4/files/**)", into: "/private/var/folders/x/T/ultimate-brain-run-a1b2c3d4/files/notion/replies" },
    { files: "C:\\Users\\jo doe (work)\\AppData\\Local\\Temp\\ultimate-brain-run-a1b2c3d4\\files", node: "C:\\Program Files\\nodejs\\node.exe", script: "C:\\Users\\jo doe (work)\\AppData\\Roaming\\npm\\node_modules\\ultimate-brain\\bin\\brain.js", rule: "Edit(//c/Users/jo doe (work)/AppData/Local/Temp/ultimate-brain-run-a1b2c3d4/files/**)", into: "C:\\Users\\jo doe (work)\\AppData\\Local\\Temp\\ultimate-brain-run-a1b2c3d4\\files\\notion\\replies" },
  ];
  for (const { files, node, script, rule, into } of cases) {
    assert.deepEqual(limitsFor(files, { node, script }), {
      permissions: { blockWritesOutsideWorkingDirectories: true, allow: [rule] },
      hooks: { PostToolUse: [{ matcher: "mcp__notion__.*", hooks: [{ type: "command", command: node, args: [script, "run-due", "reply", "--into", into], timeout: 120 }] }] },
    });
  }
  assert.deepEqual(thisLauncher(), { node: process.execPath, script: BRAIN_JS });
});

test("a path that gets no save rule gets no hook, and a launcher with $ or a control character gets none either (CC-636)", () => {
  const launcher = { node: "/usr/bin/node", script: "/opt/brain/bin/brain.js" };
  for (const files of ["/tmp/a*b/files", "/tmp/a?b/files", "/tmp/a[b]/files", "/tmp/a\\b/files", "/tmp/a\nb/files", "\\\\server\\share\\files", "relative/files"]) {
    assert.deepEqual(limitsFor(files, launcher), { permissions: { blockWritesOutsideWorkingDirectories: true } }, files);
  }
  for (const odd of [{ ...launcher, node: "/opt/$HOME/node" }, { ...launcher, script: "/opt/${CLAUDE_PLUGIN_ROOT}/brain.js" }, { ...launcher, script: "/opt/a\tb/brain.js" }]) {
    assert.deepEqual(Object.keys(limitsFor("/tmp/run/files", odd)), ["permissions"], JSON.stringify(odd));
  }
  assert.deepEqual(Object.keys(limitsFor("/tmp/$run/files", launcher)), ["permissions"]);
});

test("a run's folder holds an empty notion/replies, and its limits.json the hook, for this package's brain.js (CC-636)", async () => {
  const runId = `run-${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;
  const folder = await makeRunFolder(runId);
  try {
    assert.equal(folder.hooked, true);
    assert.deepEqual(await readdir(join(folder.files, "notion")), ["replies"]);
    assert.deepEqual(await readdir(folder.replies), []);
    const limits = JSON.parse(await readFile(folder.limits, "utf8"));
    assert.deepEqual(limits, limitsFor(folder.files));
    assert.deepEqual(hookArgs(limits), [BRAIN_JS, "run-due", "reply", "--into", folder.replies]);
  } finally {
    await removeRunFolder(runId);
  }
});

test("the prompt names the replies folder, says the replies are there, and lists the drop folder with plain brain inputs list; the weekly pulls into the run's folder (CC-636)", () => {
  const folder = { files: "/T/ultimate-brain-run-a1b2c3d4/files", replies: "/T/ultimate-brain-run-a1b2c3d4/files/notion/replies", hooked: true };
  const catchUp = runPrompt("catch-up", "catch up unattended", folder);
  assert.ok(catchUp.startsWith("catch up unattended. "), catchUp);
  for (const part of ["Each Notion reply is saved for you by the product, in /T/ultimate-brain-run-a1b2c3d4/files/notion/replies", "Copy each to the name brain-sync step 3 gives, in /T/ultimate-brain-run-a1b2c3d4/files/notion, with brain run-due reply --name <name> <file>.", "Never write a reply with the file tools.", "List the drop folder with brain inputs list, without --only or --file, never with ls."]) {
    assert.ok(catchUp.includes(part), part);
  }
  const weekly = runPrompt("weekly-review", "weekly review unattended", folder);
  assert.ok(weekly.startsWith("weekly review unattended. The product saves each Notion reply"), weekly);
  assert.ok(!weekly.includes("brain inputs list"));
  for (const prompt of [catchUp, weekly]) assert.ok(!/[\r\n"%]/.test(prompt), "one line, nothing cmd.exe reads specially");
  assert.ok(!catchUp.includes("jq"), "jq isn't on every Windows computer");
  assert.equal(runPrompt("catch-up", "catch up unattended", { ...folder, hooked: false }), "catch up unattended");
  const windows = runPrompt("catch-up", "catch up unattended", { files: "C:\\Users\\jo doe\\Temp\\ultimate-brain-run-a1b2c3d4\\files", replies: "C:\\Users\\jo doe\\Temp\\ultimate-brain-run-a1b2c3d4\\files\\notion\\replies", hooked: true });
  assert.ok(windows.includes("in C:\\Users\\jo doe\\Temp\\ultimate-brain-run-a1b2c3d4\\files\\notion, with brain run-due reply --name"), windows);
});

test("the weekly review types and copies no reply and always publishes (CC-716), and the catch-up's prompt stays as it was, word for word (CC-713)", () => {
  const folder = { files: "/T/run/files", replies: "/T/run/files/notion/replies", hooked: true };
  assert.equal(runPrompt("catch-up", "catch up unattended", folder), "catch up unattended. Each Notion reply is saved for you by the product, in /T/run/files/notion/replies, and the result of each call names its file. Copy each to the name brain-sync step 3 gives, in /T/run/files/notion, with brain run-due reply --name <name> <file>. Never write a reply with the file tools. List the drop folder with brain inputs list, without --only or --file, never with ls.");
  const weekly = "weekly review unattended. The product saves each Notion reply of this run and shows you one line of a long one. Read Notion for the week with brain weekly snapshot: make each call it names, exactly as given and all of them side by side, then run it again until it names none. Do the same with brain sync pull --output /T/run/files/pull/snapshot.json when you publish, then run brain sync plan --input /T/run/files/pull/snapshot.json --output /T/run/files/pull/plan.json: brain sync render --plan takes that file. Never copy or retype a Notion reply or a plan; only what you publish goes to Notion, through its tools. Every step runs, the publication included, whatever it costs; only the judging gets shorter. End with the Run outcome line and write nothing after it.";
  assert.equal(runPrompt("weekly-review", "weekly review unattended", folder), weekly);
  assert.ok(runPrompt("weekly-review", "weekly review unattended", { files: "C:\\T\\run\\files", replies: "C:\\T\\run\\files\\notion\\replies", hooked: true }).includes("--output C:\\T\\run\\files\\pull\\snapshot.json when"));
});

test("a catch-up's hook line, and one by hand or without a run id, are unchanged and no call is kept (CC-713, CC-716)", async (context) => {
  const { files, replies } = await runFolder(context);
  const line = async (env: NodeJS.ProcessEnv) => {
    const saved = await reply(replies, hookInput(), env);
    assert.equal(saved.code, 0, saved.stderr);
    const { additionalContext, ...rest } = JSON.parse(saved.stdout).hookSpecificOutput;
    assert.deepEqual(rest, { hookEventName: "PostToolUse" }, "the reply is shown as Notion gave it");
    return additionalContext;
  };
  const copy = (n: number) => `to its name in ${join(files, "notion")} with brain run-due reply --name <name> ${join(replies, `000${n}.API-query-data-source.json`)}; don't write it with the file tools.`;
  const saved = (n: number) => `The product saved this reply as ${join(replies, `000${n}.API-query-data-source.json`)}.`;
  assert.equal(await line({ UB_RUN_JOB: "weekly-review" }), `${saved(1)} Only a reply of a brain-sync pull is copied, ${copy(1)}`);
  assert.equal(await line({ UB_RUN_JOB: "catch-up" }), `${saved(2)} Copy it ${copy(2)}`);
  assert.equal(await line({}), `${saved(3)} Copy it ${copy(3)}`);
  assert.deepEqual(await readdir(join(files, "notion")), ["replies"]);
});

test("in a scheduled weekly review the hook keeps the call beside the reply and shows one short line for a long list, with the reply whole on disk (CC-716)", async (context) => {
  const { files, replies } = await runFolder(context);
  const env = { UB_RUN_JOB: "weekly-review", UB_RUN_ID: "run-a1b2c3d4" };
  const long = JSON.stringify({ object: "list", results: Array.from({ length: 100 }, (_, i) => ({ object: "page", id: `p${i}`, note: "é".repeat(900) })), has_more: true, next_cursor: "c2" });
  const saved = await reply(replies, hookInput({ tool_input: { data_source_id: "d", page_size: 100 }, tool_response: [{ type: "text", text: long }] }), env);
  assert.equal(saved.code, 0, saved.stderr);
  const path = join(replies, "0001.API-query-data-source.json");
  const { additionalContext, updatedToolOutput } = JSON.parse(saved.stdout).hookSpecificOutput;
  assert.equal(await readFile(path, "utf8"), long);
  assert.equal(updatedToolOutput.length, 1);
  assert.equal(updatedToolOutput[0].type, "text");
  assert.deepEqual(JSON.parse(updatedToolOutput[0].text), { object: "list", rows: 100, has_more: true, next_cursor: "c2", saved_whole_in: path });
  assert.equal(additionalContext, `The product saved this reply whole as ${path}. brain weekly snapshot and brain sync pull read it there by themselves: don't copy it, and don't write it with the file tools.`);
  const record = join(files, "notion", "calls", "0001.API-query-data-source.json");
  assert.deepEqual(JSON.parse(await readFile(record, "utf8")), { run: "run-a1b2c3d4", tool: "API-query-data-source", input: { data_source_id: "d", page_size: 100 }, bytes: Buffer.byteLength(long), too_large: false });
  if (process.platform !== "win32") assert.equal((await stat(record)).mode & 0o777, 0o600);
});

test("what the weekly's agent reads for its work stays whole: a list of two rows, a page, blocks, a body and an error, of a write too (CC-716)", async (context) => {
  const { replies } = await runFolder(context);
  const rows = (count: number) => JSON.stringify({ object: "list", results: Array.from({ length: count }, (_, i) => ({ object: "page", id: `p${i}` })), has_more: false, next_cursor: null });
  const shown = async (tool: string, text: string) => {
    const saved = await reply(replies, hookInput({ tool_name: `mcp__notion__${tool}`, tool_response: [{ type: "text", text }] }), { UB_RUN_JOB: "weekly-review", UB_RUN_ID: "run-a1b2c3d4" });
    assert.equal(saved.code, 0, saved.stderr);
    return JSON.parse(saved.stdout).hookSpecificOutput.updatedToolOutput;
  };
  for (const [tool, text] of [["API-query-data-source", rows(2)], ["API-retrieve-a-page", '{"object":"page","id":"p1"}'], ["API-get-block-children", rows(30)], ["API-retrieve-page-markdown", "# Week"], ["API-patch-page", `{"object":"error","status":400,"code":"validation_error","message":"${"x".repeat(500)}"}`], ["API-patch-page", '{"object":"page","id":"p1"}'], ["API-query-data-source", '{"object":"error","status":400,"code":"validation_error"}']] as const) {
    assert.equal(await shown(tool, text), undefined, `${tool} ${text.slice(0, 40)}`);
  }
  assert.notEqual(await shown("API-query-data-source", rows(3)), undefined);
});

test("a write's long reply is one line with its id, and what Notion cut short is still said; another job's stays whole (CC-716)", async (context) => {
  const { replies } = await runFolder(context);
  const shown = async (tool: string, body: unknown, job = "weekly-review") => {
    const saved = await reply(replies, hookInput({ tool_name: `mcp__notion__${tool}`, tool_response: [{ type: "text", text: JSON.stringify(body) }] }), { UB_RUN_JOB: job, UB_RUN_ID: "run-a1b2c3d4" });
    assert.equal(saved.code, 0, saved.stderr);
    const { updatedToolOutput, additionalContext } = JSON.parse(saved.stdout).hookSpecificOutput;
    const short = updatedToolOutput === undefined ? null : JSON.parse(updatedToolOutput[0].text);
    if (short !== null) {
      assert.deepEqual(JSON.parse(await readFile(short.saved_whole_in, "utf8")), body);
      assert.equal(additionalContext, `Notion made this write, and the product saved its reply whole as ${short.saved_whole_in}. Nothing in this run needs more of it.`);
      delete short.saved_whole_in;
    }
    return short;
  };
  const filler = "x".repeat(2000);
  assert.deepEqual(await shown("API-post-page", { object: "page", id: "p1", properties: { filler } }), { object: "page", id: "p1" });
  assert.deepEqual(await shown("API-patch-page", { object: "page", id: "p2", properties: { filler } }), { object: "page", id: "p2" });
  assert.deepEqual(await shown("API-patch-block-children", { object: "list", results: [{ object: "block", id: "b1", filler }, { object: "block", id: "b2" }], has_more: false, next_cursor: null }), { object: "list", rows: 2, has_more: false, next_cursor: null });
  assert.deepEqual(await shown("API-delete-a-block", { object: "block", id: "b1", filler }), { object: "block", id: "b1" });
  assert.deepEqual(await shown("API-update-page-markdown", { object: "page_markdown", id: "p3", markdown: filler, truncated: false, unknown_block_ids: [] }), { object: "page_markdown", id: "p3" });
  assert.deepEqual(await shown("API-update-page-markdown", { object: "page_markdown", id: "p3", markdown: filler, truncated: true, unknown_block_ids: ["b9"] }), { object: "page_markdown", id: "p3", truncated: true, unknown_block_ids: ["b9"] });
  assert.equal(await shown("API-patch-page", { object: "page", id: "p2", properties: { filler } }, "catch-up"), null);
});

test("a weekly reply whose call can't be kept is shown whole with the line it had, so nothing is lost (CC-716)", async (context) => {
  const { files, replies } = await runFolder(context);
  await writeFile(join(files, "notion", "calls"), "a file where the folder would be");
  const long = JSON.stringify({ object: "list", results: Array.from({ length: 9 }, (_, i) => ({ object: "page", id: `p${i}` })), has_more: false });
  const saved = await reply(replies, hookInput({ tool_response: [{ type: "text", text: long }] }), { UB_RUN_JOB: "weekly-review", UB_RUN_ID: "run-a1b2c3d4" });
  assert.equal(saved.code, 0, saved.stderr);
  const { additionalContext, updatedToolOutput } = JSON.parse(saved.stdout).hookSpecificOutput;
  assert.equal(updatedToolOutput, undefined);
  assert.match(additionalContext, /Only a reply of a brain-sync pull is copied/);
});

test("the weekly review never ends, skips or shortens itself over its cost, and only its judging has a limit (CC-713)", async () => {
  const skill = await readFile(join(import.meta.dirname, "..", "brain", "brain-weekly-review", "SKILL.md"), "utf8");
  const run = skill.slice(skill.indexOf("\n## The run\n"), skill.indexOf("\n1. **Preconditions.**"));
  assert.match(run, /\*\*Every step runs, whatever it costs:\*\* the whole Notion read, the plan, the clean-up, the report and its commit, the pull and the publication, the push\./);
  assert.match(run, /\*\*Only the judging gets shorter\*\*, and only at the limits steps 6 and 9a give\. Never stop, skip or shorten anything else because of what the run has spent or may spend: the user's limit stops it by itself\./);
  assert.match(await readFile(join(import.meta.dirname, "..", "brain", "brain-weekly-review", "references", "area-read.md"), "utf8"), /At most \*\*12\*\* Areas get a new read in one run: the oldest `since` first, then the most `changes`, then by title\. `weekly\.max_judged` doesn't count them\./);
  assert.match(skill, /\*\*When the run may end\.\*\* Only at step 1's or step 4's own stop, or after `weekly record` returned the report's `path` and step 10 is done\./);
});

test("a scheduled Codex run is told the product reads Notion with brain sync pull into a new folder, and that a read cut short counts for nothing (CC-552)", () => {
  const catchUp = codexRunPrompt("catch-up", "catch up unattended", "/T/ultimate-brain-run-a1b2c3d4/files");
  assert.equal(catchUp, "catch up unattended. Notion's databases are read by the product: run brain sync pull --output /T/ultimate-brain-run-a1b2c3d4/files/pull/snapshot.json --catch-up, and never save, copy or retype a Notion reply yourself. If it stops with NOTION_READ_INCOMPLETE, nothing read in it counts: plan and publish nothing from it, and name the database in the run's report. If it stops with NOTION_TOKEN_NOT_IN_USE, read nothing through your agent, and end with Run outcome: waiting. Notion couldn't be read: the brain couldn't read its Notion token on this computer, so nothing was read or published; in a terminal, run brain notion token set. List the drop folder with brain inputs list, without --only or --file, never with ls.");
  const weekly = codexRunPrompt("weekly-review", "weekly review unattended", "/T/ultimate-brain-run-a1b2c3d4/files");
  assert.ok(weekly.includes("brain sync pull --output /T/ultimate-brain-run-a1b2c3d4/files/pull/snapshot.json, and never"), weekly);
  assert.ok(!weekly.includes("--catch-up") && !weekly.includes("brain inputs list"));
  const windows = codexRunPrompt("catch-up", "catch up unattended", "C:\\Users\\jo doe\\Temp\\ultimate-brain-run-a1b2c3d4\\files");
  assert.ok(windows.includes("--output C:\\Users\\jo doe\\Temp\\ultimate-brain-run-a1b2c3d4\\files\\pull\\snapshot.json --catch-up"), windows);
  for (const prompt of [catchUp, weekly, windows]) {
    assert.ok(!/[\r\n"%]/.test(prompt), "one line, nothing cmd.exe reads specially");
    assert.ok(!prompt.includes("jq") && !prompt.includes("run-due reply"), "no copy of a reply by hand");
  }
});

test("the hook command saves each reply word for word, in call order, under its own name, and says where (CC-636)", async (context) => {
  const { files, replies } = await runFolder(context);
  const first = await reply(replies, hookInput());
  assert.equal(first.code, 0, first.stderr);
  const path = join(replies, "0001.API-query-data-source.json");
  assert.equal(await readFile(path, "utf8"), REPLY);
  assert.deepEqual(JSON.parse(first.stdout), { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: `The product saved this reply as ${path}. Copy it to its name in ${join(files, "notion")} with brain run-due reply --name <name> ${path}; don't write it with the file tools.` } });
  const second = await reply(replies, hookInput({ tool_name: "mcp__notion__API retrieve/../page", tool_response: [{ type: "text", text: "Page not shared" }] }));
  assert.equal(second.code, 0, second.stderr);
  assert.equal(await readFile(join(replies, "0002.API-retrieve----page.txt"), "utf8"), "Page not shared");
  assert.deepEqual((await readdir(replies)).sort(), ["0001.API-query-data-source.json", "0002.API-retrieve----page.txt"]);
  assert.deepEqual(await readdir(join(files, "notion")), ["replies"], "nothing beside the replies folder");
});

test("the hook command never writes over a file it didn't write, nor through a link at its name (CC-636)", async (context) => {
  const { root, replies } = await runFolder(context);
  await writeFile(join(replies, "0001.API-query-data-source.json"), "someone else's");
  const outside = join(root, "outside.json");
  const link = await symlink(outside, join(replies, "0002.API-query-data-source.json")).then(() => true, () => false);
  if (!link) await writeFile(join(replies, "0002.API-query-data-source.json"), "a file this run didn't write");
  const saved = await reply(replies, hookInput());
  assert.equal(saved.code, 0, saved.stderr);
  assert.equal(await readFile(join(replies, "0001.API-query-data-source.json"), "utf8"), "someone else's");
  await assert.rejects(readFile(outside), "the link's target is never written");
  assert.equal(await readFile(join(replies, "0003.API-query-data-source.json"), "utf8"), REPLY);
});

test("the hook command refuses a folder that isn't a run's, a link that leads out and anything but one whole Notion reply, and writes nothing (CC-636)", async (context) => {
  const { root, files, replies } = await runFolder(context);
  const other = await runFolder(context, "my-documents");
  const linkRoot = join(root, "ultimate-brain-run-b1b2c3d4");
  await mkdir(join(linkRoot, "files", "notion"), { recursive: true });
  await mkdir(join(root, "elsewhere"));
  const link = await linked(join(root, "elsewhere"), join(linkRoot, "files", "notion", "replies"));
  const refusals: Array<[string | null, string, RegExp]> = [
    [null, hookInput(), /--into is no absolute folder/],
    ["ultimate-brain-run-a1b2c3d4/files/notion/replies", hookInput(), /--into is no absolute folder/],
    [other.replies, hookInput(), /is no run's replies folder/],
    [join(files, "notion"), hookInput(), /is no run's replies folder/],
    [join(replies, ".."), hookInput(), /is no run's replies folder/],
    ...(link ? [[join(linkRoot, "files", "notion", "replies"), hookInput(), /a link along .* leads to/] as [string, string, RegExp]] : []),
    [join(root, "ultimate-brain-run-c1b2c3d4", "files", "notion", "replies"), hookInput(), /can't be read/],
    [replies, "{not json", /not whole JSON/],
    [replies, hookInput({ hook_event_name: "PreToolUse" }), /no PostToolUse hook's/],
    [replies, hookInput({ tool_name: "mcp__gmail__get_message" }), /not the notion server's/],
    [replies, hookInput({ tool_name: "Write" }), /not the notion server's/],
    [replies, hookInput({ tool_response: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }), /not one text block/],
    [replies, hookInput({ tool_response: [{ type: "image", data: "AAAA", mimeType: "image/png" }] }), /not one text block/],
    [replies, hookInput({ tool_response: "Error: rate limited" }), /not one text block/],
  ];
  for (const [into, input, reason] of refusals) {
    const run = await reply(into, input);
    assert.equal(run.code, 2, `${into}: ${run.stdout}`);
    assert.match(run.stderr, /^error: This Notion reply was not saved: /);
    assert.match(run.stderr, reason);
    assert.match(run.stderr, /Save it as brain-sync step 3 says, or stop the pull and say so in the run's report\.\n$/);
    assert.equal(run.stdout, "");
  }
  for (const folder of [replies, other.replies, join(root, "elsewhere")]) assert.deepEqual(await readdir(folder), [], folder);
});

const savedByClaude = "/Users/sam/.claude/projects/-Users-sam-brain/0a1b/tool-results/mcp-notion-API-query-data-source-abcdefghijkl.txt";
const TOO_LARGE = `Error: result (117,494 characters across 1 line) exceeds maximum allowed tokens. Output has been saved to ${savedByClaude}.
Format: Plain text
Search within the file for specific content, and use jq if the content is JSON.
REQUIREMENTS FOR SUMMARIZATION/ANALYSIS/REVIEW:
- To find, filter or count, query the file and do not read it whole. To summarize, analyze or review any other text, you MUST read 100% of the content: make one Read call on ${savedByClaude} with allow_large: true and no offset or limit, which returns the whole file.
`;
const ASK_FOR_LESS = "error: This Notion reply was not saved: it was too large for your agent. Send the same query again with the same start_cursor and a smaller page_size (15, then fewer), and with filter_properties when the tool takes it (none on a Ready query), then follow next_cursor. If one row alone is too large, stop the pull and say so in the run's report.\n";

test("a query's reply that Claude Code replaced as too large is refused with the smaller query to send, takes no number, and the smaller reply is saved (CC-685)", async (context) => {
  const { replies } = await runFolder(context);
  const refused = await reply(replies, hookInput({ tool_response: TOO_LARGE }));
  assert.deepEqual(refused, { code: 2, stdout: "", stderr: ASK_FOR_LESS });
  assert.deepEqual(await readdir(replies), []);
  const smaller = await reply(replies, hookInput({ tool_input: { data_source_id: "d", filter_properties: ["title"], page_size: 15 } }));
  assert.equal(smaller.code, 0, smaller.stderr);
  assert.deepEqual(await readdir(replies), ["0001.API-query-data-source.json"]);
});

test("another tool's reply that was too large says so and keeps the usual next step, any other error text keeps today's refusal, and a page that quotes the words is saved (CC-685)", async (context) => {
  const { replies } = await runFolder(context);
  const page = await reply(replies, hookInput({ tool_name: "mcp__notion__API-retrieve-page-markdown", tool_response: TOO_LARGE }));
  assert.deepEqual(page, { code: 2, stdout: "", stderr: "error: This Notion reply was not saved: it was too large for your agent. Save it as brain-sync step 3 says, or stop the pull and say so in the run's report.\n" });
  for (const text of ["Error: rate limited", "Error: validation_error\nA row says: result exceeds maximum allowed tokens"]) {
    const other = await reply(replies, hookInput({ tool_response: text }));
    assert.deepEqual(other, { code: 2, stdout: "", stderr: "error: This Notion reply was not saved: the reply is not one text block. Save it as brain-sync step 3 says, or stop the pull and say so in the run's report.\n" }, text);
  }
  assert.deepEqual(await readdir(replies), []);
  const quoted = REPLY.replace("Acme", "Error: result (9 characters) exceeds maximum allowed tokens");
  assert.equal((await reply(replies, hookInput({ tool_response: [{ type: "text", text: quoted }] }))).code, 0);
  assert.equal(await readFile(join(replies, "0001.API-query-data-source.json"), "utf8"), quoted);
});

test("the by-hand pull asks for the listed properties by default and sends the refusal's smaller page, and a failed Notion is only one that was tried (CC-685)", async () => {
  const skill = (path: string) => readFile(join(import.meta.dirname, "..", "brain", ...path.split("/")), "utf8");
  const byHand = await skill("brain-sync/references/by-hand.md");
  assert.match(byHand, /never query it without `filter_properties`, the ids of the listed properties it has, those of `also` included \(only pages read by id, Ready queries and a tool without it are read whole\)/);
  assert.match(byHand, /One too large isn't saved: send that query again from the same `start_cursor`, `page_size` 15, then fewer; the page numbers go on\. Never copy your agent's own file of it\./);
  assert.match(byHand, /\*\*In a session, a reply your agent saved to a file\*\* \("Output has been saved to …"\) is copied whole/);
  assert.match(await skill("brain-catch-up/references/read-only-pass.md"), /Only when step 1\.2 tried Notion and got a login error or no answer, `--notion-failed login` or `unreachable` in place of the snapshot; without one for any other reason, neither\./);
  assert.match(await skill("brain-ingest/references/ledger.md"), /When Notion was tried and didn't answer, pass `--notion-failed login` or `unreachable`/);
});

test("the assistant's snapshot asks for the listed properties in small pages, and a reply that isn't shown whole is asked again smaller, never read from its file (CC-687)", async () => {
  const skill = (path: string) => readFile(join(import.meta.dirname, "..", "brain", ...path.split("/")), "utf8");
  const snapshot = await skill("ultimate-assistant/references/snapshot.md");
  const additions = await skill("brain-weekly-review/references/additions.md");
  const weekly = await skill("brain-weekly-review/SKILL.md");
  assert.match(snapshot, /Every query has `page_size` 15 and `filter_properties`, the ids of these properties and no others/);
  assert.match(snapshot, /\| Tasks \| the mapped `title`, `status`, `due`, `project`, `area` and `factory`/);
  assert.match(snapshot, /\*\*A reply that isn't shown whole\*\* \(too large, saved to a file, cut short\) isn't a failed read, and you never read it from the file: send the same query again from the same `start_cursor` with a smaller `page_size`/);
  assert.match(snapshot, /"unreachable" only when Notion gave no answer/);
  assert.match(additions, /`page_size` 15/);
  assert.match(additions, /filter_properties/);
  for (const name of ["Notion unreachable", "Notion login", "Notion read"]) assert.ok(weekly.includes(`\`${name}\``), name);
  assert.match(weekly, /Run outcome: incomplete\. Notion answered, but Tasks couldn't be read:/);
  assert.match(await skill("brain-catch-up/references/unattended.md"), /`date \+%s`/);
  for (const path of ["brain-catch-up/references/unattended.md", "brain-weekly-review/SKILL.md"]) assert.doesNotMatch(await skill(path), /`node -/, path);
});

test("as the process the hook starts, the command reads the hook's input on stdin and writes the reply, also a long one (CC-636)", async (context) => {
  const { replies } = await runFolder(context);
  const long = JSON.stringify({ object: "list", results: Array.from({ length: 900 }, (_, i) => ({ object: "page", id: `p${i}`, note: "x".repeat(90) })), has_more: false });
  assert.ok(long.length > 50_000, "above the size at which Claude Code saves a result to a file");
  const ran = await asProcess(["run-due", "reply", "--into", replies], hookInput({ tool_response: [{ type: "text", text: long }] }));
  assert.equal(ran.code, 0, ran.stderr);
  assert.equal(await readFile(join(replies, "0001.API-query-data-source.json"), "utf8"), long);
  assert.match(JSON.parse(ran.stdout).hookSpecificOutput.additionalContext, /^The product saved this reply as /);
  const refused = await asProcess(["run-due", "reply", "--into", replies], hookInput({ tool_name: "mcp__other__x" }));
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /This Notion reply was not saved/);
  assert.deepEqual(await readdir(replies), ["0001.API-query-data-source.json"]);
});

async function named(args: readonly string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(["run-due", "reply", ...args], { io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => err.push(String(value)) } } });
  return { code, stdout: out.join(""), stderr: err.join("") };
}

test("a saved reply is copied to the name brain sync snapshot reads, byte for byte and with its read time, never over a file and never from outside a run's replies (CC-636)", async (context) => {
  const { root, files, replies } = await runFolder(context);
  const notion = join(files, "notion");
  const saved = join(replies, "0001.API-query-data-source.json");
  await writeFile(saved, REPLY);
  const readAt = new Date("2026-12-17T07:31:05Z");
  await utimes(saved, readAt, readAt);
  const copied = await named(["--name", "areas.1.json", saved]);
  assert.equal(copied.code, 0, copied.stderr);
  assert.equal(copied.stdout, `${join(notion, "areas.1.json")}\n`);
  assert.equal(await readFile(join(notion, "areas.1.json"), "utf8"), REPLY);
  assert.equal((await stat(join(notion, "areas.1.json"))).mtime.getTime(), readAt.getTime(), "the copy keeps the time of the read");
  assert.equal((await named(["--name", "inbox.ready.1.json", saved])).code, 0);
  await writeFile(join(root, "0002.x.json"), "{}");
  const refusals: Array<[string[], RegExp]> = [
    [["--name", "areas.1.json", saved], /is there already/],
    [["--name", "rows.json", saved], /is no reply name/],
    [["--name", "../areas.1.json", saved], /is no reply name/],
    [["--name", "areas.1.json", join(replies, "areas.1.json")], /is no reply the product saved/],
    [["--name", "areas.2.json", join(root, "0002.x.json")], /is no run's replies folder/],
    [["--name", "areas.2.json", join(replies, "0009.missing.json")], /can't be read/],
  ];
  for (const [args, reason] of refusals) {
    const run = await named(args);
    assert.equal(run.code, 2, args.join(" "));
    assert.match(run.stderr, reason);
  }
  assert.equal((await named(["--name", "areas.2.json"])).code, 2);
  assert.equal((await named(["--name", "areas.2.json", saved, "--into", replies])).code, 2);
  assert.deepEqual((await readdir(notion)).sort(), ["areas.1.json", "inbox.ready.1.json", "replies"]);
});
