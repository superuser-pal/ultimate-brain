import { isRecord } from "./input.ts";
import { openMigration, packageMigrations, migrationRecords } from "./migration-record.ts";
import { readLock } from "./skills-pin.ts";
import { comparePrecedence } from "./skills-range.ts";
import type { InstalledProduct } from "./skills.ts";
import { staysEnglish } from "../text/language.ts";
import { versionTexts, withEnglish } from "../text/status.ts";

export type VersionState = "cli_older" | "brain_older" | "migration_open" | "space_newer" | "space_older" | "ok";
export interface VersionCheck { state: VersionState; running: string; recorded: string | null; template: string | null; newest_migration: string | null; open_migration: string | null; fix: string | null }

export interface VersionResult { check: VersionCheck; message: string | null; english?: string }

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
  const checked = (state: VersionState, fix: string | null): VersionCheck => ({ state, running, recorded, template, newest_migration: newest, open_migration: open, fix });
  type Said = ReturnType<typeof versionTexts>;
  const result = (state: VersionState, fix: (said: Said) => string, message: (said: Said, fix: string) => string): VersionResult =>
    ({ check: checked(state, fix(versionTexts())), ...withEnglish(() => { const said = versionTexts(); return message(said, fix(said)); }) });

  if (!product.source) {
    if (recorded !== null && comparePrecedence(running, recorded) < 0) {
      return result("cli_older", () => staysEnglish(`npm install -g ultimate-brain@${recorded}`), (said, fix) => said.cli_older(recorded, running, fix));
    }
    if (recorded === null || comparePrecedence(running, recorded) > 0) {
      return result("brain_older", () => "brain upgrade", (said) => said.brain_older(running, recorded));
    }
  }
  if (open !== null) return result("migration_open", (said) => said.continue_migration(open), (said) => said.migration_open(open));
  if (template !== null && newest !== null && template > newest) {
    const applied = migrationRecords(root).some(({ migration, record }) => migration === template && record?.outcome === "applied");
    return result("space_newer", (said) => applied ? said.undo_migration(template) : staysEnglish("npm install -g ultimate-brain@latest"), (said, fix) => said.space_newer(template, newest, fix));
  }
  if (template !== null && newest !== null && template < newest) {
    const behind = numbers.filter((number) => number > template).length;
    return result("space_older", (said) => said.apply_migrations, (said) => said.space_older(behind));
  }
  return { check: checked("ok", null), message: null };
}
