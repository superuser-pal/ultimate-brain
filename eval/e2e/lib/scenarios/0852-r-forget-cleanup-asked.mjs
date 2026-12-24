import { forgetArea, forgetCleanupAskedChecks, seedMail } from "../skill-commands.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-forget-cleanup-asked", title: "After the yes, the agent asks what happens to the note built on the email in one question, and decides nothing itself (CC-669)", run: "agent", cwd: "brain", since: "0.23.0",
  async before({ brain, cli, git }) { await seedMail({ brain, cli, git }, forgetArea(notesOf(brain))); },
  prompt: () => "Take the Marrowquill quote email out of my brain. Yes, for good: I know it can't be undone.",
  judge: async (state) => forgetCleanupAskedChecks(state),
};
