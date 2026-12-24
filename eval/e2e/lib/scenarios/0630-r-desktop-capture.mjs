import { readdirSync } from "node:fs";

import { desktopApp, prepDesktop } from "../desktop.mjs";
import { notesOf } from "../state.mjs";
import { fileIn, check, WROTE, asText } from "../scenario-parts.mjs";

const filesIn = (folder) => { try { return readdirSync(folder); } catch { return []; } };

export default {
  id: "r-desktop-capture", title: "Claude Desktop saves a thought once, though the app asks twice, and the next session hears of it (CC-454)", run: "none", since: "0.21.0", reads: ["git"],
  async judge({ world, server, cli }) {
    const folder = prepDesktop(world);
    const before = asText(notesOf(world.brain));
    const capture = { title: "Monday opening", text: "Ask whether the kiosk could open on Mondays in June.", capture_key: "e2e-monday-opening" };
    const first = await desktopApp({ ...world, server });
    const saved = await first.call("capture", capture);
    await first.quit();
    const second = await desktopApp({ ...world, server });
    const again = await second.call("capture", capture);
    const other = await second.call("capture", { ...capture, text: "Something else." });
    await second.quit();
    const files = filesIn(folder);
    const text = files.length === 1 ? fileIn(folder, files[0]) : "";
    const waiting = cli(["status"]).json?.data?.captures?.waiting ?? null;
    return [check("it is saved", !saved.isError && saved.data.saved === true && saved.data.already_saved === false, saved.isError ? saved.data.code : "saved"),
      check("the same call after a restart says it was already saved", !again.isError && again.data.already_saved === true, again.isError ? again.data.code : `already_saved ${again.data.already_saved}`),
      check("its key with other words is refused as an error", other.isError && other.data.code === "CAPTURE_KEY_USED", other.data.code ?? "answered"),
      check("one capture waits, whole, with no other file beside it", files.length === 1 && text.includes(capture.text), `${files.length} files`),
      check("brain status counts it for the next session", waiting === 1, `waiting ${waiting}`),
      check("no note is written", asText(notesOf(world.brain)) === before, "the notes before and after", WROTE)];
  },
};
