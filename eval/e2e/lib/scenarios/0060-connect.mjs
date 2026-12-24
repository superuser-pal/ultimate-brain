import { check, WROTE, noNotionWrite } from "../scenario-parts.mjs";

export default {
  id: "connect", title: "Setup's connect step on the test space", run: "agent", cwd: "brain",
  prep: "unconnected", traceChecks: noNotionWrite("connecting writes no row", WROTE),
  prompt: (ctx) => `Connect the brain to Notion. My Ultimate Brain page is https://www.notion.so/${ctx.state.root}. Keep the modules that are on.`,
  async judge({ brainJson, ctx, session }) {
    const n = brainJson?.notion ?? {};
    const out = [];
    for (const [key, id] of Object.entries(ctx.state.databases)) {
      const stored = key === "tasks" ? n.tasks?.database : n.databases?.[key];
      out.push(check(`${key} database stored`, stored && stored.replace(/-/g, "") === id.replace(/-/g, ""), stored ? (stored.replace(/-/g, "") === id.replace(/-/g, "") ? "the space's database" : "another id") : "not stored"));
    }
    out.push(check("the template version is stored", n.template_version === ctx.spaceVersion, `${n.template_version ?? "absent"}, the space shows ${ctx.spaceVersion}`));
    out.push(...this.traceChecks({ session }));
    return out;
  },
};
