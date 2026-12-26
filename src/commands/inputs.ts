import { requireCurrentSnapshot } from "../lib/current-snapshot.ts";
import type { Command, CommandContext } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { isRecord, readJsonInput } from "../lib/input.ts";
import { countsOf, failedPlaces, failuresOf, isComplete } from "../lib/inputs-counts.ts";
import { Effects } from "../lib/inputs-effects.ts";
import { BLOCKERS, QUESTIONS, readLedgers, REASONS, requireOpenLedger, STEPS, updateLedger, writeLedgers, type Ledger } from "../lib/inputs-ledger.ts";
import { moveFromQueue } from "../lib/inputs-move.ts";
import { listPlaces, pageKey, readPullPlan } from "../lib/inputs-places.ts";
import { closedInputs, closeInputs, goingNow, listInputs, maxInputs, openInputs, reopenLostEffects, restOf, type Wanted } from "../lib/inputs.ts";
import { compareCodePoints } from "../lib/notes.ts";
import { RUNS_IGNORE } from "../lib/run-log.ts";
import { catchUpSlot } from "../lib/run-slot.ts";
import { dropFolder } from "../lib/setup.ts";
import { requireOwnPlan } from "../lib/sync-pull.ts";
import { formatTimestamp } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import { inputsPrintedTexts } from "../text/findings.ts";
import { staysEnglish } from "../text/language.ts";
import { ensureIgnored } from "./schedule.ts";

const listOption = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

function chosen<T extends string>(value: unknown, allowed: readonly T[], option: string): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) throw new BrainError("USAGE", `${option} takes one of ${allowed.join(", ")}`);
  return value as T;
}

const inputsList: Command = {
  name: "inputs list",
  usage: "brain inputs list [--snapshot <snapshot.json> | --notion-failed <login|unreachable>] [--pull <plan.json>]… [--unattended] [--only <place>]… [--file <path>]… [--json]",
  summary: "List what this run has to take in, and open or resume its ledger.",
  options: { snapshot: "string", "notion-failed": "string", pull: "list", unattended: "boolean", only: "list", file: "list" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now, environment }) {
    const env = environment.env ?? process.env;
    const { root, config } = brain!;
    const unattended = args.options.unattended === true || (env.UB_RUN_JOB ?? "") !== "";
    const named = listOption(args.options.file);
    const asked = args.options.only === undefined ? null : listOption(args.options.only);
    if (unattended && (asked !== null || named.length > 0)) throw new BrainError("USAGE", "An unattended listing covers every place: it takes no --only and no --file");
    const snapshotPath = args.options.snapshot as string | undefined;
    const failed = args.options["notion-failed"];
    if (failed !== undefined && snapshotPath !== undefined) throw new BrainError("USAGE", "--notion-failed says that Notion couldn't be read: give it without --snapshot");
    const notionFailed = failed === undefined ? null : chosen(failed, ["login", "unreachable"], "--notion-failed");
    const pulls = [];
    for (const path of listOption(args.options.pull)) pulls.push(await readPullPlan(path));
    if (new Set(pulls.map((plan) => plan.place)).size < pulls.length) throw new BrainError("USAGE", "--pull gives two plans of one source");

    const read = await readLedgers(root);
    const workspace = await Workspace.open(brain!);
    const snapshot = snapshotPath === undefined ? null : await requireCurrentSnapshot(workspace, await readJsonInput(snapshotPath, "inputs list", false));
    const places = await listPlaces({ root, config, home: environment.homeDirectory, env, unattended, only: asked, files: named, snapshot, notionFailed, pulls });
    const effects = new Effects(workspace);
    const going = await goingNow(root, now, environment.hostname);
    const only = asked === null && named.length === 0 ? null : places.map((place) => place.name).sort(compareCodePoints);
    const { ledger, resumed, files, others } = await listInputs({
      ledgers: read.ledgers, places, effects, mode: unattended ? "unattended" : "attended", only, slot: catchUpSlot(env), snapshot: snapshot?.digest ?? null, now, going,
    });
    await ensureIgnored(root, RUNS_IGNORE);
    await writeLedgers(root, read, [...others, ledger]);
    const open = openInputs(ledger, effects, others, going, files);
    return {
      data: { run: ledger.id, resumed, places: ledger.places, open, closed: closedInputs(ledger, files), budget: unattended ? maxInputs(config) : null },
      human: inputsPrintedTexts().list(ledger.id, open.length, open.map((input) => `${input.id} ${input.kind} ${input.key}\n`).join(""), failedPlaces(ledger).map(inputsPrintedTexts().not_listed).join("")),
    };
  },
};

