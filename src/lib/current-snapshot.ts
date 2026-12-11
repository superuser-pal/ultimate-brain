import { isRecord } from "./input.ts";
import type { Note } from "./notes.ts";
import { expectedDatabases, readPull, requireEveryRead, requireNothingPublishedSince, requireRecordedSnapshot, snapshotDigest, type Pull, type SnapshotBinding } from "./sync-pull.ts";
import { notesOfRows, parseSnapshot } from "./sync.ts";
import type { Workspace } from "./workspace.ts";

export interface CurrentSnapshot {
  digest: string;
  snapshot: ReturnType<typeof parseSnapshot>;
  pull: Pull;
  bound: SnapshotBinding;
  matched: Note[];
}

export async function requireCurrentSnapshot(workspace: Workspace, raw: unknown): Promise<CurrentSnapshot> {
  const digest = isRecord(raw) ? snapshotDigest(raw) : "";
  const snapshot = parseSnapshot(raw);
  const { pull, snapshot: bound } = requireRecordedSnapshot(raw, digest, await readPull(workspace.root));
  const matched = notesOfRows(workspace, snapshot);
  requireNothingPublishedSince(pull, matched);
  requireEveryRead(expectedDatabases(workspace.config), bound.reads);
  return { digest, snapshot, pull, bound, matched };
}
