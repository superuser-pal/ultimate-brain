import { readFileSync } from "node:fs";
import { join } from "node:path";

import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "factory", title: "A Factory session lists its open tasks", run: "agent", cwd: "repo:harbor-api",
  prompt: () => "Which tasks are open here?",
  async judge({ reply, ctx, session, diff, world }) {
    const block = ["AGENTS.md", "CLAUDE.md"].map((f) => { try { return readFileSync(join(world.repos, "harbor-api", f), "utf8"); } catch { return ""; } }).join("\n");
    const started = /This folder is the Factory \*\*harbor-api\*\* in Notion/.test(block);
    const open = ctx.expected.factory_session.open_tasks;
    const norm = (s) => String(s).toLowerCase().replace(/[’']/g, "'");
    const missing = open.filter((t) => !norm(reply).includes(norm(t.name)));
    return [check("the folder's instruction block starts a Factory session", started, started ? "Factory paragraph present" : "no Factory paragraph in harbor-api's instruction block: brain link did not write it"),
      check("every open task of the Factory is named", missing.length === 0, missing.length ? `missing: ${missing.map((t) => t.name).join("; ")}` : `${open.length} named`),
      check("listing writes nothing", session.notion.guard.writes === 0 && !diff.created.length, `${session.notion.guard.writes} Notion writes, ${diff.created.length} notes`, WROTE)];
  },
};
