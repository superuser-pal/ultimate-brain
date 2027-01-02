import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const BLOCK = /<!-- ultimate-brain:rules:start\b[^>]*-->[\s\S]*?<!-- ultimate-brain:rules:end -->/;
const RULES = "the rules block";
export const NOT_THE_PACKAGES = "BRAIN_FILES_NOT_THE_PACKAGES";

const textOf = (path) => (existsSync(path) ? readFileSync(path, "utf8").replaceAll("\r\n", "\n") : null);
const sha = (text) => (text === null ? null : createHash("sha256").update(text).digest("hex"));
const foldersIn = (path) => readdirSync(path).filter((name) => statSync(join(path, name)).isDirectory());
const filesIn = (path, at = "") => readdirSync(path).sort().flatMap((name) => (statSync(join(path, name)).isDirectory() ? filesIn(join(path, name), `${at}${name}/`) : [`${at}${name}`]));
const tree = (path, names) => sha(names.sort().map((name) => `${name}\n${sha(textOf(join(path, name)))}\n`).join(""));
const folderHash = (path) => (existsSync(path) ? tree(path, filesIn(path)) : null);
const skillsHash = (path) => (existsSync(path) ? tree(path, foldersIn(path).flatMap((name) => filesIn(join(path, name), `${name}/`))) : null);

export function packageFilesIn({ template, skills, claudeSkills = skills }) {
  return {
    [RULES]: sha(BLOCK.exec(textOf(join(template, "AGENTS.md")) ?? "")?.[0] ?? null),
    ".agents/write-path.md": sha(textOf(join(template, ".agents", "write-path.md"))),
    "CLAUDE.md": sha(textOf(join(template, "CLAUDE.md"))),
    ".claude/settings.json": sha(textOf(join(template, ".claude", "settings.json"))),
    ".claude/agents": folderHash(join(template, ".claude", "agents")),
    ".agents/skills": skillsHash(skills),
    ".claude/skills": skillsHash(claudeSkills),
  };
}

export const shippedFiles = (installed) => packageFilesIn({ template: join(installed, "templates", "brain"), skills: join(installed, ".agents", "skills") });

export function packageFilesHeld({ brain, installed }) {
  const held = packageFilesIn({ template: brain, skills: join(brain, ".agents", "skills"), claudeSkills: join(brain, ".claude", "skills") });
  const shipped = shippedFiles(installed);
  const differ = Object.keys(held).filter((name) => held[name] !== shipped[name] || (name === RULES && held[name] === null));
  if (differ.length) throw Object.assign(new Error(`the brain doesn't hold the package's own files: ${differ.join(", ")}. No session starts`), { code: NOT_THE_PACKAGES });
  return held;
}

export const filesLine = (held) => Object.entries(held).map(([name, hash]) => `${name} ${hash ?? "none"}`).join(", ");

export function refusedFiles(refuse, build) {
  try { return build(); }
  catch (e) { if (e.code === NOT_THE_PACKAGES) refuse(e.message); throw e; }
}

export function builtBeforeReset({ build, reset, state }) {
  const before = state();
  const built = build();
  reset();
  return state() === before ? built : build();
}
