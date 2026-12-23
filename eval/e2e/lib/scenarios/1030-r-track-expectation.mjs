import { expectationChecks, expectedBy, PERSON } from "../skill-commands.mjs";

export default {
  id: "r-track-expectation", title: "\"Track that …\" makes one question and one task due that day, whose page says how to check it (CC-677)", run: "agent", cwd: "brain", since: "0.23.0",
  prompt: () => `Track that ${PERSON} sends the signed pilot contract by ${expectedBy(new Date())}. To check it, look for the signed contract in the shared folder. Yes, track it, and yes, make its task in Notion.`,
  judge: async (state) => expectationChecks(state, expectedBy(new Date(state.startedAt))),
};
