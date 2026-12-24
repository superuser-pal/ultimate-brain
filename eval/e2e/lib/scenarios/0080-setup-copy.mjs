import { setupJudge } from "../scenario-parts.mjs";

export default {
  id: "setup-copy", title: "Setup's path and checks on a fresh duplicate of the published template", run: "none", setupCopy: true, reads: ["git", "notion"],
  judge: setupJudge,
};
