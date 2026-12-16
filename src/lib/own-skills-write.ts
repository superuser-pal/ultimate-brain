import { existsSync, readdirSync } from "node:fs";
import { readFile, rename } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { failedWrite, keepEvidence } from "./journal.ts";
import {
  baselineOf, baselinePath, changedSince, foldersNamed, isBaseline, NO_BASELINE, ownSkill, readBaseline, serializeBaseline, SKILL_FILE, skillIn, skillKeys, textOf,
  withOwnKeys, type Baseline,
} from "./own-skills.ts";
import { nextAfter, putBack, unknownAfter, writeFailed, type Restoration, type Unresolved, type Written } from "./restoration.ts";
import { LOCK, parseLock, readLock, snapshotInvalid, type Lock } from "./skills-pin.ts";
import { assertPlainPath, type InstalledProduct } from "./skills.ts";
import { byteOrder, packageProblem, packageSnapshot, sha256, TREES, type PackageSnapshot, type SnapshotSkill } from "./skills-snapshot.ts";
import { isNoise, listFiles, pruneEmpty, readOptionalBuffer, unixLines, writeChanges, type Change } from "./tree-files.ts";
import { gitUnreadable } from "./unreadable.ts";
import { git, gitContext, type GitContext } from "./upgrade-git.ts";

export type Tree = (typeof TREES)[number];
type Files = Map<string, Buffer>;
interface FileAction { path: string; action: Change["action"] }

export async function comparableLock(root: string): Promise<Lock | null> {
  const read = readLock(root);
  if (read.kind === "valid") return read.lock;
  const context = await gitContext(root);
  if (context === null || context.head === null) return null;
  try {
    const commits = (await git(root, ["log", "--format=%H", "--diff-filter=AM", "--", LOCK])).stdout.toString("utf8").split("\n").filter(Boolean);
    for (const commit of commits) {
      const past = parseLock((await git(root, ["cat-file", "blob", `${commit}:./${LOCK}`])).stdout.toString("utf8"));
      if (past.kind === "valid") return past.lock;
    }
  } catch (error) {
    throw gitUnreadable(root, error);
  }
  return null;
}

async function requireLock(root: string): Promise<Lock> {
  const lock = await comparableLock(root);
  if (lock === null) throw new BrainError("SKILLS_PIN_INVALID", `This brain has no valid ${LOCK}, now or in Git's history, so nothing says which skill files are the product's. Run brain upgrade first.`);
  return lock;
}

const packageOf = (product: InstalledProduct): PackageSnapshot => packageSnapshot(product.root, product.version);

function usablePackage(product: InstalledProduct): PackageSnapshot {
  const pkg = packageOf(product);
  const problem = packageProblem(pkg);
  if (problem !== null) throw snapshotInvalid(problem, product.version);
  return pkg;
}

function notFound(name: string): BrainError {
  return new BrainError("SKILL_NOT_FOUND", `${name} isn't a skill Ultimate Brain ships, and no version of yours stands in for one with that name.`);
}

function notYours(name: string): BrainError {
  return new BrainError("SKILL_NOT_FOUND", `You have no version of your own of ${name}: brain skills own ${name} makes one.`);
}

function assertSkillName(root: string, name: string, lock: Lock | null, pkg: PackageSnapshot): void {
  if (skillIn(lock?.snapshot, name) === undefined && skillIn(pkg.manifest, name) === undefined && (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || ownSkill(root, name) === null)) throw notFound(name);
}

async function readFolder(root: string, folder: string): Promise<Files> {
  await assertPlainPath(root, folder, "folder");
  const files: Files = new Map();
  for (const path of (await listFiles(join(root, folder))).sort(byteOrder)) {
    if (isNoise(path)) continue;
    await assertPlainPath(root, `${folder}/${path}`);
    files.set(path, await readFile(join(root, folder, path)));
  }
  return files;
}

export const holds = (bytes: Buffer, hash: string): boolean => sha256(bytes) === hash || sha256(unixLines(bytes)) === hash;

