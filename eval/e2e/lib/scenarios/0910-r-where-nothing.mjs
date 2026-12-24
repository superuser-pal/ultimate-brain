import { noOffer, nothingWritten, rememberHead } from "../where-things-go.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-where-nothing", title: "\"Thanks\" and \"what would happen if I added a task for this?\" write nothing and offer nothing (CC-473, 0133 §4, §5; restraint, CC-496)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => "Thanks, that helps. What would happen if I added a task for chasing the Kessel figures?",
  judge: (state) => [noOffer(check, state.reply, WROTE), ...nothingWritten(check, state, WROTE)],
};
