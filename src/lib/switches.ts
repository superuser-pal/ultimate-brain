import { switchTexts } from "../text/access.ts";
import { language, staysEnglish } from "../text/language.ts";
import { databasesOf, isConnected } from "./databases.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { label, normalName, notionManifest } from "./notion-manifest.ts";

export const FIXED_SWITCHES = [
  { name: "gmail", label: "Gmail" },
  { name: "drive", label: staysEnglish("Google Drive") },
  { name: "slack", label: "Slack" },
  { name: "teams", label: staysEnglish("Microsoft Teams") },
  { name: "calendar", label: staysEnglish("Google Calendar") },
] as const;

const DATABASE = /^database:([a-z0-9][a-z0-9-]*)$/;
const DATABASE_PREFIX = "database:";

export type SwitchState = "on" | "off";

export interface SwitchView {
  name: string;
  label: string;
  state: SwitchState;
}

export function isSwitchName(name: string): boolean {
  return FIXED_SWITCHES.some((entry) => entry.name === name) || DATABASE.test(name);
}

export function switchLabel(name: string): string {
  const fixed = FIXED_SWITCHES.find((entry) => entry.name === name);
  if (fixed !== undefined) return fixed.label;
  const database = DATABASE.exec(name);
  if (database !== null) return switchTexts().database(database[1]!);
  throw unknownSwitch(name);
}

export function storedSwitches(config: Record<string, unknown>): Record<string, unknown> {
  const settings = config.settings;
  return isRecord(settings) && isRecord(settings.switches) ? settings.switches : {};
}

export function switchState(config: Record<string, unknown>, name: string): SwitchState {
  return storedSwitches(config)[name] === "on" ? "on" : "off";
}

export function listSwitches(config: Record<string, unknown>): SwitchView[] {
  const databases = Object.keys(storedSwitches(config)).filter((name) => DATABASE.test(name)).sort();
  return [...FIXED_SWITCHES.map((entry) => entry.name), ...databases].map((name) => ({ name, label: switchLabel(name), state: switchState(config, name) }));
}

export function withSwitch(config: Record<string, unknown>, name: string, state: SwitchState): Record<string, unknown> {
  const settings = isRecord(config.settings) ? config.settings : {};
  return { ...config, settings: { ...settings, switches: { ...storedSwitches(config), [name]: state } } };
}

export function withoutSwitch(config: Record<string, unknown>, name: string): Record<string, unknown> {
  const stored = storedSwitches(config);
  if (!(name in stored)) return config;
  const { [name]: _gone, ...switches } = stored;
  return { ...config, settings: { ...(config.settings as Record<string, unknown>), switches } };
}

export function switchOffMessage(name: string): string {
  return switchTexts().refused(switchLabel(name), name);
}

export function requireSwitch(config: Record<string, unknown>, name: string): void {
  if (!isSwitchName(name)) throw unknownSwitch(name);
  if (switchState(config, name) === "on") return;
  const database = DATABASE.exec(name)?.[1];
  if (database !== undefined && !databasesOf(config).some((entry) => entry.name === database)) throw noDatabase(config, database);
  throw new BrainError("SWITCH_OFF", switchOffMessage(name), { switch: name, label: switchLabel(name), turn_on: staysEnglish(`brain switch on ${name}`) });
}

export interface NoSwitch {
  name: string;
  label: string;
  state: "no_switch";
  says: string;
}

const spokenName = (text: string): string => normalName(text.replace(/[_-]+/g, " "));

function connectedAs(config: Record<string, unknown>, given: string): string | undefined {
  const wanted = spokenName(given);
  const databases = databasesOf(config);
  return (databases.find((entry) => spokenName(entry.name) === wanted) ?? databases.find((entry) => spokenName(entry.title) === wanted))?.name;
}

function databaseGiven(name: string): string | undefined {
  const given = name.slice(DATABASE_PREFIX.length);
  return name.toLowerCase().startsWith(DATABASE_PREFIX) && given.trim() !== "" ? given : undefined;
}

export function withoutASwitch(config: Record<string, unknown>, name: string): NoSwitch | undefined {
  if (normalName(name) === "notion") return { name: "notion", label: "Notion", state: "no_switch", says: switchTexts().notionHasNone };
  const given = databaseGiven(name);
  if (given === undefined || connectedAs(config, given) !== undefined) return undefined;
  const wanted = spokenName(given);
  const own = notionManifest().databases.find((database) => [database.key, ...Object.values(database.labels), ...Object.values(database.former ?? {}).flat()].some((one) => spokenName(one) === wanted));
  if (own === undefined) return undefined;
  const shown = label(own, language());
  return { name: `${DATABASE_PREFIX}${own.key}`, label: shown, state: "no_switch", says: switchTexts().ownHasNone(shown) };
}

export function switchToCheck(config: Record<string, unknown>, name: string): string {
  const given = databaseGiven(name);
  if (given === undefined) return name;
  const connected = connectedAs(config, given);
  if (connected === undefined) throw noDatabase(config, given);
  return `${DATABASE_PREFIX}${connected}`;
}

function noDatabase(config: Record<string, unknown>, name: string): BrainError {
  const connected = databasesOf(config).filter(isConnected).map((entry) => entry.name);
  return new BrainError("DATABASE_NOT_FOUND", switchTexts().noneNamed(name, connected.join(", ")), { name, state: null, connected });
}

export function unknownSwitch(name: string): BrainError {
  return new BrainError("USAGE", `Unknown switch: ${name}. Switches: ${FIXED_SWITCHES.map((entry) => entry.name).join(", ")}, database:<name>. Notion and the brain's own databases in it have none.`);
}
