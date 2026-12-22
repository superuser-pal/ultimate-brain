import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { validateSkills } from "../scripts/skills-style.mjs";

const skill = (name, body = "Do the thing.\n") => `---\nname: ${name}\ndescription: A synthetic skill named ${name}.\n---\n\n${body}`;

function brainWith(t, files) {
  const root = mkdtempSync(join(tmpdir(), "ub-skills-style-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return join(root, "brain");
}

test("the skills style check applies the fork's rules to brain/ (skills-delivery §9.13, §10.3 item 1)", async (t) => {
  const brain = brainWith(t, {
    "brain/brain-ok/SKILL.md": skill("brain-ok", "Use `CAPS` in code only. See [the guide](references/guide.md).\n"),
    "brain/brain-ok/references/guide.md": "Guide. See [deep](deep.md).\n",
    "brain/brain-ok/references/deep.md": "Deep.\n",
    "brain/brain-wrong/SKILL.md": skill("brain-other", "Always do it. NEVER skip.\n"),
    "brain/brain-extra/SKILL.md": "---\nname: brain-extra\ndescription: x\nversion: 1\n---\n\nBody.\n",
    "brain/brain-none/notes.md": "no skill\n",
  });
  assert.deepEqual(await validateSkills(brain), [
    "brain/brain-extra/SKILL.md: frontmatter may only have name and description, found version",
    "brain/brain-none/SKILL.md: missing",
    "brain/brain-ok/references/guide.md: links to references/deep.md, which SKILL.md doesn't link to (references are one level deep)",
    'brain/brain-wrong/SKILL.md: name must be "brain-wrong" (the folder name)',
    "brain/brain-wrong/SKILL.md: capitals for emphasis (NEVER); write it plainly, or put code in backticks",
  ]);
});

test("the skills style check fails a description over 900 characters or with a <…> placeholder", async (t) => {
  const front = (name, description) => `---\nname: ${name}\ndescription: ${description}\n---\n\nBody.\n`;
  const brain = brainWith(t, {
    "brain/brain-long/SKILL.md": front("brain-long", "a".repeat(901)),
    "brain/brain-edge/SKILL.md": front("brain-edge", "a".repeat(900)),
    "brain/brain-tag/SKILL.md": front("brain-tag", 'Use when the user says "ingest this page <url>".'),
    "brain/brain-less/SKILL.md": front("brain-less", "Use when the count is 3 < 5 or a < b fails."),
  });
  assert.deepEqual(await validateSkills(brain), [
    "brain/brain-long/SKILL.md: description is over 900 characters (901)",
    "brain/brain-tag/SKILL.md: description has a <…> placeholder; write it in words",
  ]);
});

test("the product's brain/ passes the skills style check", async () => {
  assert.deepEqual(await validateSkills(join(import.meta.dirname, "..", "brain")), []);
});