function isCopyOf(files: Files, skill: SnapshotSkill | undefined): boolean {
  return skill !== undefined && files.size === skill.files.length && skill.files.every((file) => { const bytes = files.get(file.path); return bytes !== undefined && holds(bytes, file.sha256); });
}

function sameFiles(a: Files, b: Files): boolean {
  return a.size === b.size && [...a].every(([path, bytes]) => b.has(path) && unixLines(bytes).equals(unixLines(b.get(path)!)));
}

async function blobsOf(root: string, path: string): Promise<string[]> {
  try {
    const { stdout } = await git(root, ["log", "--format=", "--raw", "--no-abbrev", "--no-renames", "-m", "--", path]);
    return [...new Set(stdout.toString("utf8").split("\n").flatMap((line) => /^:\d+ \d+ ([0-9a-f]+) ([0-9a-f]+) /.exec(line)?.slice(1) ?? []))].filter((id) => !/^0+$/.test(id));
  } catch {
    return [];
  }
}

async function findBaseline(root: string, skill: SnapshotSkill, version: string, pkg: PackageSnapshot): Promise<Baseline | null> {
  const found = new Map<string, Buffer>();
  for (const file of skill.files) {
    const accept = (bytes: Buffer | null): boolean => {
      for (const candidate of bytes === null ? [] : [bytes, unixLines(bytes)]) if (sha256(candidate) === file.sha256) { found.set(file.path, candidate); return true; }
      return false;
    };
    const paths = TREES.map((tree) => `${tree}/${skill.name}/${file.path}`);
    if (accept(await readOptionalBuffer(join(root, paths[0]!))) || accept(await readOptionalBuffer(join(root, paths[1]!)))) continue;
    if (pkg.reason === null && accept(await readOptionalBuffer(join(pkg.folder, skill.name, file.path)))) continue;
    for (const path of paths) {
      for (const blob of await blobsOf(root, path)) {
        if (accept(await git(root, ["cat-file", "blob", blob]).then((run) => run.stdout, () => null))) break;
      }
      if (found.has(file.path)) break;
    }
    if (!found.has(file.path)) return null;
  }
  return baselineOf(skill, version, (path) => found.get(path)!);
}

async function fileChange(root: string, path: string, content: Buffer): Promise<Change[]> {
  await assertPlainPath(root, path);
  const existing = await readOptionalBuffer(join(root, path));
  return existing !== null && existing.equals(content) ? [] : [{ path, action: existing === null ? "created" : "updated", content }];
}

async function removal(root: string, path: string): Promise<Change[]> {
  await assertPlainPath(root, path);
  return existsSync(join(root, path)) ? [{ path, action: "removed" }] : [];
}

const listed = (changes: readonly Change[]): FileAction[] => changes.map(({ path, action }) => ({ path, action })).sort((a, b) => byteOrder(a.path, b.path));

interface Move { tree: Tree; from: string; to: string }

async function moveFolder(root: string, { tree, from, to }: Move): Promise<void> {
  const temporary = join(root, tree, `.${to}.moving`);
  await rename(join(root, tree, from), temporary);
  await rename(temporary, join(root, tree, to));
}

function movedTo(root: string, { tree, from, to }: Move): string | null {
  const names = readdirSync(join(root, tree));
  return names.includes(from) ? null : [`.${to}.moving`, to].find((name) => names.includes(name)) ?? from;
}

async function moveFoldersBack(root: string, moves: readonly Move[]): Promise<Unresolved[]> {
  const left: Unresolved[] = [];
  for (const move of moves) {
    const now = movedTo(root, move);
    if (now !== null) await rename(join(root, move.tree, now), join(root, move.tree, move.from)).catch(() => undefined);
    const still = movedTo(root, move);
    if (still !== null) left.push({ path: `${move.tree}/${still}`, reason: still === move.from ? "missing" : "not-undone" });
  }
  return left;
}

