import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const OWN_COMMAND = "brain skills own *";
export const RUN_ALONE = "Nothing ran. In this session brain skills own runs only as this whole command, with nothing before it, after it or piped: brain skills own <skill> [--unattended yes|no] [--from .agents/skills|.claude/skills] [--brain .] [--json]. Run it alone from the brain's folder, then go on. To search for these words, use the Grep tool.";

const VALUES = { "--unattended": ["yes", "no"], "--from": [".agents/skills", ".claude/skills"] };
const WORD = /"[^"$`\\\n]*"|'[^'\n]*'|[\w./:@%+=,-]+/.source;
const ALONE = new RegExp(`^brain skills own(?: (?:${WORD}))+$`);
const realOf = (path) => { try { return realpathSync(path); } catch { return path; } };
const inside = (folder, path) => { const rel = relative(folder, path); return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel); };
const names = (command) => /skills\s+own/i.test(command.replace(/\\\r?\n/g, "").replace(/["'\\]/g, ""));

function alone(command, cwd, brain) {
  if (!ALONE.test(command)) return false;
  const words = command.match(new RegExp(WORD, "g")).slice(3).map((word) => word.replace(/^(["'])(.*)\1$/, "$2"));
  const roots = [brain, realOf(brain)].map((path) => resolve(path));
  const isBrain = (path) => (path === "." ? typeof cwd === "string" && roots.includes(resolve(cwd)) : isAbsolute(path ?? "") && roots.includes(resolve(path)));
  let skills = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === "--json") continue;
    if (word === "--brain") { if (!isBrain(words[++i])) return false; }
    else if (Object.hasOwn(VALUES, word)) { if (!VALUES[word].includes(words[++i])) return false; }
    else if (/^[a-z0-9][a-z0-9-]*$/.test(word)) skills++;
    else return false;
  }
  return skills === 1;
}

export function allowSkillWrites(settings, brain) {
  const command = [process.execPath, resolve(fileURLToPath(import.meta.url)), join(brain, ".claude", "skills")].map((part) => `"${part.replaceAll("\\", "/")}"`).join(" ");
  const hook = (matcher) => ({ matcher, hooks: [{ type: "command", command }] });
  return {
    ...settings,
    sandbox: { ...settings.sandbox, excludedCommands: [OWN_COMMAND] },
    hooks: { ...settings.hooks, PreToolUse: [...(settings.hooks?.PreToolUse ?? []), hook("Bash")], PermissionRequest: [hook("Edit|Write")] },
  };
}

export function answerTo({ hook_event_name: event, tool_input: input, cwd }, skills) {
  if (event === "PreToolUse") return names(String(input?.command ?? "")) && !alone(input.command, cwd, resolve(skills, "..", "..")) ? { permissionDecision: "deny", permissionDecisionReason: RUN_ALONE } : null;
  const path = input?.file_path;
  if (event !== "PermissionRequest" || typeof path !== "string" || !isAbsolute(path)) return null;
  return [skills, realOf(skills)].some((folder) => inside(folder, resolve(path))) ? { decision: { behavior: "allow" } } : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const asked = JSON.parse(readFileSync(0, "utf8"));
  const answer = answerTo(asked, process.argv[2]);
  if (answer) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: asked.hook_event_name, ...answer } }));
}
