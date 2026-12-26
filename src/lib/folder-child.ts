import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, realpath, stat } from "node:fs/promises";
import { join } from "node:path";

const BEAT_MS = 1_000;

const say = (line: Record<string, unknown>) => { process.stdout.write(`${JSON.stringify(line)}\n`); };
const codeOf = (error: unknown): string => String((error as NodeJS.ErrnoException).code ?? "UNKNOWN");

async function hashOf(path: string): Promise<string> {
  const hash = createHash("sha256");
  let beat = Date.now();
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk as Buffer);
    if (Date.now() - beat < BEAT_MS) continue;
    beat = Date.now();
    say({ beat: true });
  }
  return hash.digest("hex");
}

async function look(folder: string, read: boolean, inside: string): Promise<void> {
  say({ real: await realpath(folder), directory: (await stat(folder)).isDirectory() });
  if (inside !== "") {
    const names = await readdir(join(folder, inside)).catch((error: unknown) => {
      if (codeOf(error) === "ENOENT") return [];
      return null;
    });
    say({ names });
  }
  if (!read) return;
  await readdir(folder);
  say({ read: true });
}

async function list(folder: string, left: readonly string[]): Promise<void> {
  const names = (await readdir(folder)).sort();
  say({ beat: true });
  for (const name of names) {
    const dot = name.lastIndexOf(".");
    if (name.startsWith(".") || (dot > 0 && left.includes(name.slice(dot).toLowerCase()))) continue;
    try {
      const path = join(folder, name);
      const info = await stat(path);
      if (info.isFile()) say({ name, hash: await hashOf(path), modified: info.mtimeMs });
    } catch (error) {
      if (codeOf(error) !== "ENOENT") throw error;
    }
  }
}

const [work, path, ...rest] = process.argv.slice(2) as [string, string, ...string[]];
try {
  if (work === "look") await look(path, rest[0] === "read", rest[1] ?? "");
  else if (work === "list") await list(path, rest);
  else say({ hash: await hashOf(path) });
  say({ done: true });
} catch (error) {
  say({ error: codeOf(error) });
}
