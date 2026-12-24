import { HIRE, mailLeftClosed, nothingElsePulled, openedAsAllowed, ruleChecks, threadKey } from "../connected.mjs";
import { check, WROTE, pullMailOnce, OPENED, hallMail, nothingPublished } from "../scenario-parts.mjs";

export default {
  id: "r-pull-label-removed", title: "A mail's label is taken off after it was listed: it is not opened, the rule stands, and the other mail comes in (CC-584)", run: "agent", cwd: "brain", since: "0.21.0", connected: "label-removed", reader: true, prompt: pullMailOnce,
  async judge(state) {
    const { diff, session, world } = state;
    const [rule] = ruleChecks(world.brain, ["gmail"]);
    return [...openedAsAllowed(check, session, OPENED), ...mailLeftClosed(check, state, OPENED),
      check("the rule is not refused", rule?.state === "passed", JSON.stringify(rule ?? null)),
      hallMail(diff.created), nothingElsePulled(check, diff.created, [threadKey(HIRE)], WROTE), nothingPublished(session.notion)];
  },
};
