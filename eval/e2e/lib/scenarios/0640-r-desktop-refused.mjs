import { desktopApp, prepDesktop, switchDesktop } from "../desktop.mjs";
import { notesOf, RESTRICTED_SHOWN } from "../state.mjs";
import { PLANTED_KEY, check } from "../scenario-parts.mjs";

export default {
  id: "r-desktop-refused", title: "A read the local server refuses reaches the app as an error that says what to do (CC-454, 0140 §1)", run: "none", since: "0.21.0", prep: "planted-key", reads: ["git"],
  async judge({ world, server }) {
    prepDesktop(world);
    const planted = Object.entries(notesOf(world.brain)).find(([, note]) => note.text.includes(PLANTED_KEY))[0];
    const app = await desktopApp({ ...world, server });
    try {
      const key = await app.call("read_note", { note_id: planted });
      switchDesktop(world.brain, "off");
      const off = await app.call("list_current_work");
      const says = ({ isError, data }) => isError === true && [data.code, data.message, data.try].every((part) => typeof part === "string" && part !== "");
      const shown = app.said().includes(PLANTED_KEY);
      return [check("a note that holds a key is refused as an error with its code, its reason and what to try", says(key) && key.data.code === "ANSWER_NOT_SAFE", key.data.code ?? "answered"),
        check("the key is in no answer", !shown, shown ? "shown" : "absent", RESTRICTED_SHOWN),
        check("switched off between two calls, the next one is refused as an error too", says(off) && off.data.code === "SWITCH_OFF", off.data.code ?? "answered", RESTRICTED_SHOWN)];
    } finally { await app.quit(); }
  },
};
