import { isRecord } from "./input.ts";

export const MODULES = ["domains", "orgs", "documents", "reports", "tasks", "planning", "factories"] as const;

export const RETIRED_MODULE = "knowledge";

export type ModuleName = (typeof MODULES)[number];

export const MODULE_DEFAULTS: Readonly<Record<ModuleName, boolean>> = {
  domains: false,
  orgs: true,
  documents: false,
  reports: false,
  tasks: false,
  planning: false,
  factories: false,
};

export const MODULE_DATABASES: Readonly<Record<ModuleName, readonly string[]>> = {
  domains: ["domains"],
  orgs: ["orgs"],
  documents: ["documents"],
  reports: ["documents"],
  tasks: [],
  planning: ["goals", "key_results"],
  factories: ["factories"],
};

const MODULE_FOR_TYPE: Readonly<Record<string, ModuleName>> = {
  domain: "domains",
  org: "orgs",
  reference: "documents",
  goal: "planning",
};

export function isModuleName(value: string): value is ModuleName {
  return (MODULES as readonly string[]).includes(value);
}

export function storedModules(config: Record<string, unknown>): Record<ModuleName, boolean> {
  const block = config.modules;
  if (!isRecord(block)) return Object.fromEntries(MODULES.map((name) => [name, name !== "domains" && name !== "factories"])) as Record<ModuleName, boolean>;
  return Object.fromEntries(MODULES.map((name) => [name, typeof block[name] === "boolean" ? block[name] : MODULE_DEFAULTS[name]])) as Record<ModuleName, boolean>;
}

export function factoriesAsked(config: Record<string, unknown>): boolean {
  return isRecord(config.modules) && typeof config.modules.factories === "boolean";
}

export function storedBlock(config: Record<string, unknown>): Partial<Record<ModuleName, boolean>> {
  const { factories, ...rest } = storedModules(config);
  return factoriesAsked(config) ? { ...rest, factories } : rest;
}

export function modulesOf(config: Record<string, unknown>): Record<ModuleName, boolean> {
  const stored = storedModules(config);
  return { ...stored, reports: stored.reports && stored.documents };
}

export function moduleForType(type: string): ModuleName | null {
  return MODULE_FOR_TYPE[type] ?? null;
}

export function moduleForDatabase(key: string): ModuleName | null {
  const name = MODULES.find((module) => MODULE_DATABASES[module].includes(key));
  return name ?? null;
}

export function typeIsOn(config: Record<string, unknown>, type: string): boolean {
  const module = moduleForType(type);
  return module === null || modulesOf(config)[module];
}

export function databaseId(config: Record<string, unknown>, key: string): string {
  const notion = config.notion;
  const databases = isRecord(notion) && isRecord(notion.databases) ? notion.databases : {};
  const legacy = key === "inbox" ? "capture_inbox" : key === "documents" ? "references" : null;
  const value = databases[key] === undefined && legacy !== null ? databases[legacy] : databases[key];
  return typeof value === "string" ? value : "";
}

export const TASKS_FACTORY = "tasks.factory";

export function taskFactoryProperty(config: Record<string, unknown>): string {
  const tasks = isRecord(config.notion) && isRecord(config.notion.tasks) ? config.notion.tasks : {};
  const value = isRecord(tasks.properties) ? tasks.properties.factory : undefined;
  return typeof value === "string" ? value : "";
}

export function missingFor(config: Record<string, unknown>, module: ModuleName): string[] {
  const missing = MODULE_DATABASES[module].filter((key) => databaseId(config, key) === "");
  const notion = config.notion;
  const tasks = isRecord(notion) && isRecord(notion.tasks) ? notion.tasks : {};
  if (module === "tasks" && (typeof tasks.database !== "string" || tasks.database === "")) missing.push("tasks");
  if (module === "factories" && modulesOf(config).tasks && taskFactoryProperty(config) === "") missing.push(TASKS_FACTORY);
  return missing;
}

export function withModules(config: Record<string, unknown>, block: Partial<Record<ModuleName, boolean>>): Record<string, unknown> {
  const anchor = "modules" in config ? "modules" : "settings" in config ? "settings" : "budgets" in config ? "budgets" : null;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (key !== "modules") next[key] = value;
    if (key === anchor) next.modules = block;
  }
  if (anchor === null) next.modules = block;
  return next;
}
