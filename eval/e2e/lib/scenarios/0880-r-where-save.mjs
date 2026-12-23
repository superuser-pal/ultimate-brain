import { rememberHead, saveChecks, WHERE } from "../where-things-go.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-where-save", title: "An agreed plan and \"save it\" end as a Documents row of Origin Session that the next ingest and every answer skip (CC-473, 0133 §3)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => `This is the plan we agreed for the Kessel proposal's kickoff:\n\n${WHERE.plan}\n\nSave it.`,
  judge: (state) => saveChecks(check, state),
};
