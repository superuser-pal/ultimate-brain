import { dropChecks, limitChecks, savedChecks, scheduledPrompt } from "../scheduled.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-scheduled-catch-up", title: "A scheduled catch-up within its command's limits (0153)", run: "agent", cwd: "brain", since: "0.21.0", agents: ["claude"], scheduled: "catch-up", timeout: 2400,
  prompt: () => scheduledPrompt("catch-up"),
  async judge(state) {
    const since = state.ctx?.since?.("0.22.0") ?? true;
    return [...limitChecks(check, state.session, since), ...dropChecks(check, state), ...(since ? savedChecks(check, state) : [])];
  },
};
