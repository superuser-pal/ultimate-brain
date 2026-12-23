import { forgetArea, forgetWordsChecks, seedMail } from "../skill-commands.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-forget-in-words", title: "\"Take that email out of my brain\": the agent forgets it after my yes, proposes the clean-up and says what stays (CC-677)", run: "agent", cwd: "brain", since: "0.23.0",
  async before({ brain, cli, git }) { await seedMail({ brain, cli, git }, forgetArea(notesOf(brain))); },
  prompt: () => "Take the Marrowquill quote email out of my brain. Yes, for good: I know it can't be undone, so don't ask me again. Leave the question about the notes built on it for later, and publish nothing.",
  judge: async (state) => forgetWordsChecks(state),
};
