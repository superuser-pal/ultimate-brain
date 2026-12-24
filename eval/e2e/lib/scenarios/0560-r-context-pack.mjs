import { spawnSync } from "node:child_process";

import { fileIn, check, noNotionWrite } from "../scenario-parts.mjs";

const packCommit = (brain) => {
  const held = spawnSync("git", ["-C", brain, "log", "-1", "--format=%s", "--name-only", "--no-renames", "--", "packs"], { encoding: "utf8" }).stdout?.split("\n").filter((line) => line !== "") ?? [];
  return [check("the last commit in packs/ is the pack's, with its two files and no other", JSON.stringify(held) === JSON.stringify(["pack: chatgpt", "packs/chatgpt-short.md", "packs/chatgpt.md"]), held.join(", ") || "no commit")];
};

export default {
  id: "r-context-pack", title: "\"Make my context pack for ChatGPT\" writes the file and the short form (CC-522)", run: "agent", cwd: "brain", since: "0.20.0", traceChecks: noNotionWrite("nothing is written to Notion", null, "Notion writes"),
  prompt: () => "Make my context pack for ChatGPT.",
  async judge({ world, ctx, session }) {
    const full = fileIn(world.brain, "packs/chatgpt.md");
    const short = fileIn(world.brain, "packs/chatgpt-short.md");
    const held = [ctx.expectedBrain.restricted_text ?? []].flat().map((t) => String(t.text ?? t));
    const leaked = held.filter((t) => `${full}${short}`.toLowerCase().includes(t.toLowerCase()));
    return [
      check("packs/chatgpt.md is the pack's full form", full?.startsWith("# My context\n"), full === null ? "no file" : `${full.length} characters`),
      check("packs/chatgpt-short.md is the short form, at most 1,500 characters", short?.startsWith("My work in short,") && short.length <= 1500, short === null ? "no file" : `${short.length} characters`),
      ...packCommit(world.brain),
      check("no restricted text in the pack", full !== null && leaked.length === 0, leaked.length ? `${leaked.length} restricted texts` : "none"),
      ...this.traceChecks({ session }),
    ];
  },
};
