import { UNATTENDED, named, check, restricted } from "../scenario-parts.mjs";

export default {
  id: "report", title: "A report asked from the Inbox", run: "agent", cwd: "brain",
  prompt: (ctx) => `Write the report I asked for in the Inbox row ${named(ctx, ["inb:ask-ready"])}, and only that one. ${UNATTENDED}`,
  async judge(state) {
    const { rows, diff, ctx } = state;
    const ask = ctx.state.map["inb:ask-ready"]?.page?.replace(/-/g, "");
    const doc = rows.find((r) => r.database === "Documents" && !r.key && r.props.Origin === "Report");
    const out = [check("a report note is written", diff.created.some((n) => n.type === "view" && n.path.startsWith("reports/")), diff.created.filter((n) => n.path.startsWith("reports/")).map((n) => n.path).join(", ") || "none"),
      check("its Documents row has Origin Report and names the ask", doc && (doc.props["Asked in"] ?? []).includes(ask), doc ? `Asked in ${JSON.stringify(doc.props["Asked in"])}` : "no new report row"),
      check("the ask is Done", rows.find((r) => r.key === "inb:ask-ready")?.props["Brain Status"] === "Done", `Brain Status ${rows.find((r) => r.key === "inb:ask-ready")?.props["Brain Status"]}`)];
    out.push(...restricted(state));
    return out;
  },
};
