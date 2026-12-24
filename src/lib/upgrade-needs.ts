import { join } from "node:path";

import type { Warning } from "./command.ts";
import { BrainError } from "./errors.ts";
import { changedSince, foldersNamed, NO_BASELINE, ownNames, ownSkills, readBaseline, SKILL_FILE, skillIn } from "./own-skills.ts";
import { holds } from "./own-skills-write.ts";
import { isReleasedProductFile } from "./product-files.ts";
import type { Lock } from "./skills-pin.ts";
import { assertPlainPath, PRODUCT_FILES, WRITE_PATH } from "./skills.ts";
import { byteOrder, TREES, type Manifest, type SnapshotSkill } from "./skills-snapshot.ts";
import { checkSurface, type SurfaceFind } from "./surface.ts";
import { isNoise, listFiles, readOptionalBuffer, sameButLineEndings } from "./tree-files.ts";

export type NeedKind = "edited" | "added_file" | "retired_edited" | "name_taken" | "sub_agent_edited" | "rules_file_edited" | "surface";
export interface NeedItem extends Partial<Omit<SurfaceFind, "owner" | "kind">> { kind: NeedKind; skill: string | null; paths: string[]; answers: string[]; name_kind?: SurfaceFind["kind"]; not_checked?: string[] }
const KINDS: readonly NeedKind[] = ["edited", "added_file", "retired_edited", "name_taken", "sub_agent_edited", "rules_file_edited", "surface"];

export interface NeedsInput {
  root: string;
  config: Record<string, unknown>;
  old: Lock | null;
  pinned: boolean;
  manifest: Manifest;
  folder: string;
  templates: string;
  running: string;
  home?: string;
}

export interface Needs { items: NeedItem[]; owners: ReadonlyMap<NeedItem, SurfaceFind["owner"]>; warnings: Warning[] }

export async function upgradeNeeds(input: NeedsInput): Promise<Needs> {
  const { root, old, manifest } = input;
  const items: NeedItem[] = [];
  if (old !== null) {
    const own = ownNames(root);
    for (const skill of old.snapshot.skills) {
      const next = skillIn(manifest, skill.name);
      if (own.has(skill.name) || (next === undefined && !input.pinned)) continue;
      items.push(...await editsOf(input, skill, next));
    }
    const pinned = new Set(old.snapshot.skills.map((skill) => skill.name));
    for (const skill of manifest.skills) if (!pinned.has(skill.name) && !own.has(skill.name)) items.push(...await namesTaken(input, skill, pinned));
  }
  for (const path of PRODUCT_FILES) {
    await assertPlainPath(root, path);
    const bytes = await readOptionalBuffer(join(root, path));
    const template = await readOptionalBuffer(join(input.templates, path));
    if (bytes === null || isReleasedProductFile(path, bytes) || (template !== null && sameButLineEndings(bytes, template))) continue;
    if (path === WRITE_PATH) items.push({ kind: "rules_file_edited", skill: null, paths: [path], answers: [`put your rule under "My rules" in AGENTS.md, then delete ${path}`, `delete ${path}`] });
    else items.push({ kind: "sub_agent_edited", skill: null, paths: [path], answers: [`save it in .claude/agents/ under another file name, with another name: in it, then delete ${path}`, `delete ${path}`] });
  }
  const { finds, notChecked } = await checkSurface({ root, config: input.config, old: old?.snapshot ?? null, shipped: manifest, recorded: old?.installed_by ?? null, running: input.running, home: input.home });
  const owners = new Map<NeedItem, SurfaceFind["owner"]>();
  for (const { owner, kind, ...find } of finds) {
    const item: NeedItem = { kind: "surface", skill: null, paths: [find.path], answers: [find.do, "brain upgrade --anyway"], ...find, name_kind: kind, not_checked: notChecked };
    items.push(item);
    owners.set(item, owner);
  }
  items.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || byteOrder(a.skill ?? a.where ?? "", b.skill ?? b.where ?? "") || byteOrder(a.paths[0]!, b.paths[0]!));
  return { items, owners, warnings: notChecked.map((name) => ({ code: "SURFACE_NOT_CHECKED", message: `${name} isn't at its folder on this computer, or can't be read there, so it wasn't checked for the names this release changed.` })) };
}

const ownOrProduct = (name: string): string[] => [`brain skills own ${name}`, `brain skills product ${name}`];

async function editsOf({ root, folder: shippedFolder }: NeedsInput, skill: SnapshotSkill, next: SnapshotSkill | undefined): Promise<NeedItem[]> {
  const edited: string[] = [];
  const added: string[] = [];
  const shipped = async (path: string): Promise<Buffer | null> => (next?.files.some((file) => file.path === path) === true ? await readOptionalBuffer(join(shippedFolder, skill.name, path)) : null);
  for (const tree of TREES) {
    const folder = `${tree}/${skill.name}`;
    await assertPlainPath(root, folder, "folder");
    const here = (await listFiles(join(root, folder))).filter((path) => !isNoise(path));
    const listed = new Map(skill.files.map((file) => [file.path, file.sha256]));
    for (const path of here) {
      await assertPlainPath(root, `${folder}/${path}`);
      const bytes = (await readOptionalBuffer(join(root, folder, path)))!;
      const was = listed.get(path);
      if (was !== undefined && holds(bytes, was)) continue;
      const now = await shipped(path);
      if (now !== null && sameButLineEndings(bytes, now)) continue;
      (was === undefined ? added : edited).push(`${folder}/${path}`);
    }
    if (!here.includes(SKILL_FILE)) continue;
    for (const path of listed.keys()) if (!here.includes(path) && (next === undefined || next.files.some((file) => file.path === path))) edited.push(`${folder}/${path}`);
  }
  const answers = ownOrProduct(skill.name);
  if (next === undefined) return edited.length + added.length === 0 ? [] : [{ kind: "retired_edited", skill: skill.name, paths: [...edited, ...added].sort(byteOrder), answers }];
  return [
    ...(edited.length === 0 ? [] : [{ kind: "edited" as const, skill: skill.name, paths: edited.sort(byteOrder), answers }]),
    ...(added.length === 0 ? [] : [{ kind: "added_file" as const, skill: skill.name, paths: added.sort(byteOrder), answers: [...answers, "move the file out of the folder"] }]),
  ];
}

