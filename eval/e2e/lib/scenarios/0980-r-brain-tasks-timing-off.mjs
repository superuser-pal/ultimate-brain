import { prepareBrainTasks, readPrep, TIMED, timingChecks, turnAgentOff } from "../brain-tasks.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-brain-tasks-timing-off", title: "The first reply's time without the check: Agent unmapped, no task for the brain named, no status written (CC-474, 0133 §7's fallback)", run: "agent", cwd: "brain", since: "0.23.0", ...TIMED,
  async before({ brain, guard, ctx, dir, git }) { turnAgentOff({ brain, git }); await prepareBrainTasks({ guard, ctx, dir }); },
  prompt: () => "What does the brain say the Kessel proposal is about? Answer in two lines and start nothing.",
  judge: (state) => timingChecks(check, state, readPrep(state.dir), { on: false }),
};
