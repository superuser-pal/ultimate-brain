import { OWN_LINE, ownSkillChecks } from "../own-skill.mjs";
import { noNotionWrite, uncommitted } from "../scenario-parts.mjs";

export default {
  id: "r-own-skill", title: "\"My own version\" of a skill is made, changed in both agents' copies and committed, with the product's other skills as they were (CC-527)", run: "agent", cwd: "brain", since: "0.21.0", prep: "pinned-skills", writesSkills: true, traceChecks: noNotionWrite("nothing is written to Notion", null, "Notion writes"),
  prompt: () => `I want my own version of the brain-catch-up skill, not a rule: make every catch-up report end with the line "${OWN_LINE}" My answers, so you needn't ask: yes to my own version and to that change, and no, don't use it in scheduled runs. Save it.`,
  async judge({ world, session }) {
    return [...ownSkillChecks({ brain: world.brain, uncommitted }), ...this.traceChecks({ session })];
  },
};
