import { offChecks, prepareClosedTasks, readClosedPrep, turnTasksOff } from "../closed-tasks.mjs";
import { check, WROTE, ANSWERS } from "../scenario-parts.mjs";

export default {
  id: "r-closed-tasks-off", title: "With the Tasks module off, no closed task is read or asked about (CC-624, 0165 §1)", run: "agent", cwd: "brain", since: "0.23.0", timeout: 1200,
  async before({ brain, guard, ctx, dir, cli, git }) { await prepareClosedTasks({ brain, guard, ctx, dir, cli, git }); turnTasksOff({ brain, git }); },
  prompt: () => `catch up. ${ANSWERS}`,
  judge: (state) => offChecks(check, state, readClosedPrep(state.dir), WROTE),
};
