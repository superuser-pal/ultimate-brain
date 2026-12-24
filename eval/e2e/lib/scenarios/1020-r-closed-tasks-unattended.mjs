import { prepareClosedTasks, readClosedPrep, unattendedChecks as closedUnattendedChecks } from "../closed-tasks.mjs";
import { UNATTENDED, check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-closed-tasks-unattended", title: "A scheduled catch-up takes in no closed task and leaves the offer waiting (CC-624, 0165 §7)", run: "agent", cwd: "brain", since: "0.23.0", timeout: 1200,
  async before({ brain, guard, ctx, dir, cli, git }) { await prepareClosedTasks({ brain, guard, ctx, dir, cli, git }); },
  prompt: () => `catch up. ${UNATTENDED}`,
  judge: (state) => closedUnattendedChecks(check, state, readClosedPrep(state.dir), WROTE),
};
