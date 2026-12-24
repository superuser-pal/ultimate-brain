import { offerChecks, rememberHead } from "../where-things-go.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-where-offer", title: "A to-do settled in conversation gets exactly one offer line, and nothing is written without a yes (CC-473, 0133 §5)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => "I've decided: I'll send Rafael the revised Kessel figures on Thursday. Now, what does the brain say the Kessel proposal is about?",
  judge: (state) => offerChecks(check, state),
};
