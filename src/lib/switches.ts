import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";

export const FIXED_SWITCHES = [
  { name: "gmail", label: "Gmail" },
  { name: "drive", label: "Google Drive" },
  { name: "slack", label: "Slack" },
  { name: "teams", label: "Microsoft Teams" },
  { name: "calendar", label: "Google Calendar" },
  { name: "claude-desktop", label: "Claude Desktop" },
] as const;

const DATABASE = /^database:([a-z0-9][a-z0-9-]*)$/;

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
  if (database !== null) return `the connected database ${database[1]}`;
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
  const label = switchLabel(name);
  const sentence = label.charAt(0).toUpperCase() + label.slice(1);
  return `${sentence} is switched off, so nothing is read from it or sent to it. To switch it on, say "switch on ${label}" in your agent session, or run: brain switch on ${name}`;
}

export function requireSwitch(config: Record<string, unknown>, name: string): void {
  if (!isSwitchName(name)) throw unknownSwitch(name);
  if (switchState(config, name) === "on") return;
  throw new BrainError("SWITCH_OFF", switchOffMessage(name), { switch: name, label: switchLabel(name), turn_on: `brain switch on ${name}` });
}

export function unknownSwitch(name: string): BrainError {
  return new BrainError("USAGE", `Unknown switch: ${name}. Switches: ${FIXED_SWITCHES.map((entry) => entry.name).join(", ")}, database:<name>`);
}
