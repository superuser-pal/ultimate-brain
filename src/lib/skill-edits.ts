import { ownFrom, SKILL_FILE, skillIn } from "./own-skills.ts";
import { holds } from "./own-skills-write.ts";
import { isProductFile, isReleasedProductFile } from "./product-files.ts";
import { LOCK, parseLock, type Lock } from "./skills-pin.ts";
import { WRITE_PATH, type InstalledProduct } from "./skills.ts";
import { byteOrder, packageSnapshot, TREES } from "./skills-snapshot.ts";
import { isNoise } from "./tree-files.ts";
import { git } from "./upgrade-git.ts";
import { skillEditTexts } from "../text/upgrade.ts";

export interface RefusedEdit { path: string; skill: string | null }

interface Staged { path: string; deleted: boolean }

async function stagedFiles(root: string): Promise<Staged[]> {
  const { stdout } = await git(root, ["diff", "--cached", "--name-status", "-z", "--no-renames", "--no-ext-diff", "--relative"]);
  const fields = stdout.toString("utf8").split("\0");
  const staged: Staged[] = [];
  for (let index = 0; index + 1 < fields.length; index += 2) staged.push({ path: fields[index + 1]!, deleted: fields[index] === "D" });
  return staged;
}

async function blob(root: string, name: string): Promise<Buffer | null> {
  try { return (await git(root, ["cat-file", "blob", name])).stdout; } catch { return null; }
}

async function lockAt(root: string, revision: string): Promise<Lock | null> {
  const bytes = await blob(root, `${revision}:./${LOCK}`);
  const read = bytes === null ? null : parseLock(bytes.toString("utf8"));
  return read?.kind === "valid" ? read.lock : null;
}

export async function refusedEdits(root: string, product: InstalledProduct): Promise<RefusedEdit[]> {
  const staged = (await stagedFiles(root)).filter(({ path }) => !isNoise(path));
  const inTree = (path: string) => TREES.find((tree) => path.startsWith(`${tree}/`));
  if (!staged.some(({ path }) => inTree(path) !== undefined || isProductFile(path))) return [];
  const lock = await lockAt(root, "");
  if (lock === null) return [];
  const before = await lockAt(root, "HEAD");
  const pkg = packageSnapshot(product.root, product.version);
  const shipped = pkg.reason === null ? pkg.manifest! : null;
  const own = new Map<string, boolean>();
  const refused: RefusedEdit[] = [];
  for (const { path, deleted } of staged) {
    if (isProductFile(path)) {
      const bytes = deleted ? null : await blob(root, `:./${path}`);
      if (bytes !== null && !isReleasedProductFile(path, bytes)) refused.push({ path, skill: null });
      continue;
    }
    const tree = inTree(path);
    if (tree === undefined) continue;
    const [name, ...rest] = path.slice(tree.length + 1).split("/");
    const pinned = skillIn(lock.snapshot, name!);
    if (rest.length === 0 || (pinned === undefined && skillIn(before?.snapshot, name!) === undefined)) continue;
    if (!own.has(name!)) own.set(name!, ownFrom(name!, await Promise.all(TREES.map((other) => blob(root, `:./${other}/${name}/${SKILL_FILE}`)))) !== null);
    if (own.get(name!) === true) continue;
    const entries = [pinned, ...(shipped === null ? [] : [skillIn(shipped, name!)])].map((skill) => skill?.files.find((file) => file.path === rest.join("/")));
    if (deleted) {
      if (entries.some((entry) => entry === undefined)) continue;
    } else {
      const bytes = await blob(root, `:./${path}`);
      if (bytes !== null && entries.some((entry) => entry !== undefined && holds(bytes, entry.sha256))) continue;
    }
    refused.push({ path, skill: name! });
  }
  return refused.sort((a, b) => byteOrder(a.path, b.path));
}

export const refusedName = (edit: RefusedEdit): string => edit.skill ?? edit.path.slice(edit.path.lastIndexOf("/") + 1);

export function refusedMessage(edits: readonly RefusedEdit[]): string {
  const skills = [...new Set(edits.flatMap((edit) => edit.skill ?? []))];
  const files = edits.filter((edit) => edit.skill === null).map((edit) => edit.path);
  const say = skillEditTexts();
  return [
    say.stopped(edits.every((edit) => edit.path === WRITE_PATH) ? say.writing_rules : say.a_skill),
    ...edits.map((edit) => `  ${edit.path}`),
    ...skills.flatMap((skill) => [
      say.keep_skill(skill),
      say.drop(TREES.filter((tree) => edits.some((edit) => edit.path.startsWith(`${tree}/${skill}/`))).map((tree) => `${tree}/${skill}`).join(" ")),
    ]),
    ...files.flatMap((path) => [path === WRITE_PATH ? say.keep_rules : say.keep_sub_agent, say.drop(path)]),
    say.report,
  ].join("\n");
}
