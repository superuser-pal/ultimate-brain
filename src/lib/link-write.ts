import { readdir, rmdir } from "node:fs/promises";
import { join } from "node:path";

import type { PlannedFile } from "./managed-block.ts";
import { putBack, writeFailed, type Written } from "./restoration.ts";
import { TREES } from "./skills-snapshot.ts";
import { writeChanges, type Action, type Change } from "./tree-files.ts";
import { linkWriteTexts } from "../text/remaining.ts";

export async function applyLinkedRepo(root: string, planned: readonly PlannedFile[], retired: readonly string[], again: string): Promise<void> {
  const say = linkWriteTexts();
  const written: Written = { kept: [], folders: [] };
  const [marker, ...files] = planned;
  const changes = [...files, marker!].filter((file) => file.before !== file.after)
    .map((file): Change => ({ path: file.path, action: plannedAction(file) as Action, content: file.after ?? undefined, planned: file.before ?? undefined }));
  try {
    await writeChanges(root, changes, written);
  } catch (error) {
    throw writeFailed(say.what, error, await putBack(root, written), null, say.next(again));
  }
  for (const name of retired) for (const tree of TREES) await removeEmptyFolders(join(root, tree, name));
}

export function plannedAction(file: PlannedFile): "created" | "updated" | "unchanged" | "removed" {
  return file.before === null ? "created" : file.after === null ? "removed" : file.before === file.after ? "unchanged" : "updated";
}

async function removeEmptyFolders(folder: string): Promise<void> {
  let entries;
  try { entries = await readdir(folder, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) if (entry.isDirectory()) await removeEmptyFolders(join(folder, entry.name));
  await rmdir(folder).catch(() => undefined);
}
