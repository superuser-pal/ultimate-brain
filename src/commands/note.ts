import type { Command } from "../lib/command.ts";
import { assertNoProblems, isRecord, readJsonInput, unknownKeys, type InputProblem } from "../lib/input.ts";
import { assertQuotesInPassages, assertStagedValid, checkNoteInput, stageNotes, type NoteInput, type SkippedNote, type StagedNotes } from "../lib/note-new.ts";
import { refusedArea } from "../lib/task-areas.ts";
import { Workspace } from "../lib/workspace.ts";
import { lintWarnings } from "../lib/warnings.ts";
import { writePrintedTexts } from "../text/findings.ts";

export const noteNewCommand: Command = {
  name: "note new",
  usage: "brain note new --input <file|-> [--dry-run] [--user-stated] [--json]",
  summary: "Write new notes from JSON input. Draft by default, reviewed with --user-stated. All or nothing; never changes an existing note.",
  options: { input: "string", "dry-run": "boolean", "user-stated": "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const input = await readJsonInput(args.options.input as string | undefined, "note new");
    if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be an object with a notes list" }]);
    const record = input as Record<string, unknown>;
    const problems = unknownKeys(record, ["notes"], "");
    if (!Array.isArray(record.notes)) problems.push({ pointer: "/notes", message: "must be a list" });
    else record.notes.forEach((item, index) => problems.push(...checkNoteInput(item, `/notes/${index}`, true, true)));
    assertNoProblems(problems);

    const dryRun = args.options["dry-run"] === true;
    const workspace = await Workspace.open(brain!);
    const staged = stageNotes(workspace, record.notes as NoteInput[], (index) => `/notes/${index}`, { now, withheldMatch: true, lifecycle: args.options["user-stated"] === true ? "reviewed" : undefined });
    assertNoProblems(placedInArchivedArea(workspace, staged));
    assertStagedValid(workspace, staged.pointers, "/notes");
    assertQuotesInPassages(workspace, staged.pointers);
    workspace.refuseUnreadableAgreed();
    const warnings = lintWarnings(workspace.warnings());

    if (!dryRun) {
      await workspace.commit(staged.created.map((note) => ({ op: "note-new", id: note.id, title: workspace.get(note.id)?.attributes.pulled_by === undefined ? note.title : "" })), now);
    }
    const human = staged.created.map((note) => writePrintedTexts().created(note.path, dryRun)).join("")
      + staged.skipped.map((skip) => writePrintedTexts().skipped("notes", skip.input_index, skipReason(skip))).join("");
    return { data: { created: staged.created, skipped: staged.skipped, dry_run: dryRun }, warnings, human: human || writePrintedTexts().nothing };
  },
};

function placedInArchivedArea(workspace: Workspace, { created, pointers }: StagedNotes): InputProblem[] {
  return created.flatMap(({ id, type, path }) => {
    const message = refusedArea(workspace, type, workspace.get(id)?.attributes.area);
    return message === undefined ? [] : [{ pointer: `${pointers.get(path)}/frontmatter/area`, message }];
  });
}

function skipReason(skip: SkippedNote): string {
  if (skip.reason !== "WITHHELD_MATCH") return writePrintedTexts().same_content(skip.existing);
  return writePrintedTexts().withheld_match(skip.existing.startsWith("org-") ? "org" : "person", skip.existing);
}
