import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import { SECRET_SCAN_HOOK } from "../src/lib/secret-scan.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FORK_GUIDES = [".agents/skills/brain-howto/references/guide.md", ".agents/skills/brain-howto/references/everyday-guide.md"];
const TRIGGERS = [
  "from now on, keep minutes under one page",
  "what do you use about me here?",
  "what runs on its own?",
  "skip it",
  "pause my schedule until 5 January",
  "resume my schedule",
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

test("the README and the setup guide name Outlook and Excel only as what isn't read", async () => {
  for (const path of ["README.md", "docs/setup.md"]) {
    for (const line of (await read(path)).split("\n").filter((line) => /Outlook|Excel/.test(line))) assert.match(line, /aren't read/, `${path}: ${line}`);
  }
});

test("each feature of 0.21.0 is in the README, the setup guide and the skills' guides by the same words", async () => {
  const skills = (await Promise.all(FORK_GUIDES.map(read))).join("\n").toLowerCase();
  const readme = (await read("README.md")).toLowerCase();
  const setup = (await read("docs/setup.md")).toLowerCase();
  for (const trigger of ["pull my Teams channel", "bring in my Google Calendar For the brain", "pull my calendar", "switch on Claude Desktop", "show my captures", "keep this one on my computer", "change how catch-up works", "show what changed in brain-catch-up"].map((words) => words.toLowerCase())) {
    assert.ok(readme.includes(trigger), `README: ${trigger}`);
    assert.ok(setup.includes(trigger), `docs/setup.md: ${trigger}`);
    assert.ok(skills.includes(trigger), `the skills' guides: ${trigger}`);
  }
});

test("the setup guide says what isn't proven or undone: the extension by hand on Windows, a page already in Notion, a name in another note", async () => {
  const setup = await read("docs/setup.md");
  const part = (title: string) => setup.slice(setup.indexOf(title)).split(/\n### /)[0]!;
  assert.match(part("### Your brain in Claude Desktop"), /On Windows, nobody has installed it by hand yet\./);
  const local = part("### A note that stays on your computer");
  assert.match(local, /A page already in Notion stays there until you delete it yourself\./);
  assert.match(local, /Another note can still name its subject in its own words\./);
});

test("the README and the setup guide give the Drive folder and the Slack channel as 0.21.0's, by the same words", async () => {
  const [readme, setup] = await Promise.all(["README.md", "docs/setup.md"].map(read)) as [string, string];
  for (const trigger of ["bring in my Drive folder For the brain", "pull my Drive folder", "bring in my Slack channel for-the-brain", "pull my Slack channel"]) {
    assert.ok(readme.includes(trigger) && setup.includes(trigger), trigger);
  }
  for (const line of readme.split("\n").filter((line) => /Google Drive|Slack channel/.test(line))) assert.match(line, /from 0\.21\.0/, line);
  for (const title of ["### Files in a Google Drive folder", "### Messages you forward to a Slack channel"]) assert.match(setup.slice(setup.indexOf(title)), /^### .+\n\nFrom 0\.21\.0\./, title);
  assert.doesNotMatch(`${readme}${setup}`, /save[sd]? (?:a )?(?:Slack )?(?:items|messages) in Slack/i);
});

test("going back before 0.20.0 removes the schedule first, then goes back, then installs it again", async () => {
  const setup = await read("docs/setup.md");
  const back = setup.slice(setup.indexOf("## Going back to an earlier version"), setup.indexOf("## Uninstalling"));
  const order = ["brain schedule remove --here", "git revert <its id>", "npm install -g ultimate-brain@<the version you had>", "(#removing-the-check-for-keys)", "`brain schedule install`"].map((step) => back.indexOf(step));
  assert.ok(order.every((at) => at >= 0), String(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("the guide's command removes the product's hook on this system, and leaves a hook of the user's own", async (context) => {
  const folder = await mkdtemp(join(tmpdir(), "brain-guide-hook-"));
  context.after(() => rm(folder, { recursive: true, force: true }));
  const hooks = join(folder, ".git", "hooks");
  await mkdir(hooks, { recursive: true });
  const hook = join(hooks, "pre-commit");
  await writeFile(hook, SECRET_SCAN_HOOK);
  const setup = await read("docs/setup.md");
  const part = setup.slice(setup.indexOf("### Removing the check for keys"), setup.indexOf("## Uninstalling"));
  const windows = process.platform === "win32";
  const block = new RegExp(`\`\`\`${windows ? "powershell" : "sh"}\\r?\\ncd ~/brain\\r?\\n([^\\r\\n]+)`).exec(part);
  assert.ok(block, "the command");
  const run = () => promisify(execFile)(windows ? "powershell.exe" : "sh", windows ? ["-NoProfile", "-NonInteractive", "-Command", block[1]!] : ["-c", block[1]!], { cwd: folder })
    .then(({ stdout }) => stdout.trim(), (error: { stdout: string }) => error.stdout.trim());
  assert.equal(await run(), "Removed");
  await assert.rejects(readFile(hook), { code: "ENOENT" });
  assert.equal(await run(), "", "nothing left to remove");

  const own = "#!/bin/sh\n# not ultimate_brain_hook=secret-scan\nexit 0\n";
  await writeFile(hook, own);
  assert.equal(await run(), "");
  assert.equal(await readFile(hook, "utf8"), own);
});
