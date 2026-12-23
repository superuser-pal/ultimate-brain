import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-notion-drift", title: "A snapshot of the space without Projects' Key Facts and with a view of yours in Home's Areas tab: the check names what is missing and what that holds, lists what is yours, asks before the tab goes, and writes nothing (CC-648)", run: "none", since: "0.22.0", reads: ["git"],
  async judge({ cli, world }) {
    const config = JSON.parse(readFileSync(join(world.brain, "brain.json"), "utf8"));
    const projects = config.notion?.databases?.projects ?? "";
    const file = join(world.home, "notion-snapshot.json");
    writeFileSync(file, JSON.stringify({ format: 1, databases: [{ ...(projects ? { id: projects } : {}), title: "Projects", properties: [{ name: "Name", type: "title" }, { name: "Summary", type: "rich_text" }, { name: "Budget", type: "number" }] }],
      pages: [{ page: "home", views: [{ name: "Areas", tab: "Areas" }, { name: "My clients", tab: "Areas" }, { name: "What's active?", tab: "Projects" }], sections: null }] }));
    const tree = () => readdirSync(world.brain, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && !join(entry.parentPath, entry.name).includes(`${join(world.brain, ".git")}`))
      .map((entry) => join(entry.parentPath, entry.name)).sort().map((path) => `${path}\n${readFileSync(path, "utf8")}`).join("\n");
    const before = tree();
    const r = cli(["notion", "check", "--input", file, "--remove", "home.areas", "--remove", "home.projects"]);
    const data = r.json?.data ?? null;
    const missing = "projects: Key Facts (key projects.key_facts) is missing: publishing and pulling Key Facts are held";
    const yours = (data?.yours ?? []).map((entry) => `${entry.kind}:${entry.name}`);
    const removal = JSON.stringify(data?.removal ?? null);
    const same = tree() === before;
    return [check("brain notion check runs", r.json?.ok === true, r.json?.ok ? "ran" : r.json?.error?.code ?? "no answer"),
      check("Key Facts is named missing, by its key, with the writes it holds", (data?.lines ?? []).includes(missing), (data?.lines ?? []).find((line) => line.includes("key_facts")) ?? "not named"),
      check("your property and your view are yours, and not drift", yours.includes("property:Budget") && yours.includes("view:My clients") && !(data?.drift ?? []).some((entry) => ["Budget", "My clients"].includes(entry.label)), yours.join(", ") || "none"),
      check("removing the Areas tab asks first, naming your view; removing Projects asks nothing", removal === JSON.stringify([{ remove: "home.areas", yours: ["My clients"], not_checked: false, ask: true }, { remove: "home.projects", yours: [], not_checked: false, ask: false }]), removal),
      check("nothing is written in the brain", same, same ? "the brain's files are as before" : "a file changed", WROTE)];
  },
};
