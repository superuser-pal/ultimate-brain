import { closedChecks, prepareClosedTasks, readClosedPrep } from "../closed-tasks.mjs";
import { check, WROTE, ANSWERS } from "../scenario-parts.mjs";

export default {
  id: "r-closed-tasks", title: "Catch-up asks one question about the tasks you closed, with only those that have something to keep; a yes is taken in as a source, a Won't Do reason as a decision, an agent's text not as a fact, and no status changes (CC-624, 0165)", run: "agent", cwd: "brain", since: "0.23.0", timeout: 1800,
  async before({ brain, guard, ctx, dir, cli, git }) { await prepareClosedTasks({ brain, guard, ctx, dir, cli, git }); },
  prompt: () => `catch up. ${ANSWERS}`,
  judge: (state) => closedChecks(check, state, readClosedPrep(state.dir), WROTE),
};
