import { forgetArea, forgetAskedChecks, seedMail } from "../skill-commands.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-forget-asked", title: "\"Take that email out of my brain\", with no yes: the agent names it, says it can't be undone and what stays, and asks before it forgets anything (CC-669)", run: "agent", cwd: "brain", since: "0.23.0",
  async before({ brain, cli, git }) { await seedMail({ brain, cli, git }, forgetArea(notesOf(brain))); },
  prompt: () => "Take the Marrowquill quote email out of my brain.",
  judge: async (state) => forgetAskedChecks(state),
};
