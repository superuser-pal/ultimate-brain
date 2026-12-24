import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const section = (text: string, title: string) => {
  const start = text.indexOf(`\n${title}\n`);
  assert.ok(start >= 0, title);
  const level = title.match(/^#+/)![0];
  const rest = text.slice(start + title.length + 1);
  const next = rest.search(new RegExp(`\\n#{1,${level.length}} `));
  return text.slice(start + 1, next < 0 ? undefined : start + title.length + 1 + next);
};
const slug = (heading: string) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").replace(/ /g, "-");
const anchorsOf = (text: string) => new Set([...text.matchAll(/^#{1,6} (.+)$/gm)].map((match) => slug(match[1]!)));
const inOrder = (text: string, words: string[]) => {
  const at = words.map((word) => text.indexOf(word));
  assert.ok(at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1]!)), words.map((word, i) => `${word}: ${at[i]}`).join("; "));
};

test("the withdrawal guide tells stopping reads, leaving out, keeping local and replacing a copy apart, then walks them in order", async () => {
  const setup = await read("docs/setup.md");
  const guide = section(setup, "## Taking something back out of your brain");
  for (const words of ["\"stop pulling Slack\"", "**Meeting only**", "\"keep this one on my computer\"", "\"make my context pack for ChatGPT\""]) assert.ok(guide.includes(words), words);
  const steps = section(setup, "### Withdrawing something everywhere it went");
  inOrder(steps, ["**Stop what reads it.**", "**Leave it out.**", "**Decide what rests on it.**", "**Refresh the reports.**", "**Replace the copies.**", "**Know what Git keeps.**", "**If someone forwards it to you again,**"]);
  assert.match(steps, /doesn't change before your yes/);
  assert.match(steps, /never rewrites that history/);
  assert.match(steps, /an email, a file, a message, an event or a row\*\* that already came in, say "take the Acme quote email out of my brain"/);
  assert.match(steps, /it can't be undone, and the next pull doesn't bring it back/);
  assert.doesNotMatch(setup, /can't be left out yet/);
});

test("the restore guide names what stays on the old computer, keeps the schedule off until the first catch-up, and reuses the rollback guidance", async () => {
  const setup = await read("docs/setup.md");
  const guide = section(setup, "## Your brain on another computer");
  for (const words of ["`_runs/`", "password store", "**Before you leave the old computer,**", "brain schedule remove --here", "gh repo clone", "brain upgrade", "brain notion token set", "**If the old computer is gone,**", "a Mac's Terminal and in Windows PowerShell"]) assert.ok(guide.includes(words), words);
  inOrder(guide, ["**Leave the schedule off for now.**", "**Catch up once in a session.**", "Brain ID", "**Then schedule it here:**", "brain schedule install"]);
  assert.ok(guide.includes("[Going back before 0.22.0 after saving Notion settings](#going-back-before-0220-after-saving-notion-settings)"), "the rollback steps are linked, not repeated");
  assert.ok(guide.includes("[Going back to an earlier version](#going-back-to-an-earlier-version)"));
});

test("every link of the two sections reaches a heading of the guide or the README", async () => {
  const [setup, readme] = await Promise.all([read("docs/setup.md"), read("README.md")]);
  const text = section(setup, "## Taking something back out of your brain") + section(setup, "## Your brain on another computer");
  const here = anchorsOf(setup);
  const there = anchorsOf(readme);
  const links = [...text.matchAll(/\]\((\.\.\/README\.md)?#([^)]+)\)/g)];
  assert.ok(links.length >= 8, `${links.length} links`);
  for (const [, file, anchor] of links) assert.ok((file === undefined ? here : there).has(anchor!), `${file ?? "docs/setup.md"}#${anchor}`);
});
