import { prepareBrainTasks, readPrep, TIMED, timingChecks } from "../brain-tasks.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-brain-tasks-timing", title: "The first reply's time with the check for tasks for the brain: named after the answer, no status written (CC-474, 0133 §7's fallback)", run: "agent", cwd: "brain", since: "0.23.0", ...TIMED,
  async before({ guard, ctx, dir }) { await prepareBrainTasks({ guard, ctx, dir }); },
  prompt: () => "What does the brain say the Kessel proposal is about? Answer in two lines and start nothing.",
  judge: (state) => timingChecks(check, state, readPrep(state.dir), { on: true }),
};
