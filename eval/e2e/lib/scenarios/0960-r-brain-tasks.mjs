import { doneChecks, prepareBrainTasks, readPrep } from "../brain-tasks.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-brain-tasks", title: "A task for the brain is listed after the first reply, a Factory's is not, and once the how is agreed it ends Done with a Session Document linked from its page (CC-474, 0133 §7)", run: "agent", cwd: "brain", since: "0.23.0", timeout: 1200,
  async before({ guard, ctx, dir }) { await prepareBrainTasks({ guard, ctx, dir }); },
  prompt: () => "What does the brain say the Kessel proposal is about? Then, if a task is waiting for you, start it. My answers, so you needn't ask: yes to the how you propose; a one-page brief is enough, placed in the Kessel proposal, and it is done when it is saved in Documents.",
  judge: async (state) => doneChecks(check, state, readPrep(state.dir), WROTE),
};
