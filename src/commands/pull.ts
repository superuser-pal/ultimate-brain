import { readFile, unlink } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";

import { schemaProblems } from "../lib/assistant-dismissals.ts";
import type { Brain } from "../lib/brain.ts";
import type { Command } from "../lib/command.ts";
import { isPullApp, orderedRule, PASSED_PATH, PULL_APPS, requireConnected, rulePath, serializePassList, serializeRule, type Connected, type PassList, type PullApp, type SourceRule } from "../lib/connected.ts";
import { DATABASE_NAME, databasesOf, orderedDatabase, type TagCheck } from "../lib/databases.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicCreateFile, resolveWritableTarget } from "../lib/fs-safe.ts";
import { assertNoProblems, isRecord, readJsonInput, unknownKeys, type InputProblem } from "../lib/input.ts";
import type { LogEntry } from "../lib/log.ts";
import { checkListing, planPull, type PullRule } from "../lib/pull-plan.ts";
import { checkResult, pullLogEntry, updatedPassList } from "../lib/pull-record.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { requireSwitch } from "../lib/switches.ts";
import { formatTimestamp } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import { forgottenInputs } from "../lib/eligibility.ts";
import { requireSuppressions } from "../lib/suppressions.ts";
import { pullTexts } from "../text/access.ts";
import { staysEnglish } from "../text/language.ts";

const DEFAULT_BUDGET = 20;
const EMPTY: PassList = { files: [], skipped: [] };

function appArgument(value: string | undefined): PullApp {
  if (value === undefined || !isPullApp(value)) throw new BrainError("USAGE", `brain pull rule needs an app: ${PULL_APPS.join(", ")}`);
  return value;
}

function ruleLog(app: PullApp, action: string): LogEntry {
  return { op: "pull-rule", id: "-", title: "", pairs: [["rule", app], ["action", action]] };
}

function checkedRule(app: PullApp, input: unknown, before: SourceRule | undefined, now: Date): SourceRule {
  if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be an object" }]);
  const given = input as Record<string, unknown>;
  const problems: InputProblem[] = unknownKeys(given, ["take", "tag", "tag_name", "area", "areas", "never", "when"], "");
  const check: TagCheck = before !== undefined && before.tag === given.tag ? before.check : { state: "new" };
  const rule = { ...given, app, check, updated: formatTimestamp(now) } as unknown as SourceRule;
  const validate = loadSchemas().connected("rule");
  if (problems.length === 0 && app !== "drive" && given.areas !== undefined) problems.push({ pointer: "/areas", message: "goes only with drive" });
  if (problems.length === 0 && app === "slack" && given.tag === "saved") problems.push({ pointer: "/tag", message: "must be a channel's id: saved items are no longer Slack's tag" });
  if (problems.length === 0 && !validate(rule)) problems.push(...schemaProblems(validate.errors));
  if (problems.length === 0) {
    rule.areas?.forEach((entry, index, areas) => {
      if (areas.findIndex((other) => other.folder === entry.folder) !== index) problems.push({ pointer: `/areas/${index}/folder`, message: "is listed twice" });
    });
  }
  assertNoProblems(problems);
  if (rule.never?.length === 0) delete rule.never;
  return orderedRule(rule);
}

function assertAreas(workspace: Workspace, rule: SourceRule): void {
  const named: Array<[string, string]> = [["/area", rule.area], ...(rule.areas ?? []).map((entry, index): [string, string] => [staysEnglish(`/areas/${index}/area`), entry.area])];
  const problems = named.filter(([, id]) => workspace.get(id)?.type !== "area").map(([pointer, id]) => ({ pointer, message: `${id} is not an existing area` }));
  if (problems.length > 0) throw new BrainError("UNKNOWN_ID", `${problems[0]!.pointer} ${problems[0]!.message}`, problems);
}

