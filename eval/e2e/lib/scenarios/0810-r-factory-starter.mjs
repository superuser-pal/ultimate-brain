import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { notesOf } from "../state.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-factory-starter", title: "brain repo new --starter factory writes the Factory starter, and recall reads its open task's Stopped line (CC-416)", run: "none", since: "0.23.0", reads: ["git"],
  async judge({ cli, world, dir }) {
    const [area] = Object.entries(notesOf(world.brain)).find(([, n]) => n.type === "area" && !/archived: true/.test(n.text)) ?? [];
    const kit = { kit_version: 1, name: "kiln-factory", placement: { area }, knowledge: { patterns: ["decisions/**", "docs/**", "README.md"], never_read: [".env*", "secrets/**"] },
      tasks: { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "pattern", pattern: "^### (?<id>[A-Z]+-\\d+) · (?<title>.+) · `(?<status>[^`]+)`$" }, status_map: { todo: "todo", "in progress": "in_progress", review: "review", done: "done", dropped: "dropped" } },
      methodology: { summary: "Small PRs, each with its acceptance evidence." } };
    const input = join(dir, "factory-kit.json");
    writeFileSync(input, JSON.stringify(kit));
    const version = cli(["--version"]).json?.data?.version;
    const proposed = join(dir, "factory-kit-proposed.json");
    writeFileSync(proposed, JSON.stringify({ ...kit, starter: { name: "factory", version } }));
    const checked = cli(["repo", "kit", "check", "--input", proposed]);
    const target = join(dir, "kiln-factory");
    const made = cli(["repo", "new", "--path", target, "--starter", "factory", "--input", input, "--confirm", String(checked.json?.data?.confirm_sha256)]);
    const files = made.json?.data?.files ?? [];
    const want = [".github/pull_request_template.md", ".gitignore", "AGENTS.md", "CLAUDE.md", "README.md", "TASKS.md", "brain-kit.json", "decisions/_template.md", "docs/README.md"];
    let written = null;
    try { written = JSON.parse(readFileSync(join(target, "brain-kit.json"), "utf8")); } catch { written = null; }
    let tasks = "";
    try { tasks = readFileSync(join(target, "TASKS.md"), "utf8"); } catch { tasks = ""; }
    writeFileSync(join(target, "TASKS.md"), tasks.replace("· `todo`", "· `in progress`").replace("**Stopped:** Next, agree on the first task.", "**Stopped:** the form is drafted; next: its test"));
    const work = cli(["recall", "--pack", "--repo", target]).json?.data?.work ?? null;
    return [check("repo new --starter factory runs", made.json?.ok === true, made.json?.ok ? `${files.length} files${made.json.data.commit ? `, commit ${made.json.data.commit}` : ", commit skipped"}` : made.json?.error?.code ?? made.stderr.slice(0, 200)),
      check("it writes exactly the starter's files", JSON.stringify(files) === JSON.stringify(want), files.join(", ") || "none"),
      check("the kit names the factory starter and its task source", written?.starter?.name === "factory" && written?.tasks?.source?.format === "pattern", JSON.stringify(written?.starter ?? null)),
      check("TASKS.md opens with one task section in the starter's format", /^### FT-1 · Deliver the first change · `todo`$/m.test(tasks), tasks.split("\n").find((line) => line.startsWith("###")) ?? "no section"),
      check("recall --pack gives the task in progress with its Stopped line", JSON.stringify(work) === JSON.stringify([{ task: "FT-1", title: "Deliver the first change", status: "in progress", stopped: "the form is drafted; next: its test", source: "TASKS.md" }]), JSON.stringify(work))];
  },
};
