import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { resolveBrainDirectory, type ResolveBrainDirectoryOptions } from "./brain-path.ts";
import { BrainError } from "./errors.ts";
import { openTexts } from "../text/upgrade.ts";

export interface Brain {
  root: string;
  config: Record<string, unknown>;
}

export async function openBrain(options: ResolveBrainDirectoryOptions = {}, allowInvalidConfig = false): Promise<Brain> {
  const root = await resolveBrainDirectory(options);
  const configPath = join(root, "brain.json");

  let raw: string;
  try {
    raw = await readFile(configPath, "utf8");
  } catch {
    throw new BrainError("BRAIN_NOT_FOUND", openTexts().not_a_brain(root));
  }

  let config: unknown;
  try {
    config = JSON.parse(raw);
  } catch (error) {
    if (allowInvalidConfig) return { root, config: {} };
    const detail = error instanceof Error ? error.message : String(error);
    throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json is not valid JSON: ${detail}`);
  }
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    throw new BrainError("BRAIN_CONFIG_INVALID", "brain.json must be a JSON object");
  }

  const version = (config as Record<string, unknown>).schema_version;
  if (version !== 1) {
    throw new BrainError(
      "SCHEMA_VERSION_UNSUPPORTED",
      openTexts().schema_version(JSON.stringify(version)),
    );
  }

  return { root, config: config as Record<string, unknown> };
}