async function removeRule(brain: Brain, app: PullApp, now: Date): Promise<void> {
  const { rules, passed } = requireConnected(brain.root);
  const path = rulePath(app);
  if (!rules.has(app)) throw noRule(app);
  const workspace = await Workspace.open(brain);
  if (passed !== undefined) {
    const others = { files: passed.files.filter((file) => file.rule !== app), skipped: passed.skipped.filter((item) => item.rule !== app) };
    if (!isDeepStrictEqual(others, passed)) workspace.writeText(PASSED_PATH, serializePassList(others));
  }
  const { target } = await resolveWritableTarget(brain.root, path);
  const original = await readFile(target, "utf8");
  await unlink(target);
  try {
    await workspace.commit([ruleLog(app, "removed")], now);
  } catch (error) {
    await atomicCreateFile(brain.root, path, original);
    throw error;
  }
}

function noRule(app: PullApp): BrainError {
  return new BrainError("RULE_NOT_FOUND", `There is no source rule for ${app} (${rulePath(app)}): write one with brain pull rule ${app}`, { rule: app });
}

const pullRuleCommand: Command = {
  name: "pull rule",
  usage: "brain pull rule <app> --input <file|-> [--dry-run] [--json]\n       brain pull rule <app> --remove [--json]",
  summary: "Write or remove a connected app's source rule: what to take, its tag, its Area and what never to take. Switches nothing on.",
  options: { input: "string", "dry-run": "boolean", remove: "boolean" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now }) {
    const app = appArgument(args.positionals[0]);
    const path = rulePath(app);
    const dryRun = args.options["dry-run"] === true;
    const input = args.options.input as string | undefined;
    if (args.options.remove === true) {
      if (input !== undefined || dryRun) throw new BrainError("USAGE", "--remove goes alone");
      await removeRule(brain!, app, now);
      return { data: { app, path, action: "removed", check: null, dry_run: false }, human: pullTexts().rule(app, pullTexts().actions.removed) };
    }
    const given = await readJsonInput(input, "pull rule");
    const before = requireConnected(brain!.root).rules.get(app);
    const rule = checkedRule(app, given, before, now);
    const workspace = await Workspace.open(brain!);
    assertAreas(workspace, rule);
    const unchanged = before !== undefined && isDeepStrictEqual({ ...orderedRule(before), updated: "" }, { ...rule, updated: "" });
    const action = before === undefined ? "created" : unchanged ? "unchanged" : "changed";
    if (!unchanged && !dryRun) {
      workspace.writeText(path, serializeRule(rule));
      await workspace.commit([ruleLog(app, action)], now);
    }
    return { data: { app, path, action, check: rule.check, dry_run: dryRun }, human: pullTexts().rule(app, pullTexts().actions[action]) };
  },
};

function ruleArgument(value: string | undefined, word: string): string {
  if (value === undefined || !(isPullApp(value) || (value.startsWith("database:") && DATABASE_NAME.test(value.slice("database:".length))))) {
    throw new BrainError("USAGE", `brain pull ${word} needs a rule: ${PULL_APPS.join(", ")} or database:<name>`);
  }
  return value;
}

function assertConfig(config: Record<string, unknown>, label: string): void {
  const { brain } = loadSchemas();
  if (!brain(config)) throw new BrainError("BRAIN_CONFIG_INVALID", `${label}: ${describeErrors(brain.errors).join("; ")}`);
}

function openRule(brain: Brain, name: string): { rule: PullRule; check: TagCheck; connected: Connected } {
  requireSwitch(brain.config, name);
  const connected = requireConnected(brain.root);
  if (isPullApp(name)) {
    const rule = connected.rules.get(name);
    if (rule === undefined) throw noRule(name);
    return { rule: { name, kind: name, rule }, check: rule.check, connected };
  }
  assertConfig(brain.config, staysEnglish("brain.json fails its schema"));
  const database = name.slice("database:".length);
  const entry = databasesOf(brain.config).find((candidate) => candidate.name === database);
  if (entry?.state !== "source") throw new BrainError("DATABASE_NOT_FOUND", `No database named ${database} is connected in source mode (brain.json databases)`, { name: database, state: entry?.state ?? null });
  return { rule: { name, kind: entry.app, entry }, check: entry.check ?? { state: "new" }, connected };
}

