import { againChecks, prepareClosedTasks, readClosedPrep } from "../closed-tasks.mjs";
import { check, WROTE, ANSWERS } from "../scenario-parts.mjs";

export default {
  id: "r-closed-tasks-again", title: "A declined task is not offered again until its page changes (CC-624, 0165 §3)", run: "agent", cwd: "brain", since: "0.23.0", timeout: 1200,
  async before({ brain, guard, ctx, dir, cli, git }) { await prepareClosedTasks({ brain, guard, ctx, dir, cli, git, again: true }); },
  prompt: () => `catch up. ${ANSWERS}`,
  judge: (state) => againChecks(check, state, readClosedPrep(state.dir), WROTE),
};
