import { check } from "../scenario-parts.mjs";

export default {
  id: "r-0032-formulas", title: "0032 on the seeded space: Countdown and Alert (CC-430, CC-432)", run: "none", since: "0.19.0", reads: ["notion"],
  async judge({ rows }) {
    const row = (k) => rows.find((r) => r.key === k);
    const kiosk = row("prj:fair-kiosk");
    const closed = rows.filter((r) => (r.database === "Tasks" && ["Done", "Won't Do"].includes(r.props.Status)) || (r.database === "Projects" && ["Done", "Cancelled"].includes(r.props.Status)));
    const alerting = closed.filter((r) => r.props.Alert);
    return [check("the Cancelled project's Countdown is empty", kiosk && !kiosk.props.Countdown, `Countdown ${JSON.stringify(kiosk?.props.Countdown ?? null)}`),
      check("an overdue task shows 🔴 Overdue", row("tsk:kiosk-stall-plan")?.props.Countdown === "🔴 Overdue", `${JSON.stringify(row("tsk:kiosk-stall-plan")?.props.Countdown ?? null)}`),
      check("a task due in 4 days shows 🟢 4 days left", row("tsk:kiosk-card-reader")?.props.Countdown === "🟢 4 days left", `${JSON.stringify(row("tsk:kiosk-card-reader")?.props.Countdown ?? null)}`),
      check("no closed row shows an Alert", alerting.length === 0 && closed.length > 0, alerting.length ? alerting.slice(0, 5).map((r) => r.key).join(", ") : `${closed.length} closed rows, none alerting`)];
  },
};
