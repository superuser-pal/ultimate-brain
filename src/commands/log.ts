import type { Command, Warning } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { LEDGER_MISSING, ledgerToLog, markLogged, unattendedPairs } from "../lib/inputs-log.ts";
import { appendLog, formatLogLine } from "../lib/log.ts";
import { findLogLines } from "../lib/log-find.ts";
import { withRunSlot } from "../lib/run-slot.ts";
import { scanNotes } from "../lib/notes.ts";
import { waitingProposals } from "../lib/proposals.ts";
import { Workspace } from "../lib/workspace.ts";

const OP = /^[a-z][a-z0-9-]*$/;
const KEY = /^[a-z][a-z0-9_]*$/;

export const logCommand: Command = {
  name: "log",
  usage: "brain log <op> [<id>|-] [--title <title>] [<key>=<value>…] [--json]",
  summary: "Append one operation line to log/<YYYY-MM>.md.",
  options: { title: "string" },
  needsBrain: true,
  async run({ args, brain, now, environment }) {
    const [op, ...rest] = args.positionals;
    if (op === undefined || !OP.test(op)) {
      throw new BrainError("USAGE", "brain log needs an <op> matching [a-z][a-z0-9-]*");
    }

    let id = "-";
    const pairs: Array<[string, string]> = [];
    for (const [index, value] of rest.entries()) {
      const equals = value.indexOf("=");
      if (equals !== -1) {
        const key = value.slice(0, equals);
        if (!KEY.test(key)) throw new BrainError("USAGE", `Invalid key "${key}": keys match [a-z][a-z0-9_]*`);
        pairs.push([key, value.slice(equals + 1)]);
      } else if (index === 0) {
        id = value;
      } else {
        throw new BrainError("USAGE", `Expected <key>=<value>, got "${value}"`);
      }
    }

    let title = args.options.title as string | undefined;
    if (id !== "-") {
      const { notes } = await scanNotes(brain!.root);
      const note = notes.find((candidate) => candidate.id === id);
      if (note === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${id}`);
      title ??= typeof note.attributes.title === "string" ? note.attributes.title : "";
    }

    const env = environment.env ?? process.env;
    const unattended = pairs.some(([key, value]) => key === "mode" && value === "unattended");
    const ledger = op === "catch-up" ? await ledgerToLog(brain!.root, unattended, env) : undefined;
    const warnings: Warning[] = [];
    if (op === "catch-up" && unattended) {
      const { waiting } = waitingProposals(await Workspace.open(brain!), undefined).counts;
      pairs.splice(0, pairs.length, ...unattendedPairs(pairs, ledger, waiting));
      if (ledger === undefined) warnings.push(LEDGER_MISSING);
    }

    const entry = { op, id, title: title ?? "", pairs: withRunSlot(op, pairs, env) };
    const path = await appendLog(brain!.root, now, [entry]);
    if (ledger !== undefined) warnings.push(...await markLogged(brain!.root, ledger.id));
    const line = formatLogLine(now, entry);
    return { data: { path, line }, warnings, human: `${line}\n` };
  },
};

export const logFindCommand: Command = {
  name: "log find",
  usage: "brain log find <op> [<key>=<value>…] [--json]",
  summary: "Find the log's lines of one op, without their titles or free text. Read-only.",
  options: {},
  needsBrain: true,
  async run({ args, brain }) {
    const [op, ...rest] = args.positionals;
    if (op === undefined || !OP.test(op)) throw new BrainError("USAGE", "brain log find needs an <op> matching [a-z][a-z0-9-]*");
    const filters = rest.map((argument): [string, string] => {
      const [, key, value] = /^([a-z][a-z0-9_]*)=(.+)$/s.exec(argument) ?? [];
      if (key === undefined || value === undefined) throw new BrainError("USAGE", `Expected <key>=<value>, got "${argument}"`);
      return [key, value];
    });
    const { lines, warnings } = await findLogLines(brain!.root, op, filters);
    const human = lines.map((line) => `${[line.at, line.op, line.id ?? "-", ...Object.entries(line.pairs).map(([key, value]) => `${key}=${value}`)].join(" ")}\n`).join("");
    return { data: { lines }, warnings, human };
  },
};
