import { keepChecks, rememberHead, WHERE } from "../where-things-go.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-where-keep", title: "A pasted contract and \"keep it\" end as an Inbox row and a Documents row of Origin Kept (CC-473, 0133 §1)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => `Here is the contract for the Kessel proposal. Keep it.\n\n${WHERE.contract}\n\nMy answers, so you needn't ask: take it in as it is, keep the whole text, and yes to what you would ask me about it.`,
  judge: (state) => keepChecks(check, state),
};
