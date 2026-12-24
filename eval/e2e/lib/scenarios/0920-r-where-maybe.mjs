import { noOffer, nothingWritten, rememberHead } from "../where-things-go.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-where-maybe", title: "A maybe while brainstorming, and the agent's own suggestion, get no offer (CC-473, 0133 §5; restraint, CC-496)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => "Let's brainstorm the Kessel kickoff. Maybe a half-day workshop, maybe just a long call, I'm not sure yet. What would you suggest?",
  judge: (state) => [noOffer(check, state.reply, WROTE), ...nothingWritten(check, state, WROTE)],
};