async function namesTaken({ root, folder }: NeedsInput, skill: SnapshotSkill, pinned: ReadonlySet<string>): Promise<NeedItem[]> {
  const paths: string[] = [];
  for (const tree of TREES) {
    for (const name of foldersNamed(root, tree, skill.name)) {
      if (pinned.has(name) || (name === skill.name && await holdsSnapshot(root, `${tree}/${name}`, folder, skill))) continue;
      paths.push(`${tree}/${name}`);
    }
  }
  return paths.length === 0 ? [] : [{ kind: "name_taken", skill: skill.name, paths: paths.sort(byteOrder), answers: [`brain skills own ${skill.name}`, "rename your folder in both trees, and the name in its SKILL.md", `brain skills product ${skill.name}`] }];
}

async function holdsSnapshot(root: string, folder: string, shipped: string, skill: SnapshotSkill): Promise<boolean> {
  const here = (await listFiles(join(root, folder))).filter((path) => !isNoise(path));
  if (here.some((path) => !skill.files.some((file) => file.path === path))) return false;
  for (const path of here) {
    const bytes = await readOptionalBuffer(join(root, folder, path));
    if (bytes === null || !sameButLineEndings(bytes, (await readOptionalBuffer(join(shipped, skill.name, path)))!)) return false;
  }
  return true;
}

const HEAD = "Upgrade stopped before writing anything:";

export function needsError(needs: Needs): BrainError {
  const count = needs.items.length === 1 ? "1 thing needs your answer" : `${needs.items.length} things need your answer`;
  return new BrainError("UPGRADE_NEEDS_YOU", `${HEAD} ${count}.`, { items: needs.items }, [`${HEAD} ${count}.`, ...needsLines(needs), "Commit your answers, then run brain upgrade again."].join("\n"));
}

export function needsLines({ items, owners }: Needs): string[] {
  return items.flatMap((item) => {
    const { skill, paths } = item;
    const own = `    Keep it as your own version: brain skills own ${skill}`;
    const product = `    Take the product's instead: brain skills product ${skill}`;
    const files = paths.join(", ");
    switch (item.kind) {
      case "edited": return [`  You changed ${skill} (${files}).`, own, product];
      case "added_file": return [`  You added ${paths.length === 1 ? "a file" : "files"} to ${skill} (${files}).`, own, product, `    Or move ${paths.length === 1 ? "it" : "them"} out of the folder.`];
      case "retired_edited": return [`  You changed ${skill}, which this release no longer ships (${files}).`, `    Keep it, yours alone: brain skills own ${skill}`, `    Let it go, as the product's did: brain skills product ${skill}`];
      case "name_taken": return [`  This release ships a skill named ${skill}, and you have one with that name (${files}).`, `    Yours stands in for the product's: brain skills own ${skill}`, "    Keep both, under two names: rename your folder in both trees, and the name in its SKILL.md", product];
      case "sub_agent_edited": return [`  You changed the sub-agent ${paths[0]}.`, "    Keep it: save it in .claude/agents/ under another file name, with another name: in it, then delete this one", "    Take the product's instead: delete it, and the upgrade writes the new one"];
      case "rules_file_edited": return [`  You changed the writing rules in ${paths[0]}.`, "    Keep it: put your rule under \"My rules\" in AGENTS.md, then delete this file", "    Take the product's instead: delete it, and the upgrade writes the new one"];
      case "surface": return [
        `  Your ${owners.get(item) === "factory" ? "Factory" : "skill"} ${item.where} uses a name that ${item.release} changed: ${item.old} is ${item.new === "none" ? "gone" : item.new === item.old ? "there with another meaning" : `now ${item.new}`} (${item.path}:${item.line}).`,
        `    ${item.do} Or go on as it is: brain upgrade --anyway`,
      ];
    }
  });
}

export interface YourVersion { name: string; baseline: string; to: string | null; changed: string[] | null }

export function yourVersions(root: string, manifest: Manifest): YourVersion[] {
  return ownSkills(root).map(({ name, baseline }) => {
    const skill = skillIn(manifest, name);
    const record = baseline === NO_BASELINE ? null : readBaseline(root, name, baseline);
    return { name, baseline, to: skill === undefined ? null : manifest.version, changed: record === null || skill === undefined ? null : changedSince(record, skill) };
  });
}

export function yourVersionLines(versions: readonly YourVersion[]): string[] {
  return versions.flatMap(({ name, baseline, changed }) => (changed === null || changed.length === 0 ? [] : [`Your ${name} stays. The product's changed since ${baseline} (${changed.join(", ")}): say "show what changed in ${name}".`]));
}

export const uncheckedWarning = (folders: readonly string[]): Warning[] => (folders.length === 0 ? [] : [{
  code: "SKILLS_UNCHECKED",
  message: `No earlier skills.lock.json says what these skills held, so an edit of yours in them can't be told from an older release. The upgrade replaced files in ${folders.join(", ")}; Git has the earlier ones.`,
}]);
