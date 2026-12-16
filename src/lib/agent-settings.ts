import { isRecord } from "./input.ts";

export const AGENT_SETTINGS = ".claude/settings.json";

const RETIRED_PLUGIN = [["enabledPlugins", "ultimate-brain@ultimate-brain"], ["extraKnownMarketplaces", "ultimate-brain"]] as const;

type Json = Record<string, unknown>;

export interface SettingsPlan {
  action: "created" | "updated" | "removed" | "skipped" | "unchanged";
  content?: string;
  given: string[];
  problem?: string;
}

export function shippedSignInRules(template: string): string[] {
  return (JSON.parse(template) as { permissions: { deny: string[] } }).permissions.deny;
}

export function givenSignInRules(config: unknown): string[] | null {
  if (!isRecord(config)) return null;
  const settings = config.settings === undefined ? {} : config.settings;
  if (!isRecord(settings)) return null;
  return Array.isArray(settings.sign_in_rules) ? settings.sign_in_rules.filter((rule): rule is string => typeof rule === "string") : [];
}

export function withGivenSignInRules(config: Json, rules: readonly string[]): Json {
  const settings = isRecord(config.settings) ? config.settings : {};
  return { ...config, settings: { ...settings, sign_in_rules: [...(givenSignInRules(config) ?? []), ...rules] } };
}

export function planAgentSettings(before: string | null, shipped: readonly string[], given: readonly string[] | null): SettingsPlan {
  const fresh = given === null ? [] : shipped.filter((rule) => !given.includes(rule));
  let value: unknown = {};
  if (before !== null) {
    try {
      value = JSON.parse(before);
    } catch {
      return { action: "skipped", given: [], problem: "is not valid JSON" };
    }
  }
  if (!isRecord(value)) return fresh.length === 0 ? { action: "unchanged", given: [] } : { action: "skipped", given: [], problem: "is not a JSON object" };
  const cleared = withoutRetiredPlugin(value);
  const permissions = cleared.permissions ?? {};
  if (fresh.length > 0 && !isRecord(permissions)) return { action: "skipped", given: [], problem: "has a permissions that is not an object" };
  const deny = isRecord(permissions) ? permissions.deny ?? [] : [];
  if (fresh.length > 0 && !Array.isArray(deny)) return { action: "skipped", given: [], problem: "has a permissions.deny that is not a list" };
  const added = Array.isArray(deny) ? fresh.filter((rule) => !deny.includes(rule)) : [];
  const next = added.length === 0 ? cleared : { ...cleared, permissions: { ...permissions, deny: [...deny as unknown[], ...added] } };
  if (next === value) return { action: "unchanged", given: fresh };
  if (Object.keys(next).length === 0) return { action: "removed", given: fresh };
  return { action: before === null ? "created" : "updated", content: `${JSON.stringify(next, null, 2)}\n`, given: fresh };
}

export function settingsProblem(problem: string, given: readonly string[] | null, shipped: readonly string[]): string {
  const waiting = given !== null && shipped.some((rule) => !given.includes(rule));
  return `${AGENT_SETTINGS} ${problem}; left unchanged.${waiting ? " The rules that stop Claude Code reading your sign-in files are not in it: fix the file, then run brain upgrade again." : ""}`;
}

function withoutRetiredPlugin(value: Json): Json {
  let next = value;
  for (const [key, retired] of RETIRED_PLUGIN) {
    const entries = next[key];
    if (!isRecord(entries) || !(retired in entries)) continue;
    const kept = Object.fromEntries(Object.entries(entries).filter(([name]) => name !== retired));
    next = Object.keys(kept).length > 0
      ? { ...next, [key]: kept }
      : Object.fromEntries(Object.entries(next).filter(([name]) => name !== key));
  }
  return next;
}
