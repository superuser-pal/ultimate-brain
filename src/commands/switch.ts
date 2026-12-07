import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { isSwitchName, listSwitches, requireSwitch, switchLabel, switchState, unknownSwitch, withSwitch, type SwitchState } from "../lib/switches.ts";

const listCommand: Command = {
  name: "switch",
  usage: "brain switch [--json]",
  summary: "List what reaches outside the computer, and whether each is switched on.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain }) {
    const switches = listSwitches(brain!.config);
    return { data: { switches }, human: switches.map((entry) => `${entry.state === "on" ? "on " : "off"} ${entry.label}\n`).join("") };
  },
};

function setCommand(state: SwitchState): Command {
  return {
    name: `switch ${state}`,
    usage: `brain switch ${state} <name> [--json]`,
    summary: `Switch ${state} something that reaches outside the computer.`,
    options: {},
    maxPositionals: 1,
    needsBrain: true,
    async run({ args, brain }) {
      const name = nameOf(args.positionals, state);
      const config = brain!.config;
      const label = switchLabel(name);
      if (switchState(config, name) === state) {
        return { data: { name, label, state, changed: false }, human: `${label} is already ${state}\n` };
      }
      const next = withSwitch(config, name, state);
      const schemas = loadSchemas();
      if (!schemas.brain(next)) throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json would be invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
      await atomicWriteFile(brain!.root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
      return { data: { name, label, state, changed: true }, human: `${label}: ${state}\n` };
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
    const name = nameOf(args.positionals, "check");
    requireSwitch(brain!.config, name);
    return { data: { name, label: switchLabel(name), state: "on" }, human: `${switchLabel(name)} is on\n` };
  },
};

function nameOf(positionals: readonly string[], word: string): string {
  const [name] = positionals;
  if (name === undefined) throw new BrainError("USAGE", `brain switch ${word} needs a switch's name`);
  if (!isSwitchName(name)) throw unknownSwitch(name);
  return name;
}

export const SWITCH_COMMANDS: readonly Command[] = [listCommand, setCommand("on"), setCommand("off"), checkCommand];
