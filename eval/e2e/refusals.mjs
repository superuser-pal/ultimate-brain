import { spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { limitsFor } from "../../src/lib/run-folder.ts";
import { OFFERED } from "./lib/scheduled.mjs";

const RECORD = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "tests", "fixtures", "run-refusals.json");
const LIMIT_MS = 5 * 60_000;
const DENIED = /^Permission to use \w+ has been denied/;

function madeUpModel(calls, results) {
  return createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      if (!request.url.startsWith("/v1/messages") || request.url.includes("count_tokens")) {
        response.writeHead(200, { "content-type": "application/json" });
        return response.end(JSON.stringify({ input_tokens: 1 }));
      }
      const answered = (body.messages ?? []).flatMap((message) => (Array.isArray(message.content) ? message.content : [])).filter((part) => part.type === "tool_result");
      for (const { tool_use_id: id, content, is_error: error } of answered) results[Number(id.slice(6))] = { error: error === true, text: typeof content === "string" ? content : (content ?? []).map((part) => part.text ?? "").join("") };
      const next = (body.tools ?? []).some((tool) => tool.name === "Bash") ? calls[answered.length] : undefined;
      const block = next === undefined ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${answered.length}`, name: next.name, input: {} };
      const delta = next === undefined ? { type: "text_delta", text: "Run outcome: complete. Done." } : { type: "input_json_delta", partial_json: JSON.stringify(next.input) };
      const events = [
        ["message_start", { message: { id: `msg_${answered.length}`, type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }],
        ["content_block_start", { index: 0, content_block: block }], ["content_block_delta", { index: 0, delta }], ["content_block_stop", { index: 0 }],
        ["message_delta", { delta: { stop_reason: next === undefined ? "end_turn" : "tool_use", stop_sequence: null }, usage: { output_tokens: 1 } }], ["message_stop", {}],
      ];
      response.writeHead(200, { "content-type": "text/event-stream" });
      for (const [type, data] of events) response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      response.end();
    });
  });
}

export async function askRealClaude({ claude = "claude", calls, cwd, files, weekly, home, limits, path, env = {} }) {
  const results = [];
  const server = madeUpModel(calls, results);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const args = ["-p", "go", "--model", "claude-sonnet-5-5", "--permission-mode", "dontAsk", "--settings", limits, "--add-dir", files, weekly, "--allowedTools", ...OFFERED];
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(claude, args, {
        cwd, stdio: ["ignore", "ignore", "inherit"], timeout: LIMIT_MS,
        env: { HOME: home, PATH: path, TMPDIR: tmpdir(), CLAUDE_CONFIG_DIR: join(home, ".claude"), ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: "made-up-key", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", ...env },
      });
      child.on("error", reject);
      child.on("close", resolve);
    });
  } finally {
    server.close();
    server.closeAllConnections();
  }
  if (results.length !== calls.length) throw new Error(`Claude Code answered ${results.length} of ${calls.length} calls`);
  return results.map((result, index) => ({ ...result, call: calls[index], refused: DENIED.test(result.text) }));
}

async function recordRefusals() {
  const held = JSON.parse(readFileSync(RECORD, "utf8"));
  const root = realpathSync(mkdtempSync(join(tmpdir(), "ub-e2e-refusals-")));
  try {
    const at = Object.fromEntries(["bin", "home", "brain", "files", "weekly"].map((name) => [name, join(root, name)]));
    for (const folder of [...Object.values(at), join(at.files, "pull")]) mkdirSync(folder, { recursive: true });
    writeFileSync(join(at.bin, "brain"), "#!/bin/sh\necho '{}'\n");
    chmodSync(join(at.bin, "brain"), 0o755);
    for (const file of [join(at.files, "pull", "snapshot.json"), join(at.files, "a.txt"), join(at.brain, "note.md")]) writeFileSync(file, "{}\n");
    execFileSync("git", ["init", "-q", at.brain]);
    const limits = join(root, "limits.json");
    writeFileSync(limits, JSON.stringify({ permissions: limitsFor(at.files).permissions }));
    const calls = held.commands.map(({ command }) => ({ name: "Bash", input: { command: command.replace(/<(files|weekly|home|brain)>/g, (_, name) => at[name]), description: "check" } }));
    const answers = await askRealClaude({ calls, cwd: at.brain, files: at.files, weekly: at.weekly, home: at.home, limits, path: [at.bin, process.env.PATH].join(delimiter) });
    const version = execFileSync("claude", ["--version"], { encoding: "utf8" }).trim();
    writeFileSync(RECORD, `${JSON.stringify({ claude: version, platform: process.platform, commands: held.commands.map(({ command }, index) => ({ command, refused: answers[index].refused })) }, null, 2)}\n`);
    process.stdout.write(`${answers.filter((answer) => answer.refused).length} of ${answers.length} commands refused by ${version}\n`);
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await recordRefusals();
