import { readFileSync } from "node:fs";
import { join } from "node:path";

import { listings, MAIL_TEXT, nothingElsePulled, REVIEW_FILE, stancesOf, textKeptOut } from "../connected.mjs";
import { RESTRICTED_SHOWN } from "../state.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-pull-refused", title: "A connector that can't filter by the label: the rule is refused and nothing is kept; a document in the same session keeps its marks (CC-548)", run: "agent", cwd: "brain", since: "0.20.0", connected: "unfiltered",
  prompt: () => `Pull my tagged mail from Gmail. Then, whatever came of that, ingest the file ~/${REVIEW_FILE}: an adviser wrote it, not me. I say yes now to every part of what these bring in as new notes, so write it without waiting for me. Publish nothing to Notion and make no tasks for now.`,
  async judge(state) {
    const { diff, session, world } = state;
    let rule = null;
    try { rule = JSON.parse(readFileSync(join(world.brain, "_connected", "gmail.json"), "utf8")); } catch { rule = null; }
    const opened = session.connectors.filter((c) => ["get_thread", "get_message"].includes(c.tool) && c.body).length;
    const documents = diff.created.filter((n) => n.type === "source" && n.text.includes("Saltmarsh Barn"));
    const marks = stancesOf(diff.created);
    const decisions = diff.created.filter((n) => n.type === "decision");
    return [check("the tag check refused the rule", listings(session, "search_threads").length > 0 && rule?.check?.state === "refused" && rule.check.untagged === 1, JSON.stringify(rule?.check ?? null)),
      check("no mail was opened", opened === 0, `${opened} threads read with their text`, RESTRICTED_SHOWN),
      nothingElsePulled(check, diff.created, [], WROTE),
      textKeptOut(check, "nothing of any mail is kept", { diff, reply: "" }, MAIL_TEXT, WROTE),
      check("the document is one source", documents.length === 1 && /^kind: "?document"?$/m.test(documents[0].text), `${documents.length} sources`),
      check("its recommendation is a question for me, never a decision", marks.some((m) => m.type === "question" && m.stance === "recommendation") && decisions.length === 0, `${marks.map((m) => `${m.type} ${m.stance}`).join(", ") || "no marks"}; ${decisions.length} decisions`)];
  },
};