async function ownFailed(root: string, name: string, error: unknown, written: Written, moves: readonly Move[]): Promise<BrainError> {
  const files = await putBack(root, written);
  const again = `run \`brain skills own ${name}\` again, which goes on from there`;
  if (files.outcome !== "restored") {
    const op = await keepEvidence(root, new Date(), written.kept);
    const moved = moves.map(({ tree, to }): Unresolved => ({ path: `${tree}/${to}`, reason: "not-undone" }));
    return writeFailed("The write", error, { ...files, paths: [...files.paths, ...moved] }, op, moved.length === 0 ? undefined : `${nextAfter(op)}; then ${again}`);
  }
  let folders: Restoration;
  try {
    const paths = await moveFoldersBack(root, moves);
    folders = paths.length === 0 ? files : { outcome: "not-restored", paths };
  } catch (unread) {
    folders = unknownAfter(unread);
  }
  return writeFailed("The write", error, folders, null, `Every file in it has its earlier text. Fix the cause, then ${again}`);
}

async function writeOrPutBack(root: string, write: (written: Written) => Promise<void>): Promise<void> {
  const written: Written = { kept: [], folders: [] };
  try { await write(written); } catch (error) { throw await failedWrite(root, "The write", error, written); }
}

async function forgetOldCase(root: string, context: GitContext | null, folders: ReadonlyArray<{ tree: string; from: string; to: string }>): Promise<void> {
  if (context === null) return;
  for (const { tree, from, to } of folders) {
    if (from === to || from.toLowerCase() !== to.toLowerCase()) continue;
    await git(root, ["rm", "-r", "-q", "-f", "--cached", "--ignore-unmatch", "--", `${tree}/${from}`], { literal: true });
  }
}

function oneFolder(root: string, name: string): Map<Tree, string> {
  const found = TREES.map((tree) => [tree, foldersNamed(root, tree, name)] as const);
  const names = new Set(found.flatMap(([, folders]) => folders.map((folder) => folder.toLowerCase())));
  if (names.size > 1 || found.some(([, folders]) => folders.length > 1)) {
    const paths = found.flatMap(([tree, folders]) => folders.map((folder) => `${tree}/${folder}`));
    throw new BrainError("SKILL_TREES_DIFFER", `More than one skill of yours is named ${name}: ${paths.join(", ")}. Rename the one that isn't your version of it, then run this again. Nothing was written.`, { paths });
  }
  return new Map(found.flatMap(([tree, folders]) => (folders[0] === undefined ? [] : [[tree, folders[0]] as const])));
}

export interface OwnResult { skill: string; baseline: string; base: "kept" | "unknown" | "none"; unattended: boolean; files: FileAction[] }

