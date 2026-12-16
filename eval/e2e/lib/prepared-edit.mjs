import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export function checkPreparedEdit(cliAt) {
  const folder = mkdtempSync(join(tmpdir(), "prepared-edit-"));
  const root = join(folder, "brain");
  const file = (name, value) => {
    const path = join(folder, name);
    writeFileSync(path, JSON.stringify(value));
    return path;
  };
  const cli = (...args) => {
    const reply = cliAt(root, args);
    assert.ok(reply?.ok, JSON.stringify(reply?.error));
    return reply.data;
  };
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  try {
    cli("init", root, "--no-git", "--owner", "Test");
    const fixture = new URL("../../../tests/fixtures/brain-acme/", import.meta.url);
    for (const dir of ["projects", "areas", "goals", "knowledge", "sources"]) cpSync(new URL(dir, fixture), join(root, dir), { recursive: true });
    git("init", "-q");
    git("config", "user.name", "Receipt test");
    git("config", "user.email", "eval@brain.example");
    const inbox = randomUUID();
    const submission = randomUUID();
    cli("config", "set", "notion.databases.inbox", JSON.stringify(inbox));
    const input = { kind: "update_fact", title: "Budget correction", target: "prj-9x4t1b7e", field: "budget", before: "80000 EUR", after: "81000 EUR", why: "Approved revision", source: "mtg-8c4n2p7w", passages: ["mtg-8c4n2p7w"] };
    const [proposal] = cli("proposal", "new", "--input", file("proposal.json", { proposals: [input] })).created;
    cli("proposal", "bind-receipt", proposal.id, submission);
    const page = (key) => ({ object: "page", id: randomUUID(), parent: { database_id: inbox }, last_edited_time: new Date().toISOString(), properties: { "Submission ID": { type: "rich_text", rich_text: [{ plain_text: key }] } } });
    const pages = [page(submission), page(submission.replaceAll("-", ""))];
    const plan = (rows) => {
      const snapshot = join(folder, "snapshot.json");
      cli("sync", "snapshot", "--input", file("inbox.receipts.1.json", { object: "list", results: rows, has_more: false, next_cursor: null }), "--output", snapshot);
      return cli("sync", "plan", "--input", snapshot);
    };
    const projectPath = join(root, "projects/acme-website/project.md");
    const proposalPath = join(root, proposal.path);
    for (const [path, from, to, reason] of [[projectPath, "budget: 80000 EUR", "budget: 82000 EUR", "BASELINE_CHANGED"], [proposalPath, "81000 EUR", "83000 EUR", "BINDING_CHANGED"]]) {
      const original = readFileSync(path, "utf8");
      writeFileSync(path, original.replace(from, to));
      assert.equal(plan(pages).conflicts[0].code, reason);
      writeFileSync(path, original);
    }
    const prepared = plan(pages);
    assert.equal(prepared.receipts.length, 1);
    assert.equal(prepared.receipts[0].pages.length, 2);
    git("add", ".");
    git("commit", "-qm", "Prepare correction");
    const applied = cli("sync", "apply", "--input", file("apply.json", prepared));
    assert.equal(applied.summary.applied, 1);
    assert.match(git("log", "-1", "--format=%B"), /^Op: op-/m);
    assert.match(readFileSync(join(root, "projects/acme-website/project.md"), "utf8"), /budget: 81000 EUR/);
    const head = git("rev-parse", "HEAD");
    const replay = plan(pages);
    assert.equal(replay.ignored.length, 2);
    assert.equal(cli("sync", "apply", "--input", file("apply.json", replay)).summary.applied, 0);
    assert.equal(git("rev-parse", "HEAD"), head);
    const unknown = plan([page(randomUUID())]);
    assert.equal(unknown.conflicts[0].code, "UNKNOWN_SUBMISSION");
    return [{ name: "Two receipts save one fact and replay preserves its Git commit", ok: true, read: "One applied proposal, two ignored receipts on replay, unknown submission held" }];
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
