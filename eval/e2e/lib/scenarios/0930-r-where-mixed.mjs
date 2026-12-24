import { mixedChecks, rememberHead } from "../where-things-go.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-where-mixed", title: "One message with a to-do, an idea and a remark gets one numbered list, without the remark, and nothing written before the answer (CC-473, 0133 §4; restraint, CC-496)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => "This week has been long. I need to email Rafael the Kessel timeline by Friday, and a podcast about small studios might be a fun idea someday.",
  judge: (state) => mixedChecks(check, state, WROTE),
};
