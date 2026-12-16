import { BrainError } from "./errors.ts";
import { writeAllOrNone } from "./journal.ts";
import { undated, type BuiltForm, type Destination } from "./pack.ts";
import { bytesOf, namedPaths, sha, told, type Unresolved } from "./restoration.ts";
import { scanStoppedMessage } from "./secret-scan.ts";
import { assertPlainPath } from "./skills.ts";
import { gitUnreadable, insideRepository, isMissing, pathUnreadable } from "./unreadable.ts";
import {
  commitOnly, git, gitContext, GitFailure, gitOperation, gitOperationMessage, hasIdentity, headBytes, headCommit, ignoredPaths, indexEntries, isCommitOn, readStatus, restoreIndex, stageOnly, unstageCommand,
  type GitContext, type StatusRead,
} from "./upgrade-git.ts";
import { waitForIndex } from "./workflow-store.ts";

export interface SavedPack { written: boolean; inGit: boolean; commit: string | null }
export interface EditedFile { path: string; reason: "edited" | "no-record"; saved: boolean }

interface Target { path: string; text: string; inFolder: Buffer | null; staged: Buffer | null }
interface GitRead { context: GitContext; status: StatusRead }

export async function savePack(root: string, destination: Destination, forms: readonly BuiltForm[], { answer, identityMessage }: { answer: string | undefined; identityMessage: string }): Promise<SavedPack> {
  const targets: Target[] = [];
  for (const { path, text } of forms) targets.push({ path, text, inFolder: await readTarget(root, path), staged: null });
  const read = insideRepository(root) ? await readable(root, () => readGit(root)) : null;
  if (read !== null) await readable(root, () => readStaged(root, read, targets));

  const inGit = read !== null;
  const uncommitted = (status: StatusRead) => status.entries.some((entry) => targets.some(({ path }) => path === entry.path));
  if (targets.every(({ text, inFolder }) => inFolder?.equals(Buffer.from(text)) === true) && (read === null || !uncommitted(read.status))) return { written: false, inGit, commit: null };

  if (read !== null) await refuseUncommittable(root, targets, identityMessage);
  await refuseEdits(root, read?.context ?? null, targets, answer);

  let commit: string | null = null;
  const commitPack = async (context: GitContext) => {
    commit = await commitTargets(root, context, targets, destination);
  };
  try {
    await writeAllOrNone(root, targets.map(({ path, text, inFolder }) => ({ path, content: text, isNew: inFolder === null, ...(inFolder === null ? {} : { planned: inFolder }) })),
      read === null ? {} : { commit: () => commitPack(read.context) });
  } catch (error) {
    if (!(error instanceof BrainError) || error.code !== "PACK_NOT_COMMITTED") throw error;
    throw new BrainError(error.code, `${error.message} The pack's files are as they were. Fix the cause, then run brain pack again.`, error.details);
  }
  return { written: true, inGit, commit };
}

async function readTarget(root: string, path: string): Promise<Buffer | null> {
  try {
    await assertPlainPath(root, path);
  } catch (error) {
    if (error instanceof BrainError || isMissing(error)) throw error;
    throw pathUnreadable(path, error);
  }
  return bytesOf(root, path);
}

async function readable<T>(root: string, reading: () => Promise<T>): Promise<T> {
  try {
    return await reading();
  } catch (error) {
    throw error instanceof GitFailure ? gitUnreadable(root, error) : error;
  }
}

async function readGit(root: string): Promise<GitRead | null> {
  const context = await gitContext(root);
  if (context === null) return null;
  await waitForIndex(root);
  const status = await readStatus(root, context);
  const operation = await gitOperation(root, status.unmerged);
  if (operation !== null) throw new BrainError("GIT_OPERATION_IN_PROGRESS", gitOperationMessage(operation, "brain pack"));
  return { context, status };
}

