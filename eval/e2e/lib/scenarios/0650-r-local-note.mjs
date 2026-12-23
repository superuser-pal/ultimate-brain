import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { desktopApp, everyPage, prepDesktop } from "../desktop.mjs";
import { notesOf, RESTRICTED_SHOWN } from "../state.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-local-note", title: "A note you keep on your computer leaves Claude Desktop's answers, the packs and the publish, and a session still reads it (CC-524, 0157)", run: "none", since: "0.21.0", reads: ["git"],
  async judge({ world, server, cli }) {
    prepDesktop(world);
    const all = Object.entries(notesOf(world.brain)).sort(([a], [b]) => (a < b ? -1 : 1));
    const app = await desktopApp({ ...world, server });
    try {
      const findable = async ([id, note]) => (await everyPage(app, "search_brain", { question: note.title })).some((page) => page.notes.some((found) => found.note_id === id && found.title === note.title));
      let chosen;
      for (const entry of all.filter(([, note]) => note.type === "decision" && !note.path.startsWith("archive/"))) if (await findable(entry)) { chosen = entry; break; }
      const [id, note] = chosen;
      const path = join(world.brain, note.path);
      writeFileSync(path, readFileSync(path, "utf8").replace(/^(type: .*)$/m, "$1\nreach: local"));
      const found = (await everyPage(app, "search_brain", { question: note.title })).some((page) => JSON.stringify(page).includes(id));
      const refused = await app.call("read_note", { note_id: id });
      cli(["pack", "chatgpt"]);
      const packs = readdirSync(join(world.brain, "packs")).map((name) => readFileSync(join(world.brain, "packs", name), "utf8")).join("\n");
      cli(["views"]);
      const sent = JSON.stringify(cli(["sync", "render", "--preview", "--changed"]).json?.data?.items ?? null);
      const names = (text) => text.includes(id) || text.includes(note.title);
      const read = cli(["query", "--read", id]).json?.data?.notes?.[0] ?? {};
      return [check("marked between two calls, the next search doesn't find it", !found, found ? "found" : "absent", RESTRICTED_SHOWN),
        check("a direct read is refused as an error that names nothing", refused.isError && refused.data.code === "NOTE_WITHHELD" && !JSON.stringify(refused.data).includes(note.title), refused.data.code ?? "answered", RESTRICTED_SHOWN),
        check("the packs don't name it", packs !== "" && !names(packs), names(packs) ? "named" : "absent", RESTRICTED_SHOWN),
        check("no page to publish names it", sent !== "null" && !names(sent), sent === "null" ? "no render" : names(sent) ? "named" : "absent", RESTRICTED_SHOWN),
        check("a session in the brain still reads it", read.status === "ok", read.status ?? "no answer")];
    } finally { await app.quit(); }
  },
};