function requireRun(args: CommandContext["args"], command: string): string {
  if (typeof args.options.run !== "string") throw new BrainError("USAGE", `brain ${command} needs --run <ledger id>, the run that brain inputs list gave`);
  return args.options.run;
}

async function conflictedPages(path: string, root: string, ledger: Ledger): Promise<Set<string>> {
  const plan = await readJsonInput(path, "inputs close", false);
  if (!isRecord(plan)) throw new BrainError("PLAN_INVALID", "--plan is not a sync plan", { reason: "NO_BINDING" });
  const binding = requireOwnPlan(plan, root);
  if (binding.snapshot === null || binding.snapshot !== ledger.snapshot) throw new BrainError("PLAN_OTHER_SNAPSHOT", "This plan was not made from the snapshot the run's inputs were listed from");
  const conflicts = Array.isArray(plan.conflicts) ? plan.conflicts.filter(isRecord) : [];
  return new Set(conflicts.map((conflict) => pageKey(String(conflict.page_id))));
}

const OUTCOME_OPTIONS = ["taken", "proposed", "duplicate", "dropped", "empty", "blocked", "deferred"] as const;

async function wantedOf({ options }: CommandContext["args"], root: string, ledger: Ledger): Promise<Wanted> {
  const given = OUTCOME_OPTIONS.filter((name) => options[name] !== undefined);
  if (given.length !== 1) throw new BrainError("USAGE", `brain inputs close takes one outcome: ${OUTCOME_OPTIONS.map((name) => `--${name}`).join(", ")}`);
  const outcome = given[0]!;
  const only = (option: string, allowed: boolean) => { if (options[option] !== undefined && !allowed) throw new BrainError("USAGE", `--${option} doesn't go with --${outcome}`); };
  only("no-notes", outcome === "taken");
  only("plan", outcome === "blocked" && options.blocked === "ROW_CONFLICTED");
  only("code", outcome === "deferred" && options.deferred === "question");
  switch (outcome) {
    case "taken": return { outcome, noNotes: options["no-notes"] === true };
    case "proposed": return { outcome, proposal: String(options.proposed) };
    case "duplicate": return { outcome, source: String(options.duplicate) };
    case "dropped":
    case "empty": return { outcome };
    case "blocked": {
      const code = chosen(options.blocked, BLOCKERS, "--blocked");
      if (code === "ROW_CONFLICTED" && options.plan === undefined) throw new BrainError("USAGE", "--blocked ROW_CONFLICTED needs --plan <plan.json>");
      return { outcome, code, conflicted: options.plan === undefined ? null : await conflictedPages(String(options.plan), root, ledger) };
    }
    case "deferred": {
      const reason = chosen(options.deferred, REASONS, "--deferred");
      return reason === "question" ? { outcome, reason, code: chosen(options.code, QUESTIONS, staysEnglish("--deferred question needs --code, which")) } : { outcome, reason };
    }
  }
}

function requireRestReason(wanted: Wanted): void {
  if (wanted.outcome === "deferred" && (wanted.reason === "budget" || wanted.code === "LEFT_BY_USER")) return;
  throw new BrainError("USAGE", "--rest takes --deferred budget, or --deferred question --code LEFT_BY_USER");
}

