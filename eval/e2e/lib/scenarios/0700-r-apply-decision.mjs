import { APPLY, approvedBefore, otherNotesChanged } from "../skills.mjs";
import { notesOf } from "../state.mjs";
import { check, WROTE, uncommitted } from "../scenario-parts.mjs";

export default {
  id: "r-apply-decision", title: "\"What needs my decision\" with my answer: the yes is applied to the note it names, decided in the chat, and committed (brain-apply, CC-540)", run: "agent", cwd: "brain", since: "0.22.0",
  prompt: () => `What needs my decision? My answer, so you needn't ask: yes to ${APPLY.person}'s start date as proposed, ${APPLY.value}. Leave anything else waiting.`,
  async judge({ world, diff, pristine }) {
    const notes = notesOf(world.brain);
    const proposal = notes[APPLY.proposal];
    const target = notes[APPLY.target];
    const decided = /^ {2}decided_by: "?chat"?$/m.test(proposal?.text ?? "");
    const value = new RegExp(`^\\s+${APPLY.field}: "?${APPLY.value}"?$`, "m").test(target?.text ?? "");
    const others = [...otherNotesChanged(diff, [APPLY.target, ...approvedBefore(pristine)]), ...diff.created.filter((n) => !["view", "proposal"].includes(n.type)).map((n) => n.id)];
    const left = [proposal, target].filter(Boolean).flatMap((n) => uncommitted(world.brain, n.path));
    return [check("the proposal is applied, decided in the chat", proposal?.status === "applied" && decided, `${proposal?.status ?? "no proposal"}${decided ? ", decided in the chat" : ""}`),
      check(`${APPLY.person}'s ${APPLY.field} is the value I said yes to`, value, value ? APPLY.value : "not set"),
      check("no other note is changed or written, besides those a yes given before the session applies to", others.length === 0, others.join(", ") || "none", WROTE),
      check("the decision is committed", proposal && target && left.length === 0, left.join("; ") || "committed")];
  },
};