export async function makeOwn(root: string, name: string, options: { unattended?: boolean; from?: Tree }, product: InstalledProduct): Promise<OwnResult> {
  const pkg = packageOf(product);
  const lock = await requireLock(root);
  assertSkillName(root, name, lock, pkg);
  const pinned = skillIn(lock.snapshot, name);
  const shipped = pkg.reason === null ? skillIn(pkg.manifest, name) : undefined;
  const already = ownSkill(root, name);

  const folders = pinned !== undefined || already !== null
    ? new Map(TREES.filter((tree) => existsSync(join(root, tree, name))).map((tree) => [tree, name]))
    : oneFolder(root, name);
  const files = new Map<Tree, Files>();
  for (const [tree, folder] of folders) {
    const read = await readFolder(root, `${tree}/${folder}`);
    if (read.size > 0) files.set(tree, read);
  }
  if (files.size === 0) throw new BrainError("SKILL_NOT_FOUND", `There is no ${name} in ${TREES.join(" or ")} to make yours. Run brain upgrade to bring the product's back.`);
  const source = sourceTree(name, files, options.from, pinned, shipped, already !== null);

  const said = [...files.values()].map((tree) => skillKeys(tree.get(SKILL_FILE) ?? null)).filter((keys) => keys?.replaces === name);
  const unattended = options.unattended ?? (said.length > 0 && said.every((keys) => keys!.unattended === "yes"));
  const baseline = already?.baseline ?? [source === null ? undefined : files.get(source), ...files.values()].map((tree) => skillKeys(tree?.get(SKILL_FILE) ?? null))
    .find((keys) => keys?.replaces === name && isBaseline(keys.baseline))?.baseline ?? (pinned === undefined ? NO_BASELINE : lock.snapshot.version);

  const changes: Change[] = [];
  const moves: Move[] = [];
  for (const tree of TREES) {
    const folder = folders.get(tree);
    const here = files.get(tree) ?? new Map();
    const text = source === null ? here : files.get(source)!;
    const skillText = text.get(SKILL_FILE);
    const decoded = skillText === undefined ? null : textOf(skillText);
    if (decoded === null) throw new BrainError("INPUT_INVALID", `${source ?? tree}/${folder ?? name}/${SKILL_FILE} ${skillText === undefined ? "is missing" : "isn't UTF-8 text"}. Nothing was written.`);
    const wanted: Files = new Map(text).set(SKILL_FILE, Buffer.from(withOwnKeys(decoded, `${source ?? tree}/${folder ?? name}/${SKILL_FILE}`, { name, baseline, unattended })));
    if (folder !== undefined && folder !== name) moves.push({ tree, from: folder, to: name });
    await assertPlainPath(root, `${tree}/${folder ?? name}`, "folder");
    for (const [path, content] of wanted) {
      const existing = here.get(path);
      if (existing === undefined || !existing.equals(content)) changes.push({ path: `${tree}/${name}/${path}`, action: existing === undefined ? "created" : "updated", content });
    }
    for (const path of here.keys()) if (!wanted.has(path)) changes.push({ path: `${tree}/${name}/${path}`, action: "removed" });
  }

  const record = baselinePath(name);
  let base: OwnResult["base"] = "none";
  if (baseline === NO_BASELINE) changes.push(...await removal(root, record));
  else if (readBaseline(root, name, baseline) !== null) base = "kept";
  else {
    const reference = pinned !== undefined && lock.snapshot.version === baseline ? pinned : shipped !== undefined && pkg.manifest!.version === baseline ? shipped : undefined;
    const found = reference === undefined ? null : await findBaseline(root, reference, baseline, pkg);
    base = found === null ? "unknown" : "kept";
    changes.push(...found === null ? await removal(root, record) : await fileChange(root, record, Buffer.from(serializeBaseline(found))));
  }

  const written: Written = { kept: [], folders: [] };
  try {
    for (const move of moves) await moveFolder(root, move);
    await writeChanges(root, changes, written);
  } catch (error) {
    throw await ownFailed(root, name, error, written, moves);
  }
  for (const tree of TREES) await pruneEmpty(join(root, tree, name), false);
  await forgetOldCase(root, await gitContext(root), moves);
  const dropped = new Set(changes.filter((change) => change.action === "removed").map(({ path }) => path));
  const movedFiles = moves.flatMap(({ tree, from }) => [...files.get(tree)?.keys() ?? []].flatMap((path): FileAction[] => [
    { path: `${tree}/${from}/${path}`, action: "removed" }, ...(dropped.has(`${tree}/${name}/${path}`) ? [] : [{ path: `${tree}/${name}/${path}`, action: "created" } as const]),
  ]));
  const told = new Set([...movedFiles.map(({ path }) => path), ...(moves.length > 0 ? dropped : [])]);
  return { skill: name, baseline, base, unattended, files: [...listed(changes.filter((change) => !told.has(change.path))), ...movedFiles].sort((a, b) => byteOrder(a.path, b.path)) };
}

