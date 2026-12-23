import { auditChecks } from "../skill-commands.mjs";

export default {
  id: "r-audit-knowledge", title: "\"Audit my knowledge\": one report in the chat, test questions saved, and no note, proposal or page written (CC-677)", run: "agent", cwd: "brain", since: "0.23.0", timeout: 1800,
  prompt: () => "Audit my knowledge. It's for everything active, so you needn't ask me what for.",
  judge: async (state) => auditChecks(state),
};
