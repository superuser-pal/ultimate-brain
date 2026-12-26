import { lstat, realpath, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, sep } from "node:path";

import { BrainError } from "./errors.ts";

const thereAlready = (path: string): BrainError => new BrainError("USAGE", `${path} is there already: give --output a new file, as an earlier plan or render is never taken for this one's`);

export async function requireNewOutput(path: string | undefined, root: string): Promise<void> {
  if (path === undefined) return;
  if (!isAbsolute(path)) throw new BrainError("USAGE", "--output is an absolute path");
  const folder = await realpath(dirname(path)).catch(() => { throw new BrainError("USAGE", `--output is in a folder that isn't there: ${dirname(path)}`); });
  const inside = relative(await realpath(root), folder);
  if (inside === "" || (!isAbsolute(inside) && inside.split(sep)[0] !== "..")) throw new BrainError("USAGE", "--output is outside the brain: it holds what goes to Notion or came from it");
  if (await lstat(path).then(() => true, () => false)) throw thereAlready(path);
}

export async function savedOrShown(path: string | undefined, data: Record<string, unknown>, alsoShown: readonly string[] = []): Promise<Record<string, unknown>> {
  if (path === undefined) return data;
  await writeFile(path, `${JSON.stringify(data)}\n`, { flag: "wx", mode: 0o600 }).catch((error: NodeJS.ErrnoException) => { throw error.code === "EEXIST" ? thereAlready(path) : error; });
  const counts = Object.fromEntries(Object.entries(data).flatMap(([name, list]) => (Array.isArray(list) ? [[name, list.length]] : [])));
  return { output: path, counts, ...Object.fromEntries(alsoShown.map((name) => [name, data[name]])) };
}