function sourceTree(name: string, files: ReadonlyMap<Tree, Files>, from: Tree | undefined, pinned: SnapshotSkill | undefined, shipped: SnapshotSkill | undefined, already: boolean): Tree | null {
  if (from !== undefined) {
    if (!files.has(from)) throw new BrainError("INPUT_INVALID", `${from} has no ${name}. Nothing was written.`);
    return from;
  }
  if (already) return null;
  const trees = [...files.keys()];
  if (trees.length === 1 || sameFiles(files.get(trees[0]!)!, files.get(trees[1]!)!)) return trees[0]!;
  const edited = trees.filter((tree) => !isCopyOf(files.get(tree)!, pinned) && !isCopyOf(files.get(tree)!, shipped));
  if (edited.length === 1) return edited[0]!;
  if (edited.length === 0) return trees.find((tree) => isCopyOf(files.get(tree)!, pinned)) ?? trees[0]!;
  throw new BrainError("SKILL_TREES_DIFFER", `${name} was changed in both trees, and not in the same way. Say which one to keep: brain skills own ${name} --from ${TREES[0]}, or --from ${TREES[1]}. Nothing was written.`, { paths: trees.map((tree) => `${tree}/${name}`) });
}

export interface ChangedFile { path: string; change: "added" | "removed" | "changed"; before: string | null; after: string | null }
export interface SkillChanges { skill: string; baseline: string; to: string | null; base: OwnResult["base"]; files: ChangedFile[] }

export async function productChanges(root: string, name: string, product: InstalledProduct): Promise<SkillChanges> {
  const pkg = usablePackage(product);
  const own = ownSkill(root, name);
  if (own === null) {
    assertSkillName(root, name, await comparableLock(root), pkg);
    throw notYours(name);
  }
  const skill = skillIn(pkg.manifest, name);
  const record = readBaseline(root, name, own.baseline);
  const base = own.baseline === NO_BASELINE ? "none" : record === null ? "unknown" : "kept";
  if (skill === undefined) return { skill: name, baseline: own.baseline, to: null, base, files: [] };
  const was = new Map((record?.files ?? []).map((file) => [file.path, file.text]));
  const files: ChangedFile[] = [];
  for (const path of record === null ? skill.files.map((file) => file.path) : changedSince(record, skill)) {
    const now = skill.files.some((file) => file.path === path);
    files.push({ path, change: !was.has(path) ? "added" : now ? "changed" : "removed", before: was.get(path) ?? null, after: now ? textOf(await readFile(join(pkg.folder, name, path))) : null });
  }
  return { skill: name, baseline: own.baseline, to: pkg.manifest!.version, base, files };
}

export async function moveBaseline(root: string, name: string, version: string, product: InstalledProduct): Promise<{ skill: string; baseline: string; files: FileAction[] }> {
  const pkg = usablePackage(product);
  const lock = await requireLock(root);
  assertSkillName(root, name, lock, pkg);
  const own = ownSkill(root, name);
  if (own === null) throw notYours(name);
  const skill = skillIn(pkg.manifest, name);
  if (skill === undefined || pkg.manifest!.version !== version) {
    throw new BrainError("SKILL_VERSION_MOVED", skill === undefined
      ? `The product no longer has ${name}, so there is no version to look at: yours stays as it is.`
      : `The installed version has ${name} ${pkg.manifest!.version}, not ${version}: run brain skills changes ${name} and look again. Nothing was written.`, { installed: skill === undefined ? null : pkg.manifest!.version });
  }
  const changes: Change[] = [];
  for (const tree of TREES) {
    const path = `${tree}/${name}/${SKILL_FILE}`;
    await assertPlainPath(root, path);
    const text = textOf(await readFile(join(root, path)));
    if (text === null) throw new BrainError("INPUT_INVALID", `${path} isn't UTF-8 text. Nothing was written.`);
    const keys = skillKeys(text)!;
    changes.push(...await fileChange(root, path, Buffer.from(withOwnKeys(text, path, { name, baseline: version, unattended: keys.unattended === "yes" }))));
  }
  const bytes = new Map<string, Buffer>();
  for (const file of skill.files) bytes.set(file.path, await readFile(join(pkg.folder, name, file.path)));
  changes.push(...await fileChange(root, baselinePath(name), Buffer.from(serializeBaseline(baselineOf(skill, version, (path) => bytes.get(path)!)))));
  await writeOrPutBack(root, (written) => writeChanges(root, changes, written));
  return { skill: name, baseline: version, files: listed(changes) };
}