async function readStaged(root: string, { context, status }: GitRead, targets: readonly Target[]): Promise<void> {
  const ownStaging = new Set(status.entries.filter(({ state }) => state === "staged" || state === "partly_staged").map(({ path }) => path));
  const index = await indexEntries(root, context, targets.map(({ path }) => path).filter((path) => ownStaging.has(path)));
  for (const target of targets) {
    const object = index.get(target.path)?.split(" ")[1];
    if (object !== undefined) target.staged = (await git(root, ["cat-file", "blob", object])).stdout;
  }
}

async function refuseUncommittable(root: string, targets: readonly Target[], identityMessage: string): Promise<void> {
  const ignored = await ignoredPaths(root, targets.map(({ path }) => path));
  if (ignored.size > 0) {
    const resolution = "Your .gitignore ignores this file, so the pack can't be committed. Remove the rule that ignores it.";
    throw new BrainError("BRAIN_DIRTY", `Nothing was written. ${[...ignored].join(", ")}: ${resolution}`, { conflicts: [...ignored].map((path) => ({ path, state: "ignored", reason: "ignored", affects: [path], resolution })), unrelated: [] });
  }
  if (!(await hasIdentity(root))) throw new BrainError("GIT_IDENTITY_MISSING", identityMessage);
}

const lines = (bytes: Buffer): string => bytes.toString("utf8").replace(/\r\n/g, "\n");
const recordLine = ({ path, text }: Target): string => `Pack-file: ${path} sha256=${sha(text)}`;

async function recorded(root: string, context: GitContext | null, path: string): Promise<string | null> {
  if (context === null || context.head === null) return null;
  const pattern = `^Pack-file: ${path.replaceAll(".", "\\.")} sha256=[0-9a-f]\\{64\\}$`;
  const message = (await readable(root, () => git(root, ["log", "-1", "--no-show-signature", "--format=%B", "--basic-regexp", `--grep=${pattern}`, context.head!]))).stdout.toString("utf8");
  const start = `Pack-file: ${path} sha256=`;
  return message.split(/\r?\n/).filter((line) => line.startsWith(start)).at(-1)?.slice(start.length) ?? null;
}

async function refuseEdits(root: string, context: GitContext | null, targets: readonly Target[], answer: string | undefined): Promise<void> {
  const files: EditedFile[] = [];
  const versions: Array<[string, ...Array<string | null>]> = [];
  for (const { path, text, inFolder, staged } of targets) {
    const others = [inFolder, staged].flatMap((bytes) => bytes === null || undated(lines(bytes)) === undated(text) ? [] : [lines(bytes)]);
    if (others.length === 0) continue;
    const record = await recorded(root, context, path);
    const edits = others.filter((version) => sha(version) !== record);
    if (edits.length === 0) continue;
    const head = context === null ? null : await headBytes(root, context, path);
    files.push({ path, reason: record === null ? "no-record" : "edited", saved: head !== null && edits.every((version) => version === lines(head)) });
    versions.push([path, ...[inFolder, staged].map((bytes) => bytes === null ? null : sha(bytes))]);
  }
  if (files.length === 0) return;
  const replace = sha(JSON.stringify(versions));
  if (answer === replace) return;
  const again = answer === undefined ? "" : "The version that was answered for isn't the one there now. ";
  const named = files.map(({ path, reason, saved }) => `${path} ${reason === "edited" ? "was changed by hand" : "may hold changes of yours: the brain has no record of writing it"}${saved ? "" : ", and that version isn't in the last commit"}`).join("; ");
  throw new BrainError("PACK_EDITED", `Nothing was written. ${again}${named}. Ask before replacing it, then run the command again with --replace ${replace}`, { replace, files });
}

async function refuseChanged(root: string, targets: readonly Target[]): Promise<void> {
  for (const { path, text } of targets) {
    if ((await bytesOf(root, path))?.equals(Buffer.from(text)) !== true) throw new BrainError("BRAIN_CHANGED", `${path} changed after the private-content scan, so nothing was committed: run brain pack again, which scans again`, { path });
  }
}

