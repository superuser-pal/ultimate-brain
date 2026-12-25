import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { migrationTexts } from "../text/upgrade.ts";

const MIGRATION = /^([0-9]{4})-.+\.md$/;

export const MIGRATION_0_16_0 = "0027-one-place-to-decide.md";

const READ_ONLY_BY_0_16_X = ["review", "questions"];

export function requireMigration0027(config: Record<string, unknown>): void {
  const notion = isRecord(config.notion) ? config.notion : {};
  const databases = isRecord(notion.databases) ? notion.databases : {};
  const keys = READ_ONLY_BY_0_16_X.filter((key) => Object.hasOwn(databases, key)).map((key) => `notion.databases.${key}`);
  if (keys.length > 0) throw new BrainError("MIGRATION_0027_FIRST", migrationTexts().needs_0027, { keys });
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
  const say = migrationTexts();
  if (migrations.newer === null) return say.unknown(folder);
  if (migrations.newer.length === 0) return say.up_to_date(migrations.template_version);
  return say.newer(migrations.newer.map((file) => join(folder, file)));
}
