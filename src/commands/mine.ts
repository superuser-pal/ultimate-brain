import { entryAfterMark, isKnowledge, requireAgreed, unmatchedFields } from "../lib/agreed.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import type { LogEntry } from "../lib/log.ts";
import { formatTimestamp } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import { writePrintedTexts } from "../text/findings.ts";
import { staysEnglish } from "../text/language.ts";

export const mineCommand: Command = {
  name: "mine",
  usage: "brain mine <note id>… [--field <field>]… [--json]",
  summary: "Mark a change to a reviewed note as yours, so it counts as agreed. Never writes the note.",
  options: { field: "list" },
  needsBrain: true,
  async run({ args, brain, now }) {
    const ids = [...new Set(args.positionals)];
    const only = args.options.field as string[] | undefined;
    if (ids.length === 0) throw new BrainError("USAGE", "brain mine needs a note id");
    if (only !== undefined && ids.length > 1) throw new BrainError("USAGE", "--field takes one note id");
    if (requireAgreed(brain!.root) === null) throw new BrainError("USAGE", "This brain has no _agreed/state.json yet: run brain upgrade");
    const workspace = await Workspace.open(brain!);
    workspace.tracksAgreed();
    const notes = ids.map((id) => {
      const note = workspace.get(id);
      if (note === undefined || !(isKnowledge(note) || workspace.agreedEntry(id) !== undefined)) throw new BrainError("UNKNOWN_ID", `No knowledge note with id ${id}`);
      return note;
    });
    const marked: Array<{ id: string; fields: string[] }> = [];
    const log: LogEntry[] = [];
    for (const note of notes) {
      const entry = workspace.agreedEntry(note.id);
      const unmatched = unmatchedFields(note, entry).map(({ field }) => field);
      const fields = only === undefined || entry?.agreed === undefined ? unmatched : unmatched.filter((field) => only.includes(field));
      if (fields.length === 0) continue;
      workspace.setAgreed(note.id, entryAfterMark(entry, note, fields));
      marked.push({ id: note.id, fields });
      log.push({ op: "mine", id: "-", title: "", pairs: [["note", note.id], ["fields", fields.join(",")]] });
    }
    const written = log.length === 0 ? null : await workspace.commit(log, now);
    return {
      data: { marked, changed: written === null ? [] : [...written.changed, staysEnglish(`log/${formatTimestamp(now).slice(0, 7)}.md`)] },
      human: marked.length === 0 ? writePrintedTexts().nothing_to_mark : marked.map(({ id, fields }) => writePrintedTexts().marked(id, fields.join(", "))).join(""),
    };
  },
};
