import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FORK_GUIDES = [".agents/skills/brain-howto/references/guide.md", ".agents/skills/brain-howto/references/everyday-guide.md"];
const TRIGGERS = [
  "from now on, keep minutes under one page",
  "what do you use about me here?",
  "what runs on its own?",
  "skip it",
  "show my brain in the status line",
  "bring in my emails labelled For the brain",
  "pull my tagged mail",
  "connect my Reading list database",
  "make my context pack for ChatGPT",
  "fix my backup",
  "save my changes",
  "that change is mine",
  "report this problem",
];

test("each feature of 0.20.0 is in the README, the setup guide and the skills' guides by the same words", async () => {
  const skills = (await Promise.all(FORK_GUIDES.map(read))).join("\n").toLowerCase();
  const readme = (await read("README.md")).toLowerCase();
  const setup = (await read("docs/setup.md")).toLowerCase();
  for (const trigger of TRIGGERS.map((words) => words.toLowerCase())) {
    assert.ok(readme.includes(trigger), `README: ${trigger}`);
    assert.ok(setup.includes(trigger), `docs/setup.md: ${trigger}`);
    assert.ok(skills.includes(trigger), `the skills' guides: ${trigger}`);
  }
});

test("the README and the setup guide name no later source as present", async () => {
  for (const path of ["README.md", "docs/setup.md"]) {
    const text = await read(path);
    assert.doesNotMatch(text, /Outlook|Microsoft Teams|Google Calendar/, path);
    for (const line of text.split("\n").filter((line) => /Google Drive|Google Sheets|Slack|Claude Desktop/.test(line))) {
      assert.match(line, /come?s? in 0\.21\.0/, `${path}: ${line}`);
    }
  }
});
