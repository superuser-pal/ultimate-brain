import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const READER_OUT = "brain-reader couldn't be started: its process ended before it began";

export function readerOutHook(named) {
  const command = [process.execPath, resolve(fileURLToPath(import.meta.url)), ...named].map((part) => `"${part.replaceAll("\\", "/")}"`).join(" ");
  return { PreToolUse: [{ matcher: "Agent|Task", hooks: [{ type: "command", command }] }] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { tool_input: input } = JSON.parse(readFileSync(0, "utf8"));
  const asked = JSON.stringify(input ?? {});
  if (process.argv.slice(2).some((id) => asked.includes(id))) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: READER_OUT } }));
  }
}
