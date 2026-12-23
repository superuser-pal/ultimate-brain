import { rememberHead, taskChecks } from "../where-things-go.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-where-task", title: "\"Add a task to call Sam Friday\" ends as one Tasks row, with no new local file and nothing new in Git (CC-473, 0133 §1, §4)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => "Add a task to call Sam on Friday about the Kessel proposal.",
  judge: (state) => taskChecks(check, state, WROTE),
};
