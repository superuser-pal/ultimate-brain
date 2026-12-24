import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const OWN_SKILL = "brain-catch-up";
export const OWN_LINE = "Kettle on.";
const TREES = [".agents/skills", ".claude/skills"];

const filesOf = (folder, at = "") => (!existsSync(folder) ? [] : readdirSync(folder).sort().flatMap((name) => (statSync(join(folder, name)).isDirectory() ? filesOf(join(folder, name), `${at}${name}/`) : [`${at}${name}`])));
const textOf = (path) => { try { return readFileSync(path, "utf8").replaceAll("\r\n", "\n"); } catch { return null; } };
const frontOf = (text) => /^---\n([\s\S]*?)\n---/.exec(text ?? "")?.[1] ?? "";
const valueOf = (front, key) => new RegExp(`^ *${key}: *["']?([^"'\\n]*)["']?$`, "m").exec(front)?.[1] ?? null;
const check = (name, ok, read) => ({ name, ok: Boolean(ok), read });

export function pinSkills(cli) {
  const r = cli(["upgrade"]);
  if (r.json?.ok !== true || !r.json.data?.commit) throw new Error(`brain upgrade failed on the reference brain: ${r.json?.error?.code ?? (r.stderr || r.stdout || "").slice(-400)}`);
}

export function ownSkillChecks({ brain, uncommitted }) {
  const lock = JSON.parse(textOf(join(brain, "skills.lock.json")) ?? "null")?.snapshot ?? { version: null, skills: [] };
  const copies = TREES.map((tree) => Object.fromEntries(filesOf(join(brain, tree, OWN_SKILL)).map((file) => [file, textOf(join(brain, tree, OWN_SKILL, file))])));
  const said = copies.map((files) => { const front = frontOf(files["SKILL.md"]); return { name: valueOf(front, "name"), replaces: valueOf(front, "replaces"), baseline: valueOf(front, "baseline"), unattended: valueOf(front, "unattended") }; });
  const others = lock.skills.filter((skill) => skill.name !== OWN_SKILL).flatMap((skill) => TREES.flatMap((tree) => skill.files
    .filter((file) => createHash("sha256").update(textOf(join(brain, tree, skill.name, file.path)) ?? "").digest("hex") !== file.sha256).map((file) => `${tree}/${skill.name}/${file.path}`)));
  const record = JSON.parse(textOf(join(brain, "_skills", `${OWN_SKILL}.json`)) ?? "null");
  const left = [...TREES, "_skills"].flatMap((path) => (existsSync(join(brain, path)) ? uncommitted(brain, path) : []));
  return [
    check("both copies say they are your version of the skill, from the version the brain has", lock.version !== null && said.every((s) => s.name === OWN_SKILL && s.replaces === OWN_SKILL && s.baseline === lock.version), JSON.stringify(said)),
    check("your no to scheduled runs is kept", said.every((s) => s.unattended === "no"), said.map((s) => s.unattended ?? "absent").join(", ")),
    check("the change is in both copies, which hold the same files", copies.every((files) => Object.values(files).some((text) => text.includes(OWN_LINE))) && JSON.stringify(copies[0]) === JSON.stringify(copies[1]), copies.map((files) => Object.entries(files).filter(([, text]) => text.includes(OWN_LINE)).map(([file]) => file).join(", ") || "not in it").join("; ")),
    check("the product's text of that version is kept, to compare with later", record?.version === lock.version && record?.skill === OWN_SKILL, record === null ? "no record" : `${record.skill} ${record.version}`),
    check("every other skill is the product's", lock.skills.length > 1 && others.length === 0, others.slice(0, 4).join(", ") || `${Math.max(lock.skills.length - 1, 0)} skills as shipped`),
    check("all of it is committed", left.length === 0, left.slice(0, 4).join(", ") || "nothing left"),
  ];
}
