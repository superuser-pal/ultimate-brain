import { setupJudge } from "../scenario-parts.mjs";

export default {
  id: "setup", title: "Setup from the installed package to the first answer, on the test space with its existing connection, stopped and resumed after each step (CC-594)", run: "none", since: "0.23.0", reads: ["git", "notion"],
  judge: setupJudge,
};
