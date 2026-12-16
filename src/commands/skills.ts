import type { Command, CommandContext } from "../lib/command.ts";
import { unifiedDiff } from "../lib/diff.ts";
import { BrainError } from "../lib/errors.ts";
import { makeOwn, moveBaseline, productChanges, takeProduct, type Tree } from "../lib/own-skills-write.ts";
import { installedProduct } from "../lib/skills.ts";
import { TREES } from "../lib/skills-snapshot.ts";
import { refusedEdits, refusedMessage, refusedName } from "../lib/skill-edits.ts";
import { recordRefusals } from "../lib/skill-refusals.ts";
import { isGitWorkTree } from "../lib/secret-scan.ts";

function skillName({ args }: CommandContext, command: string): string {
  const name = args.positionals[0];
  if (name === undefined || name.trim() === "") throw new BrainError("USAGE", `brain skills ${command} needs the skill's name`);
  return name;
}

const base = { needsBrain: true, allowInvalidBrainConfig: true } as const;
const countOf = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

const ownCommand: Command = {
  ...base,
  name: "skills own",
  usage: `brain skills own <name> [--unattended yes|no] [--from ${TREES.join("|")}] [--json]`,
  summary: "Make a product skill your own version, with the edit it holds; no upgrade overwrites it.",
  options: { unattended: "string", from: "string" },
  maxPositionals: 1,
  async run(context) {
    const name = skillName(context, "own");
    const { unattended, from } = context.args.options;
    if (unattended !== undefined && unattended !== "yes" && unattended !== "no") throw new BrainError("USAGE", "--unattended is yes or no");
    if (from !== undefined && !(TREES as readonly unknown[]).includes(from)) throw new BrainError("USAGE", `--from is ${TREES.join(" or ")}`);
    const data = await makeOwn(context.brain!.root, name, {
      ...(unattended === undefined ? {} : { unattended: unattended === "yes" }), ...(from === undefined ? {} : { from: from as Tree }),
    }, installedProduct());
    const text = { kept: `It started from the product's ${data.baseline}.`, unknown: `The text of ${data.baseline} isn't in your brain, so later changes of the product's show its whole skill.`, none: "It was never a copy of the product's." }[data.base];
    return { data, human: `${name} is your own version now: no upgrade overwrites it. ${text}\nScheduled runs ${data.unattended ? "use it" : "don't use it yet"}. ${countOf(data.files.length, "file")} changed.\n` };
  },
};

const changesCommand: Command = {
  ...base,
  name: "skills changes",
  usage: "brain skills changes <name> [--json]",
  summary: "Show what the product changed in a skill since the version yours last looked at.",
  options: {},
  maxPositionals: 1,
  async run(context) {
    const name = skillName(context, "changes");
    const { files, ...found } = await productChanges(context.brain!.root, name, installedProduct());
    const listed = files.map(({ path, change, before, after }) => ({ path, change, diff: change === "changed" && before !== null && after !== null ? unifiedDiff(before, after) : null }));
    const unseen = found.base === "kept" ? [] : [found.base === "unknown"
      ? `The text of ${found.baseline} isn't in your brain, so this is the product's whole skill.`
      : "Yours was never a copy of it, so this is the product's whole skill."];
    const lines = found.to === null
      ? [`The product no longer has ${name}: yours stays.`]
      : listed.length === 0
        ? [`The product's ${name} hasn't changed since ${found.baseline}.`]
        : [...unseen, `The product's ${name}, ${found.base === "kept" ? `${found.baseline} to ${found.to}` : found.to}:`, ...listed.flatMap(({ path, change, diff }) => [`${path} (${change})`, ...(diff === null ? [] : [diff])])];
    return { data: { ...found, files: listed }, human: `${lines.join("\n")}\n` };
  },
};

const lookedCommand: Command = {
  ...base,
  name: "skills looked",
  usage: "brain skills looked <name> <version> [--json]",
  summary: "Record that you looked at the product's version of a skill of yours.",
  options: {},
  maxPositionals: 2,
  async run(context) {
    const name = skillName(context, "looked");
    const version = context.args.positionals[1];
    if (version === undefined) throw new BrainError("USAGE", "brain skills looked needs the version brain skills changes showed");
    const data = await moveBaseline(context.brain!.root, name, version, installedProduct());
    return { data, human: `Your ${name} has seen the product's ${version}.\n` };
  },
};

const productCommand: Command = {
  ...base,
  name: "skills product",
  usage: "brain skills product <name> [--json]",
  summary: "Take the product's version of a skill; yours stays in Git.",
  options: {},
  maxPositionals: 1,
  async run(context) {
    const name = skillName(context, "product");
    const data = await takeProduct(context.brain!.root, name, installedProduct());
    const first = data.version === null ? `The product no longer has ${name}, so its folders are gone.` : `${name} is the product's ${data.version}.`;
    return { data, human: `${first}${data.back === null ? "" : `\nYours is in Git at ${data.yours_in}: ${data.back}`}\n` };
  },
};

const checkCommand: Command = {
  ...base,
  name: "skills check",
  usage: "brain skills check [--json]",
  summary: "Refuse a commit that edits a skill the product ships, and name the way to your own version.",
  options: {},
  maxPositionals: 0,
  async run({ brain, now }) {
    const root = brain!.root;
    if (!(await isGitWorkTree(root))) throw new BrainError("BRAIN_NOT_GIT", "The brain isn't a Git working tree, so there is no commit to check.");
    const edits = await refusedEdits(root, installedProduct());
    if (edits.length > 0) {
      await recordRefusals(root, [...new Set(edits.map(refusedName))], now);
      const message = refusedMessage(edits);
      throw new BrainError("SKILL_EDITED", message.split("\n")[0]!, edits, message);
    }
    return { data: { refused: [] }, human: "" };
  },
};

export const SKILLS_COMMANDS: readonly Command[] = [ownCommand, changesCommand, lookedCommand, productCommand, checkCommand];