function assertNotRefused(name: string, check: TagCheck): void {
  if (check.state !== "refused") return;
  throw new BrainError("RULE_REFUSED", `The rule ${name} is refused: its connector can't filter by your tag. Change the tag, or forget the rule`, { rule: name, at: check.at, untagged: check.untagged });
}

function budgetOf(config: Record<string, unknown>): number {
  const value = isRecord(config.budgets) ? config.budgets.pull_max_items : undefined;
  return typeof value === "number" ? value : DEFAULT_BUDGET;
}

const pullPlanCommand: Command = {
  name: "pull plan",
  usage: "brain pull plan <rule> --input <file|-> [--json]",
  summary: "Check what an agent listed from a connected app or database, and say what to read. Writes nothing.",
  options: { input: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain }) {
    const name = ruleArgument(args.positionals[0], "plan");
    const { rule, check, connected } = openRule(brain!, name);
    assertNotRefused(name, check);
    const items = checkListing(rule, await readJsonInput(args.options.input as string | undefined, "pull plan", false));
    const { notes } = await Workspace.open(brain!);
    const plan = planPull(rule, items, notes, connected.passed ?? EMPTY, budgetOf(brain!.config), forgottenInputs(requireSuppressions(brain!.root).suppressions));
    return { data: plan, human: plan.refused ? pullTexts().refused(name, plan.untagged) : pullTexts().planned(name, plan.taken, plan.left) };
  },
};

function liveRules(brain: Brain, connected: Connected): Set<string> {
  return new Set([...connected.rules.keys(), ...databasesOf(brain.config).filter((entry) => entry.state === "source").map((entry) => `database:${entry.name}`)]);
}

const pullRecordCommand: Command = {
  name: "pull record",
  usage: "brain pull record <rule> --input <file|-> [--json]",
  summary: "Record a pull's result: the tag check, the files passed over, the items not kept, and one log line of counts.",
  options: { input: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now }) {
    const name = ruleArgument(args.positionals[0], "record");
    const { rule, check: before, connected } = openRule(brain!, name);
    const input = await readJsonInput(args.options.input as string | undefined, "pull record", false);
    const workspace = await Workspace.open(brain!);
    const sourceKeys = new Set(workspace.notes.filter((note) => note.type === "source").map((note) => String(note.attributes.source_key)));
    const result = checkResult(input, name, sourceKeys);
    if (!result.plan.refused) assertNotRefused(name, before);

    const at = formatTimestamp(now);
    const check: TagCheck = result.plan.refused ? { state: "refused", at, untagged: result.plan.untagged } : { state: "passed", at };
    if ("rule" in rule) workspace.writeText(rulePath(rule.name), serializeRule({ ...rule.rule, check }));
    else {
      const config = { ...brain!.config, databases: databasesOf(brain!.config).map((entry) => (entry.name === rule.entry.name ? orderedDatabase({ ...entry, check }) : entry)) };
      assertConfig(config, staysEnglish("brain.json would be invalid"));
      workspace.writeText("brain.json", `${JSON.stringify(config, null, 2)}\n`);
    }
    const { list, skippedAdded } = updatedPassList(connected.passed ?? EMPTY, result, at, liveRules(brain!, connected));
    const validate = loadSchemas().connected("passList");
    if (!validate(list)) assertNoProblems([{ pointer: "/plan/batches", message: "is not what pull plan returned" }]);
    if (connected.passed !== undefined || list.files.length > 0 || list.skipped.length > 0) workspace.writeText(PASSED_PATH, serializePassList(list));
    await workspace.commit([pullLogEntry(result)], now);
    const data = { rule: name, check, passed_added: result.passed.length, skipped_added: skippedAdded, log: staysEnglish(`log/${at.slice(0, 7)}.md`) };
    return { data, human: pullTexts().rule(name, pullTexts().checks[check.state]) };
  },
};

export const PULL_COMMANDS: readonly Command[] = [pullRuleCommand, pullPlanCommand, pullRecordCommand];
