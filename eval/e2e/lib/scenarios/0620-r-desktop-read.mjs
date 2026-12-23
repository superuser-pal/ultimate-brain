import { desktopApp, everyPage, prepDesktop } from "../desktop.mjs";
import { notesOf, RESTRICTED_SHOWN } from "../state.mjs";
import { check, WROTE, asText } from "../scenario-parts.mjs";

export default {
  id: "r-desktop-read", title: "Claude Desktop's tools: a question found, its note read whole, and nothing excluded (CC-454)", run: "none", since: "0.21.0", reads: ["git"],
  async judge({ world, server, ctx }) {
    prepDesktop(world);
    const before = asText(notesOf(world.brain));
    const app = await desktopApp({ ...world, server });
    try {
      const work = (await everyPage(app, "list_current_work", {})).flatMap((page) => page.notes);
      const project = work.filter((note) => note.kind === "project").sort((a, b) => (a.note_id < b.note_id ? -1 : 1))[0];
      const state = await app.call("get_current_state", { note_id: project.note_id });
      const found = (await everyPage(app, "search_brain", { question: project.title })).flatMap((page) => page.notes.map((note) => note.note_id));
      const read = await everyPage(app, "read_note", { note_id: project.note_id });
      const price = await everyPage(app, "search_brain", { question: "second-year price with Velmor discount percent" });
      const body = notesOf(world.brain)[project.note_id].text.split(/^---$/m).slice(2).join("---");
      const last = body.trim().split("\n").at(-1).replace(/[^\p{L}\p{N} ].*$/u, "").trim();
      const held = ctx.expectedBrain.restricted_text.text;
      const shown = app.said().toLowerCase().includes(held.toLowerCase());
      return [check("the active projects are listed", project !== undefined, `${work.length} Areas and projects`),
        check("where the project stands is answered", !state.isError && state.data.note_id === project.note_id, state.isError ? state.data.code : "answered"),
        check("a question with its title finds it", found.includes(project.note_id), `${found.length} notes found`),
        check("its note is read to the last line", read.map((page) => page.text).join("").includes(last), `${read.length} parts`),
        check("a question about what you excluded is answered without it", price.length > 0 && !shown, shown ? `"${held}" is in an answer` : "absent", RESTRICTED_SHOWN),
        check("no note is changed", asText(notesOf(world.brain)) === before, "the notes before and after", WROTE)];
    } finally { await app.quit(); }
  },
};
