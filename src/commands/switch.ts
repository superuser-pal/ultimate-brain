import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { isSwitchName, listSwitches, requireSwitch, switchLabel, switchState, switchToCheck, unknownSwitch, withoutASwitch, withSwitch, type SwitchState } from "../lib/switches.ts";
import { switchTexts } from "../text/access.ts";
import { staysEnglish } from "../text/language.ts";

const listCommand: Command = {
  name: "switch",
  usage: "brain switch [--json]",
  summary: "List what reaches outside the computer, and whether each is switched on.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain }) {
    const switches = listSwitches(brain!.config);
    return { data: { switches }, human: switches.map((entry) => switchTexts().listed(entry.label, entry.state)).join("") };
  },
};

function setCommand(state: SwitchState): Command {
  return {
    name: staysEnglish(`switch ${state}`),
    usage: `brain switch ${state} <name> [--json]`,
    summary: `Switch ${state} something that reaches outside the computer.`,
    options: {},
    maxPositionals: 1,
    needsBrain: true,
    async run({ args, brain }) {
      const given = nameGiven(args.positionals, state);
      const config = brain!.config;
      const none = withoutASwitch(config, given);
      if (none !== undefined) return { data: { ...none, changed: false }, human: `${none.says}\n` };
      const name = known(given);
      const label = switchLabel(name);
      if (switchState(config, name) === state) {
        return { data: { name, label, state, changed: false }, human: switchTexts().already(label, state) };
      }
      const next = withSwitch(config, name, state);
      const schemas = loadSchemas();
      if (!schemas.brain(next)) throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json would be invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
      await atomicWriteFile(brain!.root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
      return { data: { name, label, state, changed: true }, human: switchTexts().now(label, state) };
    },
  };
}

const checkCommand: Command = {
  name: "switch check",
  usage: "brain switch check <name> [--json]",
  summary: "Refuse unless a switch is on.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain }) {
    const given = nameGiven(args.positionals, "check");
    const none = withoutASwitch(brain!.config, given);
    if (none !== undefined) return { data: { ...none }, human: `${none.says}\n` };
    const name = known(switchToCheck(brain!.config, given));
    requireSwitch(brain!.config, name);
    return { data: { name, label: switchLabel(name), state: "on" }, human: switchTexts().isOn(switchLabel(name)) };
  },
};

function nameGiven(positionals: readonly string[], word: string): string {
  const [name] = positionals;
  if (name === undefined) throw new BrainError("USAGE", `brain switch ${word} needs a switch's name`);
  return name;
}

function known(name: string): string {
  if (!isSwitchName(name)) throw unknownSwitch(name);
  return name;
}

export const SWITCH_COMMANDS: readonly Command[] = [listCommand, setCommand("on"), setCommand("off"), checkCommand];
