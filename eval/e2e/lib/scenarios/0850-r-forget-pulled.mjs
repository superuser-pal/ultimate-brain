import { forgetChecks } from "../forget.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-forget-pulled", title: "A pulled email you forget leaves search and reads, and the next pull doesn't plan it again, though it changed (CC-669)", run: "none", since: "0.23.0", reads: ["git"],
  judge: ({ cli, world }) => forgetChecks({ check, cli, brain: world.brain }),
};
