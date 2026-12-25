import assert from "node:assert/strict";
import { readFile, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { withPassages } from "./helpers.ts";
import { NOW, PROJECT, PROJECT_PATH, bench } from "./pull-bench.ts";
import { emptyReplies } from "./pull-fixture.ts";

const INBOX = "a1000000-0000-4000-8000-00000000000c";
const RECEIPT = "c3000000-0000-4000-8000-000000000001";
const PLAN_LISTS = ["create", "updates", "corrections", "withdrawn", "tracked_tasks", "orphans", "accepted_wording"];

const richText = (value: string) => ({ type: "rich_text", rich_text: value === "" ? [] : [{ type: "text", text: { content: value }, plain_text: value }] });

const receiptReply = (proposal: string) => ({
  object: "list", has_more: false, next_cursor: null,
  results: [{
    object: "page", id: RECEIPT, created_time: NOW, last_edited_time: NOW, in_trash: false, archived: false,
    parent: { type: "data_source_id", data_source_id: "f0000000-0000-4000-8000-000000000001", database_id: INBOX },
    properties: {
      Name: { type: "title", title: [{ type: "text", text: { content: "Approve the budget" }, plain_text: "Approve the budget" }] },
      "Brain ID": richText(""),
      "Submission ID": richText(proposal),
      "Brain Status": { type: "select", select: { id: "s", name: "Ready", color: "green" } },
    },
  }],
});

test("an Inbox row that names a pending proposal applies nothing, and the same proposal approved in the session applies once (0181 §4)", async (context) => {
  const b = await bench(context);
  await b.configure((config) => { config.notion.databases.inbox = INBOX; });
  const budget = { kind: "update_fact", title: "Acme budget: 80k → 95k", target: PROJECT, field: "budget", after: "95000 EUR", why: "Budget raised to 95k.", source: "mtg-8c4n2p7w" };
  const { created: [proposal] } = await b.ok(["proposal", "new", "--input", await b.file(withPassages({ proposals: [budget] }))]);
  const project = () => readFile(join(b.dir, PROJECT_PATH), "utf8");
  const before = await project();

  const replies = await emptyReplies(b.dir, join(b.dir, "..", "replies"), NOW, ["inbox"]);
  const reply = join(replies, "inbox.ids.1.json");
  await writeFile(reply, JSON.stringify(receiptReply(proposal.id)));
  await utimes(reply, new Date(NOW), new Date(NOW));
  const output = join(b.dir, "..", "snapshot.json");
  const snapshot = await b.ok(["sync", "snapshot", "--input", replies, "--output", output]);
  assert.equal(snapshot.rows, 0);
  assert.ok(snapshot.reads.some((read: any) => read.database === "inbox" && read.finished), "the Inbox was read");
  const plan = await b.ok(["sync", "plan", "--input", output]);
  const applied = await b.ok(["sync", "apply", "--input", await b.file(plan)]);
  for (const list of PLAN_LISTS) assert.deepEqual(applied[list], [], list);
  assert.equal(await project(), before);
  assert.equal((await b.attributes(proposal.path)).status, "pending");

  const approval = await b.file({ decisions: [{ proposal: proposal.id, action: "approve", decided_at: NOW, decided_by: "chat" }] });
  const first = await b.ok(["apply", "--input", approval]);
  assert.deepEqual(first.decisions.map((item: any) => [item.proposal, item.result]), [[proposal.id, "applied"]]);
  assert.equal((await b.attributes(PROJECT_PATH)).facts.budget, "95000 EUR");
  assert.deepEqual([(await b.attributes(proposal.path)).status, (await b.attributes(proposal.path)).decision.decided_by], ["applied", "chat"]);
  const after = await project();
  const second = await b.ok(["apply", "--input", approval]);
  assert.deepEqual(second.decisions.map((item: any) => [item.result, item.reason]), [["skipped", "ALREADY_TERMINAL"]]);
  assert.equal(await project(), after);
});
