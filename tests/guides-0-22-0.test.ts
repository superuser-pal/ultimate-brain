import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const section = (text: string, title: string) => {
  const start = text.indexOf(title);
  assert.ok(start >= 0, title);
  const level = title.match(/^#+/)![0];
  const rest = text.slice(start + title.length);
  const next = rest.search(new RegExp(`\\n#{1,${level.length}} `));
  return text.slice(start, next < 0 ? undefined : start + title.length + next);
};

const TRIGGERS = [
  "what did the last run change?",
  "move my Reading list database to the Learning area",
  "remove my Reading list database from the brain",
  "write the brief again",
  "set up my Notion token",
];

test("each user-facing row of 0.22.0 is in the README and the setup guide by the same words", async () => {
  const [readme, setup] = (await Promise.all(["README.md", "docs/setup.md"].map(read))).map((text) => text.toLowerCase()) as [string, string];
  for (const trigger of TRIGGERS.map((words) => words.toLowerCase())) {
    assert.ok(readme.includes(trigger), `README: ${trigger}`);
    assert.ok(setup.includes(trigger), `docs/setup.md: ${trigger}`);
  }
  for (const line of (await read("README.md")).split("\n").filter((line) => TRIGGERS.some((trigger) => line.includes(trigger)))) assert.match(line, /from 0\.22\.0/, line);
});

test("the setup guide's sections for 0.22.0 say they are 0.22.0's", async () => {
  const setup = await read("docs/setup.md");
  for (const title of ["## Your Notion token, for the workspace's owner", "### What the last run changed", "### A page or a note that was deleted", "### A brief that couldn't be written", "### When the brain isn't sure Notion got a change"]) {
    assert.match(section(setup, title), /^#+ .+\n\nFrom 0\.22\.0\./, title);
  }
  assert.match(section(setup, "## Updating later"), /\*\*Coming to 0\.22\.0:\*\*/);
});

test("the line that a scheduled run in Codex isn't ready stays, with the token it needs beside it", async () => {
  const readme = await read("README.md");
  const setup = await read("docs/setup.md");
  const before022 = setup.slice(0, setup.indexOf("**Coming to 0.21.0:**")) + setup.slice(setup.indexOf("## Going back to an earlier version"));
  for (const [path, text, count] of [["README.md", readme, 1], ["docs/setup.md", before022, 3]] as const) {
    const lines = text.split("\n").filter((line) => line.includes("A scheduled run in Codex isn't ready yet"));
    assert.equal(lines.length, count, path);
    for (const line of lines) assert.match(line, /Notion token/, `${path}: ${line}`);
  }
});

test("the owner's token steps are the contract's, the same on macOS and Windows, with their cost and today's path for anyone else", async () => {
  const token = section(await read("docs/setup.md"), "## Your Notion token, for the workspace's owner");
  for (const words of [
    "the same on a Mac and on Windows",
    "**internal** integration",
    "**Read content**, **Update content** and **Insert content**",
    "**•••** › **Connections**",
    "**Internal Integration Secret**",
    "brain notion token set --brain ~/brain",
    "the Keychain on a Mac, the Credential Manager on Windows",
    "brain notion token remove",
    "as it did before 0.22.0",
  ]) assert.ok(token.includes(words), words);
  assert.match(token, /About five minutes, once/);
  assert.match(token, /A Mac calls it a password and asks for it twice; Windows asks once\./);
});

test("what the guide quotes of the token's messages is what the brain says", async () => {
  const token = section(await read("docs/setup.md"), "## Your Notion token, for the workspace's owner");
  const said = (await Promise.all(["src/text/access.ts", "src/text/status.ts"].map(read))).join("\n");
  for (const quoted of ["That token can't open your brain's top page", "That isn't a token the brain can use", "Notion couldn't be reached", "Notion stopped accepting the brain's token", "Your Notion token isn't saved on this computer"]) {
    assert.ok(token.includes(quoted), `guide: ${quoted}`);
    assert.ok(said.includes(quoted), `src: ${quoted}`);
  }
});

test("going back removes the settings an earlier version can't read first, and uninstalling names its item on both systems", async () => {
  const setup = await read("docs/setup.md");
  assert.match(section(setup, "## Going back to an earlier version"), /Going back to a version before 0\.24\.0\?\*\* First follow \[Settings to remove before going back\]\(#settings-to-remove-before-going-back\), with this version/);
  const recovery = section(setup, "### Settings to remove before going back");
  const steps = ["brain config unset settings.language", "brain config unset notion.language", "brain config unset notion.shared", "brain config unset notion.tasks.properties.agent", "brain config unset settings.unattended.max_usd", "**2. Only for a version before 0.22.0:**", "brain notion token remove", "brain config unset notion.properties", "run `brain upgrade`, still with the version you have now", "\"save my changes\"", "brain config get notion", "Then go back as [above](#going-back-to-an-earlier-version)"].map((words) => recovery.indexOf(words));
  assert.ok(steps.every((at, i) => at >= 0 && (i === 0 || at > steps[i - 1]!)), `in order: ${steps.join(", ")}`);
  for (const words of ["`notion.token`", "`notion.properties`", "`BRAIN_CONFIG_INVALID`", "a Mac's Terminal and in Windows PowerShell", "`Ultimate Brain: your Notion token`", "`eu.ultimate-brain/notion-token/…`", "**Already went back", "Don't edit `brain.json` by hand", "brain upgrade", "brain notion token set", "\"check my Notion space\""]) assert.ok(recovery.includes(words), words);
  const uninstall = section(setup, "## Uninstalling");
  assert.match(uninstall, /`Ultimate Brain: your Notion token`/);
  assert.match(uninstall, /`eu\.ultimate-brain\/notion-token\/…`/);
});

test("the README and the setup guide name no later release's feature as present", async () => {
  for (const path of ["README.md", "docs/setup.md"]) assert.doesNotMatch(await read(path), /\b0\.2[5-9]\.\d|\b1\.0\.0\b/, path);
});
