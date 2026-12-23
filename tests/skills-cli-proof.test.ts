import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { brain, fixtureCopy } from "./helpers.ts";

const SHIPPED = join(import.meta.dirname, "..", ".agents", "skills");

const GUIDANCE: [file: string, says: string, commands: string[]][] = [
  ["brain-catch-up/SKILL.md", "**Checking what the run did** goes through the CLI too", ["brain inputs list`, `close` and `finish", "brain log find", "brain query --read", "brain schedule show --run", "git diff --stat"]],
  ["brain-catch-up/SKILL.md", "\"what did the last run change?\"", []],
  ["brain-ingest/references/ledger.md", "**The ledger is read only through these replies.**", ["brain log find", "brain query --read"]],
  ["brain-ingest/SKILL.md", "To check what you just wrote, read it back the same way", ["git diff --stat"]],
  ["brain-weekly-review/SKILL.md", "No run, attended or scheduled, opens", ["brain query --read", "brain log find weekly"]],
  ["brain-apply/SKILL.md", "To check a change before it, read the note with `brain query --read <id>`", ["brain query --read", "git diff --stat"]],
  ["brain-howto/SKILL.md", "a commit is no source for the answer", ["brain schedule show --run last"]],
  ["brain-sync/SKILL.md", "Name each item by the title `brain query --read <its id>` returns", ["brain query --read"]],
  ["brain-workflow-adopt/references/input.md", "never search the brain's files or `_workflows/` for it", []],
];

test("the shipped skills check a run's work through the CLI, citing the commands they name (CC-660, #605)", async () => {
  for (const [file, says, commands] of GUIDANCE) {
    const text = await readFile(join(SHIPPED, file), "utf8");
    const paragraph = text.split(/\n\s*\n/).find((part) => part.includes(says));
    assert.ok(paragraph, `${file}: ${says}`);
    for (const command of commands) assert.ok(paragraph.includes(command), `${file} names ${command}`);
  }
});

test("each brain command the guidance cites is in the CLI and runs on a brain (CC-660)", async (context) => {
  const dir = await fixtureCopy(context);
  const run = (...args: string[]) => brain([...args, "--brain", dir, "--json"]);
  const read = await run("query", "--read", "dec-7k2m9q4x");
  assert.equal(read.json?.command, "query", read.stdout);
  assert.equal(read.json.data.notes[0].id, "dec-7k2m9q4x");
  const logged = await run("log", "find", "weekly");
  assert.equal(logged.code, 0, logged.stdout);
  assert.equal(logged.json.command, "log find");
  const shown = await run("schedule", "show", "--run", "last");
  assert.equal(shown.json?.command, "schedule show", shown.stdout);
  for (const sub of ["list", "close", "finish"]) {
    const help = await brain(["inputs", sub, "--help"]);
    assert.equal(help.code, 0, `inputs ${sub}`);
    assert.match(help.stdout, new RegExp(`brain inputs ${sub}`));
  }
});
