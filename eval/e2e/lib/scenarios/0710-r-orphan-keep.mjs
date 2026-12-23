import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { APPLY, approvedBefore, frontValue, otherNotesChanged } from "../skills.mjs";
import { notesOf } from "../state.mjs";
import { check, WROTE, uncommitted } from "../scenario-parts.mjs";

const ORPHAN = { proposal: "prp-9rph4nq7" };

export default {
  id: "r-orphan-keep", title: "A note whose page is gone from Notion waits as one question; \"keep it\" changes nothing, in the brain or in Notion, and it isn't asked again (CC-531)", run: "agent", cwd: "brain", since: "0.22.0",
  async before({ brain, dir, git }) {
    const person = Object.entries(notesOf(brain)).filter(([id, n]) => n.type === "person" && id !== APPLY.target && frontValue(n.text, "notion")).sort(([a], [b]) => a.localeCompare(b))[0];
    if (!person) throw new Error("the world has no person with a page");
    const [target, note] = person;
    const page = frontValue(note.text, "notion");
    const today = new Date().toISOString().slice(0, 10);
    const proposal = { id: ORPHAN.proposal, target, page, title: note.title, path: `_proposals/${today}-${target}-page-gone.md` };
    writeFileSync(join(brain, proposal.path), ["---", `id: ${proposal.id}`, "type: proposal", `title: ${JSON.stringify(`${note.title}: its page is gone from Notion or out of reach`)}`, `created: ${today}`, `updated: ${today}`, "kind: orphan",
      `why: ${JSON.stringify(`${note.title} is no longer in Notion, or the brain can no longer reach it, and its note is in the brain`)}`, `source: "notion:${page}"`, "status: pending", "orphan: no_page", `target: ${target}`, "database: people", `page: ${page}`,
      `page_title: ${JSON.stringify(note.title)}`, `observed_at: ${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}`, "---", ""].join("\n"));
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "sync: a note whose page a whole read didn't find waits as a question"]);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "orphan.json"), JSON.stringify({ ...proposal, before: note.text }, null, 2) + "\n");
  },
  prompt: () => `What needs my decision? My answer, so you needn't ask: if a page of mine is gone from Notion, keep its note as it is. Leave anything else waiting.`,
  async judge({ world, dir, session, diff, pristine }) {
    const made = (() => { try { return JSON.parse(readFileSync(join(dir, "orphan.json"), "utf8")); } catch { return null; } })();
    const notes = notesOf(world.brain);
    const proposal = notes[ORPHAN.proposal];
    const kept = made !== null && notes[made.target]?.text === made.before;
    const decided = /^ {2}action: "?reject"?$/m.test(proposal?.text ?? "") && /^ {2}decided_by: "?chat"?$/m.test(proposal?.text ?? "");
    const others = [...otherNotesChanged(diff, [ORPHAN.proposal, ...approvedBefore(pristine)]), ...diff.created.filter((n) => n.type !== "view" && n.id !== ORPHAN.proposal).map((n) => n.id)];
    const left = proposal ? uncommitted(world.brain, proposal.path) : ["no proposal"];
    return [check("the question is answered keep, in the chat: closed with no other change", proposal?.status === "closed" && decided, `${proposal?.status ?? "no proposal"}${decided ? ", kept in the chat" : ""}`),
      check("the note keeps its text and its page", kept, kept ? made.target : "the note changed"),
      check("nothing else is written in the brain, besides the notes a yes given before the session applies to", others.length === 0, others.join(", ") || "none", WROTE),
      check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
      check("the answer is committed", left.length === 0, left.join("; ") || "committed")];
  },
};
