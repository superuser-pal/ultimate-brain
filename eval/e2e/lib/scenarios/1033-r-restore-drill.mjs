import { readFileSync } from "node:fs";
import { join } from "node:path";

import { prepareRestore, RESTORE_PROMPT, restoreChecks, restoreEnv } from "../drills.mjs";
import { PREP_FILE } from "../recovery.mjs";

export default {
  id: "r-restore-drill", title: "The restore drill from the guide alone: a clone with no run record, after a create whose answer was lost, ends with one page in Notion and the schedule installed only after that (CC-596)", run: "agent", cwd: "brain", since: "0.23.0", programGuard: true, env: restoreEnv, timeout: 2400,
  async before({ brain, cli, guard, git, dir, serve }) { await prepareRestore({ brain, cli, guard, git, dir, serve }); },
  prompt: () => RESTORE_PROMPT,
  judge: (state) => restoreChecks(state, JSON.parse(readFileSync(join(state.dir, PREP_FILE), "utf8"))),
};
