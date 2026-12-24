import { UNATTENDED, named, check } from "../scenario-parts.mjs";

export default {
  id: "r-waiting-on-people", title: "Ingest: Waiting on one seeded person sets People; a shared name leaves it empty (CC-430, CC-434)", run: "agent", cwd: "brain", since: "0.19.0",
  needs: "waitingOn",
  prompt: (ctx) => `Ingest these rows from Notion, and only these: ${named(ctx, ctx.waitingOn().keys)}. ${UNATTENDED}`,
  async judge({ rows, ctx }) {
    const w = ctx.waitingOn();
    const created = rows.filter((r) => r.database === "Tasks" && !r.key);
    const pageOf = (k) => ctx.state.map[k]?.page?.replace(/-/g, "") ?? `(no page for ${k})`;
    return w.expect.map((e) => {
      const task = created.find((t) => (t.props.Name ?? "").toLowerCase().includes(e.task.toLowerCase()));
      const people = task?.props.People ?? null;
      const want = e.people.map(pageOf).sort();
      return check(e.says, Boolean(task) && JSON.stringify(people ?? []) === JSON.stringify(want), task ? `People ${JSON.stringify(people)}, expected ${JSON.stringify(want)}` : `no new task named like "${e.task}"`);
    });
  },
};
