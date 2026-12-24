import { rollbackChecks } from "../rollback.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-rollback-notion-settings", title: "Going back before 0.22.0 after saving Notion settings: the token's name and the binding are removed with this version, the brain.json passes 0.21.0's schema, every other setting stays, and no token shows (CC-663)", run: "none", since: "0.23.0", reads: ["git"], prep: "notion-settings-0-22-0",
  judge: ({ cli, world, git, brainJson }) => rollbackChecks({ check, cli, brain: world.brain, git, before: brainJson }),
};
