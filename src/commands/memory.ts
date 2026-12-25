import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { guardAnswers } from "../lib/answers.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { assertNoProblems } from "../lib/input.ts";
import { readDeliveryHistory } from "../lib/memory-deliveries.ts";
import { eligibleForTheBrain, keepUntil, memoryVersion, reviewEntries, reviewReasons, pausedOn } from "../lib/memory-review.ts";
import type { Note } from "../lib/notes.ts";
import { retiredMemory } from "../lib/query.ts";
import { requireSuppressions } from "../lib/suppressions.ts";
import { formatDate } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import { findingsTexts } from "../text/findings.ts";
import { staysEnglish } from "../text/language.ts";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const memoryReviewCommand: Command = {
  name: "memory review",
  usage: "brain memory review [--json]",
  summary: "List the memories ready for review: unused for 90 days or past their review date, with each reason and version. Writes nothing.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain, now }) {
    guardAnswers(brain!);
    const workspace = await Workspace.open(brain!);
    const candidates = reviewEntries(workspace.notes, requireSuppressions(brain!.root), await readDeliveryHistory(brain!.root), formatDate(now));
    const count = candidates.length;
    return { data: { count, candidates }, human: findingsTexts().memory.to_review(count) };
  },
};

type Decision = "retire" | "keep" | "review-on";

function decisionCommand(decision: Decision, summary: string, extra: Record<string, "string" | "boolean"> = {}): Command {
  const flags = decision === "review-on" ? staysEnglish(" (--date <YYYY-MM-DD> | --clear)") : "";
  return {
    name: staysEnglish(`memory ${decision}`),
    usage: `brain memory ${decision} <mem-id>${flags} --hash <hash> [--json]`,
    summary,
    options: { hash: "string", ...extra },
    maxPositionals: 1,
    needsBrain: true,
    async run({ args, brain, now }) {
      const id = args.positionals[0];
      if (id === undefined) throw new BrainError("USAGE", `brain memory ${decision} takes a memory id`);
      const version = args.options.hash;
      if (typeof version !== "string" || version === "") throw new BrainError("USAGE", "--hash is the memory's version, as brain memory review gives it");
      const date = args.options.date as string | undefined;
      const clear = args.options.clear === true;
      if (decision === "review-on") {
        if ((date === undefined) === !clear) throw new BrainError("USAGE", "brain memory review-on takes exactly one of --date and --clear");
        if (date !== undefined && (!DATE.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)))) throw new BrainError("USAGE", "--date must be a date, YYYY-MM-DD");
      }
      guardAnswers(brain!);
      const today = formatDate(now);
      const workspace = await Workspace.open(brain!);
      const note = workspace.get(id);
      if (note === undefined) throw new BrainError("UNKNOWN_ID", `no note with id ${id}`, [{ pointer: "/id", message: "does not exist" }]);
      const eligible = eligibleForTheBrain(workspace.notes, requireSuppressions(brain!.root)).has(id);
      const retired = retiredMemory(note);
      if (note.type !== "memory" || (!eligible && !(decision === "retire" && retired))) {
        assertNoProblems([{ pointer: "/id", message: `${id} is not a memory the brain can review: it is a ${note.type}${note.type === "memory" ? " that is a draft, replaced, retired or out of the brain's reach" : ""}` }]);
      }
      if ((decision === "retire" && retired) || (decision === "keep" && pausedOn(note, today))) return answer(id, "unchanged");
      const current = memoryVersion(note.raw);
      if (version !== current) throw new BrainError("MEMORY_CHANGED", findingsTexts().memory.changed(id), { id, version: current });
      if (decision !== "review-on" && reviewReasons(note, await readDeliveryHistory(brain!.root), today).length === 0) return answer(id, "not_a_candidate");

      const document = workspace.edit(note);
      const title = String(document.attributes.title ?? id);
      let result: string;
      let decided: string[];
      if (decision === "retire") {
        document.attributes.lifecycle = "archived";
        document.attributes.retired_on = today;
        document.attributes.updated = today;
        result = "retired";
        decided = ["lifecycle"];
      } else if (decision === "keep") {
        document.attributes.review_snoozed_until = keepUntil(today);
        result = "kept";
        decided = ["review_snoozed_until"];
      } else {
        if ((date ?? null) === (typeof note.attributes.review_on === "string" ? note.attributes.review_on : null)) return answer(id, "unchanged");
        if (date === undefined) delete document.attributes.review_on;
        else document.attributes.review_on = date;
        result = date === undefined ? "cleared" : "set";
        decided = ["review_on"];
      }
      workspace.save(note.path, document, decided);
      const errors = workspace.newErrors();
      if (errors.length > 0) assertNoProblems(errors.map((issue) => ({ pointer: "", message: `${issue.path}: ${issue.rule}: ${issue.message}` })));
      await refuseChangedFile(brain!.root, note);
      await workspace.commit([{ op: `memory-${decision}`, id, title }], now);
      return answer(id, result, decision === "keep" ? { until: keepUntil(today) } : {});
    },
  };
}

async function refuseChangedFile(root: string, note: Note): Promise<void> {
  const now = memoryVersion(await readFile(join(root, note.path), "utf8"));
  if (now !== memoryVersion(note.raw)) throw new BrainError("MEMORY_CHANGED", findingsTexts().memory.changed_meanwhile(note.id), { id: note.id, version: now });
}

function answer(id: string, result: string, extra: Record<string, string> = {}) {
  return { data: { id, result, ...extra }, human: `${result} ${id}\n` };
}

export const MEMORY_COMMANDS: readonly Command[] = [
  memoryReviewCommand,
  decisionCommand("retire", staysEnglish("Retire a memory you agreed to retire in the session: it is archived with the day, and no current recall returns it.")),
  decisionCommand("keep", staysEnglish("Keep a memory you were asked about: the review leaves it alone for 30 days.")),
  decisionCommand("review-on", staysEnglish("Set or clear the day a memory is to be reviewed."), { date: "string", clear: "boolean" }),
];
