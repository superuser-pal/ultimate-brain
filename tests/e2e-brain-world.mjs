import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { disableGitAutoMaintenance } from "./git-env.ts";
import { WORLD_DIR } from "../eval/memory-0.12/native/lib/world.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { makeBrain } from "../eval/reference-brain/make-brain.mjs";

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
disableGitAutoMaintenance();
Object.assign(process.env, { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@e2e.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@e2e.example" });
const { files } = makeBrain({ anchor: "2026-12-01" });

export function worldOf(context) {
  const home = mkdtempSync(join(tmpdir(), "ub-e2e-commands-"));
  context.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const root = join(home, WORLD_DIR);
  for (const [path, text] of files) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  const brain = join(root, "brain");
  const git = (args) => { const r = spawnSync("git", ["-C", brain, ...args], { encoding: "utf8" }); assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`); return r.stdout.trim(); };
  const commit = (message) => { git(["add", "-A"]); git(["commit", "-q", "--allow-empty", "-m", message]); };
  git(["init", "-q", "-b", "main"]);
  commit("the reference brain");
  let n = 0;
  const cli = (args, input) => {
    const given = input === undefined ? args : args.map((arg) => { if (arg !== "-") return arg; const file = join(home, `input-${n++}.json`); writeFileSync(file, input); return file; });
    const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...given, "--brain", brain, "--json"], { encoding: "utf8", env: { ...process.env, UB_RUN_JOB: "", HOME: home, USERPROFILE: home } });
    const json = JSON.parse(r.stdout);
    assert.ok(json.ok, `brain ${args.join(" ")}: ${JSON.stringify(json.error ?? json.data)}`);
    return { json };
  };
  const pristine = notesOf(brain);
  return { world: { home, brain }, cli, git, commit, pristine, diff: () => diffNotes(pristine, notesOf(brain)) };
}
