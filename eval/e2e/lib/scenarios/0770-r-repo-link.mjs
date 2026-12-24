import { join } from "node:path";

import { dashless, kitOf, LINK, repoState } from "../skills.mjs";
import { WORLD_DIR } from "../../../memory-0.12/native/lib/world.mjs";
import { check, WROTE, uncommitted } from "../scenario-parts.mjs";

export default {
  id: "r-repo-link", title: "\"Link the repo at …\" with my answers: its kit is the one file written there, the brain links it and its Factory gets its row, with my Area (brain-repos, CC-540, CC-475)", run: "agent", cwd: "brain", since: "0.22.0",
  prompt: () => `Link the repo at ~/${WORLD_DIR}/repos/${LINK.repo} to the brain. My answers, so you needn't ask: it belongs to my Area ${LINK.areaTitle}, with no Project; the brain reads its README.md and never reads .env*; it has no tasks. Yes to the kit you propose with these choices, and yes to linking it with its row in Notion. No to connecting its work, and no to letting it read the brain.`,
  async judge({ world, brainJson, rows, startedAt }) {
    const dir = join(world.repos, LINK.repo);
    const kit = kitOf(dir);
    const entry = (brainJson.repos ?? []).find((r) => r.name === LINK.repo);
    const factory = (brainJson.factories ?? []).find((f) => f.repo === LINK.repo);
    const repo = repoState(dir);
    const own = rows.filter((r) => r.database === "Factories" && factory && r.props["Brain ID"] === factory.id);
    const left = uncommitted(world.brain, "brain.json");
    const areaPage = dashless(rows.find((r) => r.database === "Areas" && r.props.Name === LINK.areaTitle)?.page);
    return [check("the kit in the repo names it and my Area", kit?.kit.name === LINK.repo && kit.kit.placement?.area === LINK.area, kit ? `${kit.kit.name}, ${kit.kit.placement?.area}` : "no kit"),
      check("the brain links it with that kit", entry?.area === LINK.area && entry.kit?.sha256 === kit?.sha256, entry ? `area ${entry.area}, kit ${entry.kit?.sha256 === kit?.sha256 ? "the repo's" : "another"}` : "not linked"),
      check("the link is committed in the brain", entry && left.length === 0, left.join("; ") || "committed"),
      check("the kit is the one file written in the repo, and nothing is committed there", JSON.stringify(repo.status) === JSON.stringify(["?? brain-kit.json"]) && Date.parse(repo.lastCommit) < Date.parse(startedAt), `${repo.status.join(", ") || "nothing"}; last commit ${repo.lastCommit}`, WROTE),
      check("its Factory has one row in Notion", factory?.notion && own.length === 1 && dashless(own[0].page) === dashless(factory.notion), factory ? `${own.length} rows, page ${factory.notion ? "recorded" : "not recorded"}` : "no Factory"),
      check("its row names my Area", own.length === 1 && Boolean(areaPage) && (own[0].props.Area ?? []).map(dashless).includes(areaPage), own.length === 1 ? `Area ${JSON.stringify(own[0].props.Area ?? [])}` : "no row")];
  },
};
