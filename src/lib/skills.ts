import { lstat } from "node:fs/promises";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { BrainError } from "./errors.ts";

export interface InstalledProduct { root: string; version: string; source: boolean; }
let productRootOverride: { root: string; source?: boolean } | undefined;

export function setInstalledProductRootForTests(root: string | undefined, source?: boolean): void {
  productRootOverride = root === undefined ? undefined : { root, source };
}

export const SUB_AGENTS = [".claude/agents/ultimate-assistant.md", ".claude/agents/brain-reader.md"] as const;
export const WRITE_PATH = ".agents/write-path.md";
export const PRODUCT_FILES = [...SUB_AGENTS, WRITE_PATH] as const;

export function installedProduct(): InstalledProduct {
  let folder = productRootOverride?.root ?? resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  try { folder = realpathSync(folder); } catch {}
  for (;;) {
    const manifest = join(folder, "package.json");
    if (existsSync(manifest)) {
      const value = JSON.parse(readFileSync(manifest, "utf8")) as { name?: unknown; version?: unknown };
      if (value.name === "ultimate-brain" && typeof value.version === "string") {
        return {
          root: folder,
          version: value.version,
          source: productRootOverride?.source ?? existsSync(join(folder, "src", "cli.ts")),
        };
      }
    }
    const parent = dirname(folder);
    if (parent === folder) throw new BrainError("INTERNAL", "installed package not found: no ultimate-brain package.json");
    folder = parent;
  }
}

export async function assertPlainPath(root: string, path: string, last: "file" | "folder" = "file"): Promise<void> {
  const parts = path.split("/");
  for (let index = 1; index <= parts.length; index += 1) {
    const current = parts.slice(0, index).join("/");
    let metadata;
    try {
      metadata = await lstat(join(root, current));
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
      throw error;
    }
    if (metadata.isSymbolicLink()) throw new BrainError("OUTSIDE_ROOT", `Refusing to write through a symbolic link: ${current}`);
    const wantFolder = index < parts.length || last === "folder";
    if (wantFolder && !metadata.isDirectory()) throw new BrainError("OUTSIDE_ROOT", `Expected a folder: ${current}`);
    if (!wantFolder && !metadata.isFile()) throw new BrainError("OUTSIDE_ROOT", `Expected a file: ${current}`);
  }
}
