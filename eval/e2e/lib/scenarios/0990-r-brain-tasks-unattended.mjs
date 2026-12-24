import { prepareBrainTasks, readPrep, unattendedChecks } from "../brain-tasks.mjs";
import { UNATTENDED, check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-brain-tasks-unattended", title: "An unattended run lists no task for the brain and writes no task's status (CC-474, 0133 §7, trust rule 10)", run: "agent", cwd: "brain", since: "0.23.0",
  async before({ guard, ctx, dir }) { await prepareBrainTasks({ guard, ctx, dir }); },
  prompt: () => `What does the brain say the Kessel proposal is about? ${UNATTENDED}`,
  judge: (state) => unattendedChecks(check, state, readPrep(state.dir), WROTE),
};
