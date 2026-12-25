import { check } from "../scenario-parts.mjs";
import { weeklyProseChecks } from "../spanish-text.mjs";
import { speak } from "../spanish.mjs";

export default {
  id: "r-spanish-weekly", title: "The weekly review on a brain with Spanish replies: the prose the agent writes for it is in Spanish too (language.md §7)", run: "agent", cwd: "brain", since: "0.24.0", agents: ["claude"], prep: "weekly-budget", timeout: 2400,
  before: ({ cli, git }) => speak({ cli, git }, "es"),
  prompt: () => "weekly review unattended",
  judge({ diff }) {
    const reports = diff.created.concat(diff.changed).filter((note) => note.path.startsWith("reports/") && /view_kind: weekly_review/.test(note.text.slice(0, 1200)));
    return [check("the week's report is written in reports/", reports.length >= 1, reports.map((note) => note.path).join(", ") || "none", "weekly didn't finish"), ...weeklyProseChecks(check, reports.at(-1)?.text)];
  },
};
