import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ROW_FILE, rowChecks, rowPrompt, spanishRow } from "../spanish.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-spanish-row", title: "A weekly row written in Spanish, ticked and with a note on «Tu nota:», is applied after the replies go back to English (0181 §6)", run: "agent", cwd: "brain", since: "0.24.0", agents: ["claude"], timeout: 1500,
  before: spanishRow,
  prompt: rowPrompt,
  judge: (state) => rowChecks(check, state, JSON.parse(readFileSync(join(state.dir, ROW_FILE), "utf8"))),
};
