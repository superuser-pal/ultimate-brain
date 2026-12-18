import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PULL_COMMAND = "brain sync pull *";
export const PULL_ALONE = "Nothing ran. In this session brain sync pull runs only as this whole command, with nothing before it, after it or piped: brain sync pull --output <file> [--catch-up | --ready] [--brain .] [--json]. Run it alone from the brain's folder, then go on. To search for these words, use the Grep tool.";

const WORD = /"[^"$`\\\n]*"|'[^'\n]*'|[\w./:@%+=,-]+/.source;
const ALONE = new RegExp(`^brain sync pull(?: (?:${WORD}))+$`);
const realOf = (path) => { try { return realpathSync(path); } catch { return path; } };
const names = (command) => /sync\s+pull/i.test(command.replace(/\\\r?\n/g, "").replace(/["'\\]/g, ""));

function alone(command, cwd, brain) {
  if (!ALONE.test(command)) return false;
  const words = command.match(new RegExp(WORD, "g")).slice(3).map((word) => word.replace(/^(["'])(.*)\1$/, "$2"));
  const roots = [brain, realOf(brain)].map((path) => resolve(path));
  const isBrain = (path) => (path === "." ? typeof cwd === "string" && roots.includes(resolve(cwd)) : isAbsolute(path ?? "") && roots.includes(resolve(path)));
  let output = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === "--json" || word === "--catch-up" || word === "--ready") continue;
    if (word === "--brain") { if (!isBrain(words[++i])) return false; }
    else if (word === "--output") { const file = words[++i]; if (file === undefined || file.startsWith("-") || /[$`]/.test(file)) return false; output++; }
    else return false;
  }
  return output === 1;
}

export function allowProgramPull(settings, brain) {
  const command = [process.execPath, resolve(fileURLToPath(import.meta.url)), brain].map((part) => `"${part.replaceAll("\\", "/")}"`).join(" ");
  return {
    ...settings,
    sandbox: { ...settings.sandbox, excludedCommands: [PULL_COMMAND] },
    hooks: { ...settings.hooks, PreToolUse: [...(settings.hooks?.PreToolUse ?? []), { matcher: "Bash", hooks: [{ type: "command", command }] }] },
  };
}

export function answerTo({ hook_event_name: event, tool_input: input, cwd }, brain) {
  if (event !== "PreToolUse") return null;
  return names(String(input?.command ?? "")) && !alone(input.command, cwd, brain) ? { permissionDecision: "deny", permissionDecisionReason: PULL_ALONE } : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const asked = JSON.parse(readFileSync(0, "utf8"));
  const answer = answerTo(asked, process.argv[2]);
  if (answer) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: asked.hook_event_name, ...answer } }));
}