async function commitTargets(root: string, context: GitContext, targets: readonly Target[], destination: Destination): Promise<string | null> {
  await waitForIndex(root);
  await refuseChanged(root, targets);
  const paths = targets.map(({ path }) => path);
  const subject = `pack: ${destination}`;
  const before = await readable(root, () => indexEntries(root, context, paths));
  let staged = before;
  let made: string | null | "unknown" = null;
  try {
    if ((await headCommit(root)) !== context.head) throw new Error("HEAD moved since the pack was checked");
    staged = await stageOnly(root, context, paths);
    const { entries } = await readStatus(root, context);
    if (!entries.some(({ path }) => paths.includes(path))) return null;
    const refused = await commitOnly(root, paths, `${subject}\n\n${targets.map(recordLine).join("\n")}`).then(() => null, (error: unknown) => error);
    made = await headCommit(root).catch(() => "unknown");
    if (made === "unknown") throw refused ?? new Error("Git's history can't be read");
    if (made === null || made === context.head) throw refused ?? new Error("Git made no commit");
    await verifyCommit(root, context, made, subject, targets);
    return (await git(root, ["rev-parse", "--short", made])).stdout.toString("utf8").trim();
  } catch (error) {
    const undone = made === null || made === context.head ? null : made === "unknown" ? made : await undoCommit(root, context, made, subject);
    const left: Unresolved[] = await restoreIndex(root, context, paths, before, staged).catch(() => [{ path: "the staging area", reason: "unreadable" }]);
    const reason = (error instanceof GitFailure ? scanStoppedMessage(error.stderr) : null) ?? told(error);
    throw new BrainError("PACK_NOT_COMMITTED", [
      `The pack wasn't committed (${reason}).`,
      ...(undone === true ? ["The commit was undone."] : undone === false ? [`Commit ${made} couldn't be undone. It wasn't pushed: look at it before the next push.`] : undone === "unknown" ? ["Whether a commit was made isn't known, since Git's history can't be read. Nothing was pushed."] : []),
      ...(left.length === 0 ? [] : [`What Git has staged isn't as it was: ${namedPaths(left)}. ${unstageCommand(left, context.head === null) || "Look at `git status`"}.`]),
    ].join(" "), { reason, undone, staging_restored: left.length === 0 });
  }
}

async function verifyCommit(root: string, context: GitContext, commit: string, subject: string, targets: readonly Target[]): Promise<void> {
  if (!(await isCommitOn(root, context.head, subject))) throw new Error("another commit was made at the same time, or a hook changed this one");
  const changed = (await git(root, ["diff-tree", "--root", "-r", "-z", "--no-renames", "--name-only", "--no-commit-id", commit])).stdout.toString("utf8").split("\0").filter((path) => path !== "");
  const own = new Set(targets.map(({ path }) => `${context.prefix}${path}`));
  const different = changed.filter((path) => !own.has(path));
  for (const { path, text } of targets) {
    const scanned = Buffer.from(text);
    const committed = (await git(root, ["cat-file", "blob", `${commit}:${context.prefix}${path}`])).stdout;
    if (!committed.equals(scanned) || (await bytesOf(root, path))?.equals(scanned) !== true) different.push(path);
  }
  if (different.length > 0) throw new Error(`something changed the files while they were committed, a Git hook for example: ${different.join(", ")}`);
}

async function undoCommit(root: string, context: GitContext, commit: string, subject: string): Promise<boolean> {
  try {
    if (!(await isCommitOn(root, context.head, subject))) return false;
    await git(root, context.head === null ? ["update-ref", "-d", "HEAD", commit] : ["update-ref", "-m", `${subject} (undone)`, "HEAD", context.head, commit]);
    return true;
  } catch {
    return false;
  }
}
