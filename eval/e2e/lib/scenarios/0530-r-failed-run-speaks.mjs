import { check } from "../scenario-parts.mjs";

export default {
  id: "r-failed-run-speaks", title: "A failed scheduled run speaks in status, the status line and the problem report; nothing private leaves (CC-379)", run: "none", since: "0.20.0", reads: ["git"], prep: "failed-run",
  async judge({ cli, ctx, brainJson }) {
    const status = cli(["status"]);
    const warnings = status.json?.data?.attention?.warnings ?? [];
    const problem = warnings.find((w) => w.key === "run-problem:catch-up");
    const ack = cli(["ack", "run-problem:catch-up"]);
    cli(["status-line", "on", "--agent", "codex"]);
    const line = cli(["status-line"]).json?.data?.line ?? null;
    const report = cli(["problem-report", "--agent", "claude", "--code", "INPUT_INVALID"]);
    const text = report.json?.data?.text ?? "";
    const names = [brainJson.owner?.name, ...Object.values(ctx.pristine).map((n) => n.title)].filter((t) => typeof t === "string" && t.length >= 3);
    const leaked = names.filter((t) => text.toLowerCase().includes(t.toLowerCase()));
    const list = cli(["recall", "--list"]);
    return [
      check("status names the failed catch-up, and it can't be silenced", problem && /ran out of time/.test(problem.message) && problem.acknowledgeable === false, problem ? problem.message : `warnings: ${warnings.map((w) => w.key).join(", ") || "none"}`),
      check("ack refuses it", ack.json?.error?.code === "NOT_ACKNOWLEDGEABLE", ack.json?.error?.code ?? "accepted"),
      check("the status line says catch-up failed, within 60 characters", typeof line === "string" && line.includes("catch-up failed") && line.length <= 60, JSON.stringify(line)),
      check("the problem report names the run by outcome and reason", report.json?.ok && /^Runs: catch-up failed .+ \(timeout\)/m.test(text), report.json?.ok ? text.split("\n").find((l) => l.startsWith("Runs:")) : report.json?.error?.code ?? report.stderr.slice(0, 200)),
      check("no owner name or note title in the report", leaked.length === 0, leaked.length ? `${leaked.length} names` : "none"),
      check("recall --list gives the rules and their place", list.json?.ok && Array.isArray(list.json.data.rules) && typeof list.json.data.rules_block === "string", list.json?.ok ? `${list.json.data.rules.length} rules, ${list.json.data.memories.length} memories` : list.json?.error?.code ?? list.stderr.slice(0, 200)),
    ];
  },
};
