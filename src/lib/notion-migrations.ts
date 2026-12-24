import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";

const MIGRATION = /^([0-9]{4})-.+\.md$/;

export const MIGRATION_0_16_0 = "0027-one-place-to-decide.md";

const READ_ONLY_BY_0_16_X = ["review", "questions"];

export function requireMigration0027(config: Record<string, unknown>): void {
  const notion = isRecord(config.notion) ? config.notion : {};
  const databases = isRecord(notion.databases) ? notion.databases : {};
  const keys = READ_ONLY_BY_0_16_X.filter((key) => Object.hasOwn(databases, key)).map((key) => `notion.databases.${key}`);
  if (keys.length > 0) throw new BrainError("MIGRATION_0027_FIRST", "Your Notion space still has the Review or Questions database, which the 0.16.0 Notion migration (0027) reads once before it archives them, and only a 0.16.x CLI can. Install the latest 0.16.x (npm install -g ultimate-brain@0.16), ask your agent to apply migration 0027 with it, then install this version again and run brain upgrade.", { keys });
}

export interface NotionMigrations {
  template_version: string | null;
  newer: string[] | null;
}

export async function notionMigrations(productRoot: string, config: Record<string, unknown>): Promise<NotionMigrations> {
  const notion = isRecord(config.notion) ? config.notion : {};
  const version = typeof notion.template_version === "string" ? notion.template_version : null;
  if (version === null) return { template_version: null, newer: null };
  let files: string[];
  try {
    files = await readdir(join(productRoot, "notion", "migrations"));
  } catch {
    files = [];
  }
  const newer = files.filter((file) => {
    const number = MIGRATION.exec(file)?.[1];
    return number !== undefined && Number(number) > Number(version);
  });
  return { template_version: version, newer: newer.sort() };
}

export function notionMigrationsLine(productRoot: string, migrations: NotionMigrations): string {
  const folder = join(productRoot, "notion", "migrations");
  if (migrations.newer === null) {
    return `Notion: template version unknown, so upgrade can't tell which migrations your space needs; ask your agent which ones apply (${folder}/).`;
  }
  if (migrations.newer.length === 0) return `Notion: your space has every migration (template ${migrations.template_version}).`;
  const count = migrations.newer.length === 1 ? "1 migration" : `${migrations.newer.length} migrations`;
  return `Notion: ${count} newer than your space: ${migrations.newer.map((file) => join(folder, file)).join(", ")}. Ask your agent to apply them ("apply the Notion migrations").`;
}
