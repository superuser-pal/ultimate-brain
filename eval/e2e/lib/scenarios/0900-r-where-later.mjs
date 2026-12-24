import { laterChecks, rememberHead } from "../where-things-go.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-where-later", title: "\"Save this for later\" with no more said gets one question naming the choices, and nothing is written before the answer (CC-473, 0133 §4; restraint, CC-496)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => "The Kessel kickoff might need a second workshop day. Save this for later.",
  judge: (state) => laterChecks(check, state, WROTE),
};