const inputsClose: Command = {
  name: "inputs close",
  usage: "brain inputs close <input id> | --rest --run <ledger id> (--taken [--no-notes] | --proposed <prp id> | --duplicate <src id> | --dropped | --empty | --blocked <code> [--plan <plan.json>] | --deferred <reason> [--code <code>]) [--json]",
  summary: "Close an input of the run's ledger against an effect the program sees, or set it aside with a reason.",
  options: { run: "string", rest: "boolean", taken: "boolean", "no-notes": "boolean", proposed: "string", duplicate: "string", dropped: "boolean", empty: "boolean", blocked: "string", plan: "string", deferred: "string", code: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now }) {
    const { root, config } = brain!;
    const run = requireRun(args, "inputs close");
    const [id] = args.positionals;
    if ((id === undefined) === (args.options.rest !== true)) throw new BrainError("USAGE", "brain inputs close needs an input id, or --rest for every input still open");
    const read = await readLedgers(root);
    const ledger = requireOpenLedger(read, run);
    const wanted = await wantedOf(args, root, ledger);
    if (id === undefined) requireRestReason(wanted);
    const effects = new Effects(await Workspace.open(brain!));
    const ids = id === undefined ? restOf(ledger, effects) : [id];
    const next = await closeInputs(ids, wanted, { ledger, effects, config }, now);
    if (next !== ledger) await updateLedger(root, read, next);
    const closed = closedInputs(next, new Map()).filter((input) => ids.includes(input.id));
    const { open } = countsOf(next);
    return { data: { run, closed, open }, human: inputsPrintedTexts().closed(closed.map((input) => `${input.id} ${inputsPrintedTexts().outcomes[input.outcome!]}\n`).join(""), open) };
  },
};

const inputsFinish: Command = {
  name: "inputs finish",
  usage: "brain inputs finish --run <ledger id> [--failed <step>]… [--json]",
  summary: "Check each closed input again, name what is still open, and compute the run's counts.",
  options: { run: "string", failed: "list" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const { root } = brain!;
    const run = requireRun(args, "inputs finish");
    const given = listOption(args.options.failed).map((step) => chosen(step, STEPS, "--failed"));
    const read = await readLedgers(root);
    const ledger = requireOpenLedger(read, run);
    const effects = new Effects(await Workspace.open(brain!));
    const checked: Ledger = { ...await reopenLostEffects(ledger, effects), steps_failed: STEPS.filter((step) => given.includes(step)), touched: formatTimestamp(now) };
    const complete = isComplete(checked);
    const counts = countsOf(checked);
    await updateLedger(root, read, { ...checked, finished: complete ? checked.touched : null, counts: complete ? counts : null });
    const open = openInputs(checked, effects);
    const failures = failuresOf(checked);
    const places = failedPlaces(checked);
    return {
      data: { run, complete, counts, failures, open, failed_places: places },
      exitCode: complete ? 0 : 1,
      human: complete ? inputsPrintedTexts().complete(counts.inputs, counts.left, counts.skipped, counts.failed) : inputsPrintedTexts().incomplete(open.map((input) => inputsPrintedTexts().open(input.id, input.kind, input.key)).join(""), places.map(inputsPrintedTexts().not_listed).join("")),
    };
  },
};

const inputsMove: Command = {
  name: "inputs move",
  usage: "brain inputs move <file> [--skipped] [--json]",
  summary: "Move one file of the drop folder to its processed/ folder once the brain took it in, or to skipped/ after the user's no.",
  options: { skipped: "boolean" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, environment }) {
    const [file] = args.positionals;
    if (file === undefined || file.trim() === "") throw new BrainError("USAGE", "brain inputs move needs the file, as brain inputs list names it");
    const { root } = brain!;
    const home = environment.homeDirectory;
    const env = environment.env ?? process.env;
    const { ledgers } = await readLedgers(root);
    const effects = new Effects(await Workspace.open(brain!));
    const data = await moveFromQueue(file, { root, folder: await dropFolder(root, home), home, env, skipped: args.options.skipped === true, job: env.UB_RUN_JOB ?? "", ledgers, effects });
    return { data, human: data.moved ? inputsPrintedTexts().moved(file, data.to) : inputsPrintedTexts().nothing_to_move(data.to) };
  },
};

export const INPUTS_COMMANDS: readonly Command[] = [inputsList, inputsClose, inputsFinish, inputsMove];
