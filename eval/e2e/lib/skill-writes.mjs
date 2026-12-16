import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const OWN_COMMAND = "brain skills own *";
export const RUN_ALONE = "In this session brain skills own can write only as a command of its own. Nothing ran: run it again alone, with nothing before it, after it or piped, then go on.";

const realOf = (path) => { try { return realpathSync(path); } catch { return path; } };
const inside = (folder, path) => { const rel = relative(folder, path); return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel); };
const owns = (command) => /(?:^|[;&|(\n])\s*brain\s+skills\s+own\s+(?!-h\b|--help\b)\S/.test(command);
const alone = (command) => /^\s*brain skills own [^;&|<>()`\n]+\s*$/.test(command);

export function allowSkillWrites(settings, brain) {
  const command = [process.execPath, resolve(fileURLToPath(import.meta.url)), join(brain, ".claude", "skills")].map((part) => `"${part.replaceAll("\\", "/")}"`).join(" ");
  const hook = (matcher) => ({ matcher, hooks: [{ type: "command", command }] });
  return {
    ...settings,
    sandbox: { ...settings.sandbox, excludedCommands: [OWN_COMMAND] },
    hooks: { ...settings.hooks, PreToolUse: [...(settings.hooks?.PreToolUse ?? []), hook("Bash")], PermissionRequest: [hook("Edit|Write")] },
  };
}

export function answerTo({ hook_event_name: event, tool_input: input }, skills) {
  if (event === "PreToolUse") return owns(input?.command ?? "") && !alone(input.command) ? { permissionDecision: "deny", permissionDecisionReason: RUN_ALONE } : null;
  const path = input?.file_path;
  if (event !== "PermissionRequest" || typeof path !== "string" || !isAbsolute(path)) return null;
  return [skills, realOf(skills)].some((folder) => inside(folder, resolve(path))) ? { decision: { behavior: "allow" } } : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const asked = JSON.parse(readFileSync(0, "utf8"));
  const answer = answerTo(asked, process.argv[2]);
  if (answer) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: asked.hook_event_name, ...answer } }));
}
