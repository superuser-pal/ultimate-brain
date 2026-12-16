import { mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface RunFolder {
  path: string;
  files: string;
  limits: string;
}

const LIMITS = { permissions: { blockWritesOutsideWorkingDirectories: true } };

export async function makeRunFolder(runId: string): Promise<RunFolder> {
  const folder = await runFolderOf(runId);
  await mkdir(folder.path, { mode: 0o700 });
  try {
    await mkdir(folder.files, { mode: 0o700 });
    await writeFile(folder.limits, `${JSON.stringify(LIMITS)}\n`, { mode: 0o600 });
  } catch (error) {
    await removeRunFolder(runId);
    throw error;
  }
  return folder;
}

export async function removeRunFolder(runId: string): Promise<string | null> {
  if (!/^run-[0-9a-z]{8}$/.test(runId)) return null;
  const { path } = await runFolderOf(runId);
  try {
    await rm(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    return null;
  } catch {
    return path;
  }
}

async function runFolderOf(runId: string): Promise<RunFolder> {
  const path = join(await realpath(tmpdir()), `ultimate-brain-${runId}`);
  return { path, files: join(path, "files"), limits: join(path, "limits.json") };
}