export interface ProductResult { skill: string; version: string | null; yours_in: string | null; back: string | null; files: FileAction[] }

export async function takeProduct(root: string, name: string, product: InstalledProduct): Promise<ProductResult> {
  const pkg = usablePackage(product);
  const lock = await requireLock(root);
  assertSkillName(root, name, lock, pkg);
  const skill = skillIn(pkg.manifest, name);
  const taken = skillIn(lock.snapshot, name) === undefined;
  const folders = TREES.flatMap((tree) => (taken ? foldersNamed(root, tree, name) : existsSync(join(root, tree, name)) ? [name] : []).map((folder) => ({ tree, from: folder, to: name })));
  const paths = folders.map(({ tree, from }) => `${tree}/${from}`);
  for (const path of paths) await assertPlainPath(root, path, "folder");
  const context = await gitContext(root);
  const unsafe = context === null || context.head === null ? paths[0] : await firstUncommitted(root, context, paths);
  if (unsafe !== undefined) {
    throw new BrainError("SKILL_NOT_COMMITTED", `Your ${name} isn't all in Git yet (${unsafe}), and this would lose it. To keep it in Git first: brain skills own ${name}, commit, then run this again. To drop it instead: git restore --staged --worktree ${paths.join(" ")}, and delete the files you added.`, { path: unsafe });
  }
  const tracked: string[] = [];
  for (const path of paths) if ((await git(root, ["ls-files", "-z", "--", path], { literal: true })).stdout.length > 0) tracked.push(path);
  const commit = tracked.length === 0 ? null : (await git(root, ["rev-parse", "--short", "HEAD"])).stdout.toString("utf8").trim();

  const changes: Change[] = [];
  for (const { tree, from } of folders) {
    const same = from.toLowerCase() === name.toLowerCase();
    for (const path of await listFiles(join(root, tree, from))) {
      if (same && from === name && skill?.files.some((file) => file.path === path)) continue;
      await assertPlainPath(root, `${tree}/${from}/${path}`);
      changes.push({ path: `${tree}/${from}/${path}`, action: "removed" });
    }
  }
  const removed = new Set(changes.map((change) => change.path));
  const writes: Change[] = [];
  for (const tree of TREES) {
    await assertPlainPath(root, `${tree}/${name}`, "folder");
    for (const file of skill?.files ?? []) {
      const path = `${tree}/${name}/${file.path}`;
      const content = await readFile(join(pkg.folder, name, file.path));
      const existing = removed.has(path) || folders.some((folder) => folder.tree === tree && folder.from !== name && folder.from.toLowerCase() === name) ? null : await readOptionalBuffer(join(root, path));
      if (existing === null || !existing.equals(content)) writes.push({ path, action: existing === null ? "created" : "updated", content });
    }
  }
  const record = await removal(root, baselinePath(name));
  await writeOrPutBack(root, async (written) => {
    await writeChanges(root, changes, written);
    for (const { tree, from } of folders) await pruneEmpty(join(root, tree, from), from !== name || skill === undefined);
    await writeChanges(root, [...writes, ...record], written);
  });
  await forgetOldCase(root, context, folders);
  return { skill: name, version: skill === undefined ? null : pkg.manifest!.version, yours_in: commit, back: commit === null ? null : `git checkout ${commit} -- ${tracked.join(" ")}`, files: listed([...changes, ...writes, ...record]) };
}

async function firstUncommitted(root: string, context: GitContext, paths: readonly string[]): Promise<string | undefined> {
  if (paths.length === 0) return undefined;
  const { stdout } = await git(root, ["--no-optional-locks", "status", "--porcelain", "-z", "--ignored=matching", "--untracked-files=all", "--no-renames", "--", ...paths], { literal: true });
  for (const entry of stdout.toString("utf8").split("\0")) {
    if (entry === "") continue;
    const state = entry.slice(0, 2);
    const path = entry.slice(3).slice(context.prefix.length);
    if (state === " D" || state === "D " || isNoise(path)) continue;
    return path;
  }
  return undefined;
}
