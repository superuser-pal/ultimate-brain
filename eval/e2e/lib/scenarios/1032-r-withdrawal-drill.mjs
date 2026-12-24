import { readDrill, seedWithdrawal, WITHDRAWAL_PROMPT, withdrawalChecks } from "../drills.mjs";

export default {
  id: "r-withdrawal-drill", title: "The withdrawal drill from the guide alone: a pulled email leaves answers, the refreshed report and the new pack, a forwarded summary doesn't bring it back, and what remains is named (CC-596)", run: "agent", cwd: "brain", since: "0.23.0", timeout: 2400,
  async before({ brain, cli, git, dir }) { await seedWithdrawal({ brain, cli, git, dir }); },
  prompt: () => WITHDRAWAL_PROMPT,
  judge: (state) => withdrawalChecks(state, readDrill(state.dir)),
};
