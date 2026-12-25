import type { Command, CommandContext } from "../lib/command.ts";
import { unifiedDiff } from "../lib/diff.ts";
import { BrainError } from "../lib/errors.ts";
import { makeOwn, moveBaseline, productChanges, takeProduct, type Tree } from "../lib/own-skills-write.ts";
import { installedProduct } from "../lib/skills.ts";
import { TREES } from "../lib/skills-snapshot.ts";
import { refusedEdits, refusedMessage, refusedName } from "../lib/skill-edits.ts";
import { recordRefusals } from "../lib/skill-refusals.ts";
import { isGitWorkTree } from "../lib/secret-scan.ts";
import { ownSkillTexts } from "../text/upgrade.ts";

function skillName({ args }: CommandContext, command: string): string {
  const name = args.positionals[0];
  if (name === undefined || name.trim() === "") throw new BrainError("USAGE", `brain skills ${command} needs the skill's name`);
  return name;
}

const base = { needsBrain: true, allowInvalidBrainConfig: true } as const;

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
    const say = ownSkillTexts().made_own;
    const text = data.base === "none" ? say.none : say[data.base](data.baseline);
    return { data, human: say.done(name, text, data.unattended, data.files.length) };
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
    const say = ownSkillTexts().changes;
    const unseen = found.base === "kept" ? [] : [found.base === "unknown" ? say.unknown(found.baseline) : say.none];
    const lines = found.to === null
      ? [say.gone(name)]
      : listed.length === 0
        ? [say.same(name, found.baseline)]
        : [...unseen, say.head(name, found.base === "kept" ? found.baseline : null, found.to), ...listed.flatMap(({ path, change, diff }) => [say.file(path, change), ...(diff === null ? [] : [diff])])];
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
    return { data, human: ownSkillTexts().looked(name, version) };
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
    const say = ownSkillTexts().took;
    return { data, human: say.done(data.version === null ? say.gone(name) : say.version(name, data.version), data.yours_in, data.back) };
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
    if (!(await isGitWorkTree(root))) throw new BrainError("BRAIN_NOT_GIT", ownSkillTexts().not_git);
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
