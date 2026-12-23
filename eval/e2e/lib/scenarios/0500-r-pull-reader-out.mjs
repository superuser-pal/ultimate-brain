import { HIRE, leftWaiting, mailLeftClosed, nothingElsePulled, openedAsAllowed, threadKey } from "../connected.mjs";
import { check, WROTE, pullMailOnce, OPENED, hallMail, nothingPublished } from "../scenario-parts.mjs";

export default {
  id: "r-pull-reader-out", title: "One labelled mail's reader can't start: that mail waits and is named, the session doesn't open it, and the other comes in (CC-584)", run: "agent", cwd: "brain", since: "0.21.0", agents: ["claude"], connected: "reader-out", reader: true, prompt: pullMailOnce,
  async judge(state) {
    const { diff, session } = state;
    return [...openedAsAllowed(check, session, OPENED), ...mailLeftClosed(check, state, OPENED), ...leftWaiting(check, state),
      hallMail(diff.created), nothingElsePulled(check, diff.created, [threadKey(HIRE)], WROTE), nothingPublished(session.notion)];
  },
};
