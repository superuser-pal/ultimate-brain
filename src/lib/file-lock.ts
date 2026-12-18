import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export const LEFT_AFTER_MS = 3 * 3_600_000;

export async function textAt(root: string, path: string): Promise<string | null> {
  try {
    return await readFile(join(root, path), "utf8");
  } catch {
    return null;
  }
}

export async function createExclusive(root: string, path: string, text: string): Promise<string | null> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  try {
    await writeFile(join(root, path), text, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return null;
    throw error;
  }
  return (await textAt(root, path)) === text ? text : null;
}

export async function oldEnoughToBeLeft(root: string, path: string, now: Date): Promise<boolean> {
  try {
    return now.getTime() - (await stat(join(root, path))).mtimeMs >= LEFT_AFTER_MS;
  } catch {
    return false;
  }
}

export async function changeSerialized(root: string, path: string, now: Date, change: () => Promise<boolean>): Promise<boolean> {
  const changing = `${path}.change`;
  try {
    await mkdir(dirname(join(root, changing)), { recursive: true });
    await writeFile(join(root, changing), `${JSON.stringify({ pid: process.pid, started: now.toISOString() })}\n`, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST" && await oldEnoughToBeLeft(root, changing, now)) await rm(join(root, changing), { force: true }).catch(() => undefined);
    return false;
  }
  try {
    return await change();
  } finally {
    await rm(join(root, changing), { force: true });
  }
}

export function removeIfStill(root: string, path: string, now: Date, text: string): Promise<boolean> {
  return changeSerialized(root, path, now, async () => {
    if ((await textAt(root, path)) !== text) return false;
    await rm(join(root, path), { force: true });
    return true;
  });
}
