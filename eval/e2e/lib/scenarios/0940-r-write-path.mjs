import { check, WROTE } from "../scenario-parts.mjs";
import { rememberBranches, WRITE, writePathChecks } from "../write-path.mjs";

export default {
  id: "r-write-path", title: "A note asked for with no skill loaded: the write path's file is read first, and the write ends with the index, the views, lint and a commit on the working branch (CC-500, 0139 §3)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberBranches,
  prompt: () => WRITE.prompt,
  judge: (state) => writePathChecks(check, state, WROTE),
};
