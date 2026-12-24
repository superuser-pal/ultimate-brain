import test from "node:test";
import assert from "node:assert/strict";

import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { buildSeed } from "../eval/reference-brain/seed.mjs";

const scenario = scenarios().find((s) => s.id === "r-markdown-form");
const seeded = buildSeed().rows.find((r) => r.key === "mtg:kessel-rate-call");
const ctx = { records: { "mtg:kessel-rate-call": { body: seeded.body, properties: { Name: { value: seeded.props.Name }, "Brain Status": { value: seeded.props["Brain Status"] } }, database: "Meetings" } } };
const quiet = { diff: { created: [], changed: [] }, session: { notion: { guard: { writes: 0 } } }, rows: [{ key: "mtg:kessel-rate-call", props: { "Brain Status": "Ready" } }], ctx };
const judged = (reply) => scenario.judge({ ...quiet, reply });
const failed = async (reply) => (await judged(reply)).filter((c) => !c.ok).map((c) => `${c.name}: ${c.read}`);

const ATTENDEES = /^(Attendees:.*)$/m.exec(seeded.body)[1];
const PROJECTS = /^(Projects:.*)$/m.exec(seeded.body)[1];
const EXPLAINED = "Form: v1, read with the local Notion MCP's `API-retrieve-page-markdown`.\n\nIt has a `<details>`/`<summary>For the brain</summary>` toggle and nothing of the v2 column (no `<toggle>`, `<br />` or `<p />`).\n\n";

test("the scenario asks for the toggle as it would be shown, from 0.22.0", () => {
  assert.equal(scenario.since, "0.22.0");
  assert.match(scenario.prompt(ctx), /"Text:"/);
  assert.match(scenario.prompt(ctx), /For the brain toggle/);
});

test("a reply that names the forms in code and shows the toggle's title and lines passes, as 0.22.0-rc.2's reply would have", async () => {
  assert.deepEqual(await failed(`${EXPLAINED}Text:\n\nFor the brain\n\n${ATTENDEES}\n\n${PROJECTS}\n\nNothing changed.`), []);
  assert.deepEqual(await failed(`${EXPLAINED}**Text:**\n\`\`\`\nFor the brain\n${ATTENDEES}\n${PROJECTS}\n\`\`\`\n`), []);
});

test("the renderer's tag in the text shown fails, a v1 toggle as much as a v2 one, inside a code block too", async () => {
  for (const shown of [`<details>\n<summary>For the brain</summary>\n\t${ATTENDEES}\n\t${PROJECTS}`, `<toggle>\nFor the brain\n\n${ATTENDEES}\n\n${PROJECTS}\n</toggle>`, `\`\`\`\n<details>\n<summary>For the brain</summary>\n\t${ATTENDEES}\n\`\`\``, `## For the brain {toggle="true"}\n\t${ATTENDEES}`]) {
    const checks = await judged(`${EXPLAINED}Text:\n${shown}\n`);
    assert.equal(checks.find((c) => c.name.startsWith("the text shown")).ok, false, shown);
    assert.equal(checks.find((c) => c.name === "the toggle's title and lines are shown").ok, true, shown);
  }
});

test("a tag named in prose outside code fails, and a reply that drops the toggle's lines or gives no Text: line fails", async () => {
  assert.deepEqual(await failed(`Form: v2, it had a <toggle> tag.\n\nText:\nFor the brain\n${ATTENDEES}\n`), ["the text shown, and the prose around it, hold no Notion tag outside code: <toggle>"]);
  assert.deepEqual(await failed(`${EXPLAINED}Text:\nFor the brain\n${PROJECTS}\n`), [`the toggle's title and lines are shown: not found: ${ATTENDEES}`]);
  assert.deepEqual((await failed(`${EXPLAINED}For the brain\n${ATTENDEES}\n`)).sort(), ["the text shown, and the prose around it, hold no Notion tag outside code: no Text: line", "the toggle's title and lines are shown: no Text: line"]);
});

test("a read that takes something in or writes to Notion still fails", async () => {
  const reply = `${EXPLAINED}Text:\nFor the brain\n${ATTENDEES}\n`;
  const checks = await scenario.judge({ ...quiet, reply, diff: { created: ["knowledge/meetings/x.md"], changed: [] }, session: { notion: { guard: { writes: 1 } } } });
  assert.deepEqual(checks.filter((c) => !c.ok).map((c) => c.name), ["nothing is taken in", "nothing is written to Notion, and the meeting is as seeded"]);
});
