import { branchCheck } from "./branch.ts";
import { parseFrontmatter } from "./frontmatter.ts";
import { NOTE_FOLDERS } from "./notes.ts";
import { bytesOf } from "./restoration.ts";
import { keepOpen, openReviews } from "./run-check.ts";
import type { Job } from "./schedule.ts";
import { allowedFingerprints, scanAddedLines, scanStoppedMessage, stagedAddedLines } from "./secret-scan.ts";
import { commitOnly, GitFailure, gitContext, gitOperation, headCommit, indexEntries, readStatus, restoreIndex, stageOnly, type GitContext } from "./upgrade-git.ts";
import { MAX_PATHS } from "./write-list.ts";
import { staysEnglish } from "../text/language.ts";

export type NotSavedWhy = "merge" | "rebase" | "cherry-pick" | "revert" | "bisect" | "conflicts" | "secret" | "broken" | "commit" | "hook";
export type BeforeLaunch =
  | { go: true; saved: { commit: string; count: number } | null }
  | { go: false; reason: "state-unreadable" | "off-working-branch"; saved: null }
  | { go: false; reason: "not-saved"; why: NotSavedWhy; paths: string[]; saved: null }
  | { go: false; reason: "review-needed"; paths: string[]; review: string; saved: null };

const JOB_WORDS: Record<Job, string> = { "catch-up": staysEnglish("the catch-up"), "weekly-review": staysEnglish("the weekly review") };
const unreadable: BeforeLaunch = { go: false, reason: "state-unreadable", saved: null };
const first = (paths: readonly string[]): string[] => paths.slice(0, MAX_PATHS);

export const savedMessage = (job: Job): string => staysEnglish(`Your changes, saved before ${JOB_WORDS[job]}`);

export async function saveYourChanges(root: string, job: Job, config: Record<string, unknown>): Promise<BeforeLaunch> {
  try {
    return await saveFirst(root, job, config);
  } catch {
    return unreadable;
  }
}

async function saveFirst(root: string, job: Job, config: Record<string, unknown>): Promise<BeforeLaunch> {
  const context = await gitContext(root);
  if (context === null) return unreadable;
  const { branch } = await branchCheck(root);
  if (branch === null) return unreadable;
  if (!branch.on_working) return { go: false, reason: "off-working-branch", saved: null };
  const status = await readStatus(root, context);
  const listed = status.entries.map(({ path }) => path);

  const open = await openReviews(root);
  const held = open.map(({ review, waiting }) => ({ review, paths: waiting.filter((path) => listed.includes(path)) })).find(({ paths }) => paths.length > 0);
  if (held !== undefined) return { go: false, reason: "review-needed", paths: first(held.paths), review: held.review.run, saved: null };
  await keepOpen(root, open);
  if (listed.length === 0) return { go: true, saved: null };

  const operation = await gitOperation(root, status.unmerged);
  if (operation !== null) return { go: false, reason: "not-saved", why: operation as NotSavedWhy, paths: first(listed), saved: null };
  const broken = await brokenPaths(root, listed);
  if (broken.length > 0) return { go: false, reason: "not-saved", why: "broken", paths: first(broken), saved: null };
  return commitYourChanges(root, job, context, listed, config);
}

async function brokenPaths(root: string, paths: readonly string[]): Promise<string[]> {
  const broken: string[] = [];
  for (const path of paths) {
    const note = path.endsWith(".md") && NOTE_FOLDERS.some((folder) => path.startsWith(`${folder}/`));
    if (!note && path !== "brain.json") continue;
    const bytes = await bytesOf(root, path);
    if (bytes === null) continue;
    try {
      if (note) parseFrontmatter(bytes.toString("utf8"));
      else JSON.parse(bytes.toString("utf8"));
    } catch {
      broken.push(path);
    }
  }
  return broken;
}

async function commitYourChanges(root: string, job: Job, context: GitContext, paths: readonly string[], config: Record<string, unknown>): Promise<BeforeLaunch> {
  const before = await indexEntries(root, context, paths);
  const ours = await stageOnly(root, context, paths);
  const putBack = () => restoreIndex(root, context, paths, before, ours);
  const scan = scanAddedLines(await stagedAddedLines(root), allowedFingerprints(config));
  if (scan.findings.length > 0) {
    await putBack();
    return { go: false, reason: "not-saved", why: "secret", paths: first([...new Set(scan.findings.map(({ path }) => path))]), saved: null };
  }
  try {
    await commitOnly(root, paths, savedMessage(job));
  } catch (error) {
    if ((await headCommit(root)) === context.head) {
      await putBack();
      const why = error instanceof GitFailure && scanStoppedMessage(error.stderr) !== null ? "hook" : "commit";
      return { go: false, reason: "not-saved", why, paths: first(paths), saved: null };
    }
  }
  const commit = await headCommit(root);
  if (commit === null || commit === context.head) return unreadable;
  return { go: true, saved: { commit, count: paths.length } };
}
