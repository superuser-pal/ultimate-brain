import { isRecord, type InputProblem } from "./input.ts";
import type { Note } from "./notes.ts";
import { switchState, storedSwitches } from "./switches.ts";

export const DATABASE_NAME = /^[a-z0-9][a-z0-9-]*$/;
export const ROLES = ["title", "status", "due", "project", "area", "owner", "tag"] as const;

export type Role = (typeof ROLES)[number];
export type DatabaseApp = "notion" | "sheets";
export type DatabaseState = "known" | "source" | "reference" | "ignored";

export interface MappedProperty {
  name: string;
  id?: string;
}

export type RoleMap = Partial<Record<Role, MappedProperty>>;

export type TagCheck = { state: "new" } | { state: "passed"; at: string } | { state: "refused"; at: string; untagged: number };

export interface DatabaseEntry {
  name: string;
  title: string;
  app: DatabaseApp;
  id?: string;
  sheet?: string;
  area?: string;
  project?: string;
  purpose?: string;
  write?: "no" | "yes";
  state: DatabaseState;
  offered?: string;
  map?: RoleMap;
  never?: string[];
  check?: TagCheck;
}

const KEY_ORDER = ["name", "title", "app", "id", "sheet", "area", "project", "purpose", "write", "state", "offered", "map", "never", "check"] as const;

export function databasesOf(config: Record<string, unknown>): DatabaseEntry[] {
  return Array.isArray(config.databases) ? config.databases.filter(isRecord) as unknown as DatabaseEntry[] : [];
}

export function orderedDatabase(entry: DatabaseEntry): DatabaseEntry {
  return Object.fromEntries(KEY_ORDER.filter((key) => entry[key] !== undefined).map((key) => [key, entry[key]])) as unknown as DatabaseEntry;
}

export function isConnected(entry: DatabaseEntry): boolean {
  return entry.state === "source" || entry.state === "reference";
}

function placeKey(entry: Pick<DatabaseEntry, "app" | "id" | "sheet">): string {
  const id = entry.app === "notion" ? String(entry.id).replaceAll("-", "").toLowerCase() : entry.id;
  return JSON.stringify([entry.app, id, entry.sheet ?? null]);
}

export function samePlace(databases: readonly DatabaseEntry[], place: Pick<DatabaseEntry, "app" | "id" | "sheet">): DatabaseEntry | undefined {
  return databases.find((entry) => entry.id !== undefined && placeKey(entry) === placeKey(place));
}

export function orderedRoles(map: RoleMap): Array<[Role, MappedProperty]> {
  return ROLES.flatMap((role) => (map[role] === undefined ? [] : [[role, map[role]] as [Role, MappedProperty]]));
}

export function repeatedProperties(app: DatabaseApp, map: RoleMap): InputProblem[] {
  const seen = new Map<string, Role>();
  const problems: InputProblem[] = [];
  for (const [role, property] of orderedRoles(map)) {
    const key = String(app === "notion" ? property.id : property.name);
    const before = seen.get(key);
    if (before === undefined) seen.set(key, role);
    else problems.push({ pointer: `/map/${role}`, message: `names the same property as ${before}` });
  }
  return problems;
}

export function databaseProblems(config: Record<string, unknown>, notes: readonly Note[]): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  const places = new Map<string, string>();
  const typeOf = (id: string) => notes.find((note) => note.id === id)?.type;
  for (const entry of databasesOf(config)) {
    if (names.has(entry.name)) problems.push(`databases: the name ${entry.name} is repeated`);
    names.add(entry.name);
    if (entry.id !== undefined) {
      const before = places.get(placeKey(entry));
      if (before === undefined) places.set(placeKey(entry), entry.name);
      else problems.push(`databases: ${entry.name} is the same ${entry.app} database as ${before}`);
    }
    if (entry.area !== undefined && typeOf(entry.area) !== "area") problems.push(`databases: ${entry.name} is in the Area ${entry.area}, which doesn't exist`);
    if (entry.project !== undefined && typeOf(entry.project) !== "project") problems.push(`databases: ${entry.name} is in the Project ${entry.project}, which doesn't exist`);
    for (const problem of repeatedProperties(entry.app, entry.map ?? {})) problems.push(`databases: ${entry.name} ${problem.pointer} ${problem.message}`);
  }
  return problems;
}

export function strayDatabaseSwitches(config: Record<string, unknown>): string[] {
  const connected = new Set(databasesOf(config).filter(isConnected).map((entry) => `database:${entry.name}`));
  return Object.keys(storedSwitches(config))
    .filter((name) => name.startsWith("database:") && switchState(config, name) === "on" && !connected.has(name))
    .sort()
    .map((name) => `the switch ${name} is on, and no connected database has that name; switch it off: brain switch off ${name}`);
}

export interface DatabaseRead {
  filter_properties?: string[];
  columns?: string[];
  sheet?: string;
}

export function databaseRead(entry: DatabaseEntry): DatabaseRead | null {
  if (!isConnected(entry) || entry.map === undefined) return null;
  const properties = orderedRoles(entry.map).map(([, property]) => property);
  return entry.app === "notion"
    ? { filter_properties: properties.map((property) => String(property.id)) }
    : { columns: properties.map((property) => property.name), sheet: entry.sheet! };
}
