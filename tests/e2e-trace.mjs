import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function callTrace(dir, calls) {
  const lines = calls.flatMap(({ command, file, output = "ok", error = false }, at) => [
    { type: "assistant", message: { content: [{ type: "tool_use", id: `t${at}`, name: file ? "Read" : "Bash", input: file ? { file_path: file } : { command } }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: `t${at}`, content: output, is_error: error }] } },
  ]);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "trace.jsonl"), lines.map((line) => JSON.stringify(line)).join("\n"));
}
