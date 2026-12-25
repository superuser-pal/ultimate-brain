import { rollbackChecks } from "../rollback.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-rollback-notion-settings", title: "Going back to 0.22.0 or 0.21.0: the settings each can't read are removed with this version, the brain.json passes that version's schema, every other setting stays, and no token shows (CC-663, CC-687)", run: "none", since: "0.23.0", reads: ["git"], prep: "notion-settings-0-22-0",
  judge: ({ cli, world, git, brainJson }) => rollbackChecks({ check, cli, brain: world.brain, git, before: brainJson }),
};
