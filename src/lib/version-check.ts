import { isRecord } from "./input.ts";
import { openMigration, packageMigrations, migrationRecords } from "./migration-record.ts";
import { readLock } from "./skills-pin.ts";
import { comparePrecedence } from "./skills-range.ts";
import type { InstalledProduct } from "./skills.ts";

export type VersionState = "cli_older" | "brain_older" | "migration_open" | "space_newer" | "space_older" | "ok";
export interface VersionCheck { state: VersionState; running: string; recorded: string | null; template: string | null; newest_migration: string | null; open_migration: string | null; fix: string | null }

export interface VersionResult { check: VersionCheck; message: string | null }

export async function versionCheck(root: string, config: Record<string, unknown>, product: InstalledProduct): Promise<VersionResult> {
  const running = product.version;
  const lock = readLock(root);
  const recorded = lock.kind === "valid" ? lock.lock.installed_by : null;
  const notion = isRecord(config.notion) ? config.notion : {};
  const template = typeof notion.template_version === "string" && /^\d{4}$/.test(notion.template_version) ? notion.template_version : null;
  let numbers: string[];
  try { numbers = [...(await packageMigrations(product.root)).keys()]; } catch { numbers = []; }
  const newest = numbers.at(-1) ?? null;
  const open = openMigration(root);
  const result = (state: VersionState, fix: string | null, message: string | null): VersionResult => ({ check: { state, running, recorded, template, newest_migration: newest, open_migration: open, fix }, message });

  if (!product.source) {
    if (recorded !== null && comparePrecedence(running, recorded) < 0) {
      const fix = `npm install -g ultimate-brain@${recorded}`;
      return result("cli_older", fix, `This brain was last upgraded by ${recorded}, and the installed version is ${running}: run ${fix}.`);
    }
    if (recorded === null || comparePrecedence(running, recorded) > 0) {
      return result("brain_older", "brain upgrade", `The installed version is ${running}, and this brain was ${recorded === null ? "never upgraded by it" : `last upgraded by ${recorded}`}: run brain upgrade.`);
    }
  }
  if (open !== null) return result("migration_open", `say "continue Notion migration ${open}"`, `Notion migration ${open} stopped halfway: say "continue Notion migration ${open}", or "undo" it.`);
  if (template !== null && newest !== null && template > newest) {
    const applied = migrationRecords(root).some(({ migration, record }) => migration === template && record?.outcome === "applied");
    const fix = applied ? `say "undo Notion migration ${template}"` : "npm install -g ultimate-brain@latest";
    return result("space_newer", fix, `Your Notion space has migration ${template}, and this version knows them up to ${newest}: ${fix}.`);
  }
  if (template !== null && newest !== null && template < newest) {
    const behind = numbers.filter((number) => number > template).length;
    return result("space_older", 'say "apply the Notion migrations"', `Your Notion space is ${behind} migration${behind === 1 ? "" : "s"} behind: say "apply the Notion migrations".`);
  }
  return result("ok", null, null);
}
