import { realpathSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

import { MARKER_FILE, WORKFLOW_POINTER } from "./brain-marker.ts";
import type { Brain } from "./brain.ts";
import { WRITING_COMMANDS } from "./command-lists.ts";
import { BrainError } from "./errors.ts";
import { factoriesOf, factoryPath } from "./factories.ts";
import { folderKey, linkedRepos } from "./repos.ts";
import { openTexts } from "../text/upgrade.ts";

export function otherBrainAround(brain: Brain, currentFolder: string | undefined, home?: string): string | null {
  const start = realFolder(currentFolder);
  if (start === null) return null;
  const connected = connectedFolders(brain.config, home);
  for (let folder = start; ; folder = dirname(folder)) {
    if (isFile(join(folder, "brain.json"))) return folderKey(folder) === folderKey(brain.root) ? null : folder;
    if (isFile(join(folder, MARKER_FILE)) || isFile(join(folder, WORKFLOW_POINTER)) || connected.has(folderKey(folder))) return null;
    if (dirname(folder) === folder) return null;
  }
}

export function guardWrongBrain(command: string, brain: Brain, inside: string): string {
  if (WRITING_COMMANDS.includes(command)) {
    throw new BrainError(
      "WRONG_BRAIN",
      openTexts().wrong_brain(command, brain.root, inside),
      { brain: brain.root, inside },
    );
  }
  return openTexts().other_brain(brain.root, inside);
}

function connectedFolders(config: Record<string, unknown>, home?: string): Set<string> {
  const factories = factoriesOf(config).filter((entry) => entry.archived !== true).map((entry) => factoryPath(config, entry));
  const paths: unknown[] = [...linkedRepos(config).map((repo) => repo.path), ...factories];
  return new Set(paths.filter((path): path is string => typeof path === "string" && path !== "").map((path) => folderKey(path, home)));
}

function realFolder(folder: string | undefined): string | null {
  try {
    return realpathSync.native(folder ?? process.cwd());
  } catch {
    return null;
  }
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}
