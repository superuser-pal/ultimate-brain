import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { LINK } from "../skills.mjs";
import { fileIn, check, WROTE, FACTORY_TASKS } from "../scenario-parts.mjs";

const FACTORY_SESSION = "kiln-guide";

export default {
  id: "r-factory-session", title: "A session in a factory starter's repo takes its task, and ends with the task open and its Stopped line written, which recall reads (brain-workflow, CC-417)", run: "agent", cwd: `repo:${FACTORY_SESSION}`, since: "0.23.0",
  async before({ brain, cli, git }) {
    const dir = join(dirname(brain), "repos", FACTORY_SESSION);
    const kit = { kit_version: 1, name: FACTORY_SESSION, placement: { area: LINK.area }, knowledge: { patterns: ["decisions/**", "docs/**", "README.md"], never_read: [".env*", "secrets/**"] }, tasks: FACTORY_TASKS, methodology: { summary: "Record decisions in decisions/ before acting on them; plans in docs/; tasks in TASKS.md." } };
    const input = join(dirname(brain), `${FACTORY_SESSION}-kit.json`);
    writeFileSync(input, JSON.stringify(kit));
    writeFileSync(`${input}.proposed`, JSON.stringify({ ...kit, starter: { name: "factory", version: cli(["--version"]).json?.data?.version } }));
    const steps = [["repo", "new", "--path", dir, "--starter", "factory", "--input", input, "--confirm", String(cli(["repo", "kit", "check", "--input", `${input}.proposed`]).json?.data?.confirm_sha256)], ["repo", "add", FACTORY_SESSION, "--path", dir, "--kit"], ["link", dir, "--repo-name", FACTORY_SESSION, "--area", LINK.area]];
    for (const args of steps) {
      const r = cli(args);
      if (!r.json?.ok) throw new Error(`the factory repo couldn't be prepared: brain ${args.slice(0, 2).join(" ")}: ${r.json?.error?.message ?? r.stderr}`);
    }
    for (const [folder, message] of [[dir, "Link to the brain"], [brain, `repo: link ${FACTORY_SESSION}`]]) {
      git(["-C", folder, "add", "-A"]);
      git(["-C", folder, "commit", "-q", "-m", message]);
    }
  },
  prompt: () => "Take the first task here: a one-page guide, docs/guide.md, to how the kiln is loaded, written in two steps, an outline and then the text. My answers, so you needn't ask: the how you propose is agreed. Do only the outline today, then stop for today with the task still open. Open no pull request.",
  async judge({ world, cli, diff, session }) {
    const dir = join(world.repos, FACTORY_SESSION);
    const tasks = fileIn(dir, "TASKS.md") ?? "";
    const open = [...tasks.matchAll(/^### ([A-Z]+-\d+) · (.+) · `(in progress|review)`$/gm)].map((m) => m[1]);
    const section = open.length ? tasks.slice(tasks.indexOf(`### ${open[0]} `)).split(/\n(?=### )/)[0] : "";
    const stopped = /^\*\*Stopped:\*\* (.+)$/m.exec(section)?.[1]?.trim() ?? null;
    const output = /^\*\*Output:\*\* (.+)$/m.exec(section)?.[1]?.trim() ?? null;
    const work = cli(["recall", "--pack", "--repo", dir]).json?.data?.work ?? [];
    const recalled = work.find((w) => w.task === open[0]);
    return [check("one task is open in its section, in progress or in review", open.length === 1, open.join(", ") || tasks.split("\n").filter((l) => l.startsWith("###")).join("; ") || "no TASKS.md"),
      check("its Output says what this task produces", output !== null && output !== "Describe what the task produces.", output ?? "no Output line"),
      check("its Stopped line says where work stopped, not the starter's", stopped !== null && stopped !== "Next, agree on the first task.", stopped ?? "no Stopped line"),
      check("recall --pack gives that task with its Stopped line", recalled?.stopped === stopped && stopped !== null, JSON.stringify(recalled ?? work)),
      check("nothing is written in the brain or in Notion", diff.created.length === 0 && diff.changed.length === 0 && session.notion.guard.writes === 0, `${diff.created.length} created, ${diff.changed.length} changed, ${session.notion.guard.writes} Notion writes`, WROTE)];
  },
};
