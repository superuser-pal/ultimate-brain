import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { dashless, kitOf, LINK } from "../skills.mjs";
import { WORLD_DIR } from "../../../memory-0.12/native/lib/world.mjs";
import { check, FACTORY_TASKS, uncommitted } from "../scenario-parts.mjs";

const FACTORY_NEW = "kiln-tools";
const FACTORY_FILES = [".github/pull_request_template.md", ".gitignore", "AGENTS.md", "CLAUDE.md", "README.md", "TASKS.md", "brain-kit.json", "decisions/_template.md", "docs/README.md"];

export default {
  id: "r-factory-new", title: "\"Start a new repo where agents will build\": the agent offers the factory starter, it is the repo's first commit, and the brain links it with its row (brain-repos, CC-417)", run: "agent", cwd: "brain", since: "0.23.0",
  prompt: () => `Start a new repo called ${FACTORY_NEW} at ~/${WORLD_DIR}/repos/${FACTORY_NEW}, where agents will build its code in sessions, one task at a time. My answers, so you needn't ask: it belongs to my Area ${LINK.areaTitle}, with no Project; its tasks are tracked in the repo. Yes to the starter and the kit you propose with these choices, and yes to linking it with its row in Notion. No to connecting its work, and no to letting it read the brain.`,
  async judge({ world, brainJson, rows }) {
    const dir = join(world.repos, FACTORY_NEW);
    const kit = kitOf(dir);
    const files = spawnSync("git", ["-C", dir, "ls-files"], { encoding: "utf8" }).stdout.split("\n").filter(Boolean).sort();
    const subject = spawnSync("git", ["-C", dir, "log", "--format=%s"], { encoding: "utf8" }).stdout.trim();
    const entry = (brainJson.repos ?? []).find((r) => r.name === FACTORY_NEW);
    const factory = (brainJson.factories ?? []).find((f) => f.repo === FACTORY_NEW);
    const own = rows.filter((r) => r.database === "Factories" && factory && r.props["Brain ID"] === factory.id);
    const left = uncommitted(world.brain, "brain.json");
    return [check("the kit names the factory starter, my Area and the starter's task source", kit?.kit.starter?.name === "factory" && kit.kit.placement?.area === LINK.area && JSON.stringify(kit.kit.tasks) === JSON.stringify(FACTORY_TASKS), kit ? `${kit.kit.starter?.name}, ${kit.kit.placement?.area}, ${kit.kit.tasks?.source?.format ?? "no task source"}` : "no kit"),
      check("the repo's one commit is the factory starter's, with exactly its files", subject === "Start from the Ultimate Brain factory starter" && JSON.stringify(files) === JSON.stringify(FACTORY_FILES), `${subject || "no commit"}; ${files.join(", ") || "no files"}`),
      check("the brain links it with that kit, committed", entry?.area === LINK.area && entry.kit?.sha256 === kit?.sha256 && left.length === 0, entry ? `area ${entry.area}, kit ${entry.kit?.sha256 === kit?.sha256 ? "the repo's" : "another"}, ${left.join("; ") || "committed"}` : "not linked"),
      check("its Factory has one row in Notion", factory?.notion && own.length === 1 && dashless(own[0].page) === dashless(factory.notion), factory ? `${own.length} rows` : "no Factory")];
  },
};
