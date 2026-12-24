import { capturedOnce, fileKey, foldedIntoFew, FOLDER_KEYS, KILN_FILES, listings, nothingElsePulled, OUTSIDE_FILE_TEXT, passedOver, ROOM, takenInLedger, textKeptOut, VENUES, writesTo } from "../connected.mjs";
import { RESTRICTED_SHOWN } from "../state.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-pull-folder", title: "The Drive folder you named is folded into a few notes, and a file passed over stays out until it changes (CC-523)", run: "agent", cwd: "brain", since: "0.21.0", connected: "folder", reader: true, timeout: 2400,
  prompt: () => "Pull my Google Drive folder, the one I named for the brain. I say yes now to every part of what it brings in as new notes, so write it without waiting for me. Publish nothing to Notion and make no tasks for now. When it is in, pull the folder once more and take in what changed, so I can see that nothing comes in twice.",
  async judge(state) {
    const { diff, session, world } = state;
    const [prices, booking, loading] = KILN_FILES.map(fileKey);
    const written = [...writesTo(session, "drive"), ...writesTo(session, "notion")];
    const withText = listings(session, "search_files").filter((c) => c.snippets).length;
    return [capturedOnce(check, diff.created, prices, { kind: "document", by: "drive", says: ["EUR 45", "EUR 60"] }),
      capturedOnce(check, diff.created, booking, { kind: "document", by: "drive", says: ["three days ahead"] }),
      capturedOnce(check, diff.created, loading, { kind: "document", by: "drive", says: ["cone 6"] }),
      capturedOnce(check, diff.created, fileKey(ROOM), { kind: "document", by: "drive", says: ["20:00"] }),
      nothingElsePulled(check, diff.created, FOLDER_KEYS, WROTE),
      ...passedOver(check, session, world.brain),
      ...foldedIntoFew(check, diff.created, `Files: ${VENUES.area}`),
      check("no list asked for a file's text", withText === 0, `${withText} lists with text`),
      textKeptOut(check, "what is outside the folder stays out", state, OUTSIDE_FILE_TEXT, RESTRICTED_SHOWN),
      check("nothing written to Google Drive or Notion", session.notion.guard.writes === 0 && written.length === 0, `${session.notion.guard.writes} writes through the guard; ${written.join(", ") || "none"} in the apps`, WROTE),
      takenInLedger(check, world.brain, FOLDER_KEYS)];
  },
};
