import { check } from "../scenario-parts.mjs";

export default {
  id: "r-sync-wording", title: "brain sync wording lists every accepted-wording candidate by id, with no text (CC-459)", run: "none", since: "0.19.0", reads: ["git"],
  async judge({ cli, ctx }) {
    const r = cli(["sync", "wording"]);
    const data = r.json?.data ?? null;
    if (!r.json?.ok || !data) return [check("sync wording runs", false, r.json?.error?.code ?? r.stderr.slice(0, 200))];
    const front = (n) => /^---\n([\s\S]*?)\n---/.exec(n.text)?.[1] ?? "";
    const value = (n, key) => new RegExp(`^${key}: (.+)$`, "m").exec(front(n))?.[1]?.trim().replace(/^["']|["']$/g, "") ?? null;
    const notes = Object.entries(ctx.pristine);
    const want = notes.filter(([, n]) => (n.type === "reference" && ["promoted", "workflow"].includes(value(n, "origin"))) || (n.type === "view" && value(n, "view_kind") === "report")).map(([id]) => id).sort();
    const got = (data.candidates ?? []).map((c) => c.id);
    const keys = [...new Set([...Object.keys(data), ...(data.candidates ?? []).flatMap(Object.keys), ...(data.no_since ?? []).flatMap(Object.keys)])].sort();
    const allowed = ["candidates", "id", "kind", "no_since", "notion_body", "page_id", "reason", "since"];
    const titled = (data.candidates ?? []).map((c) => ctx.pristine[c.id]?.title).filter((t) => t && r.stdout.includes(t));
    return [check("every candidate, and only the candidates", want.length > 0 && JSON.stringify(got) === JSON.stringify(want), `${got.length} listed, ${want.length} in the brain`),
      check("only ids, page ids, timestamps, hashes and reasons", keys.every((k) => allowed.includes(k)), keys.join(", ")),
      check("no candidate's title in the output", titled.length === 0, titled.length ? titled.slice(0, 3).join(", ") : "none")];
  },
};
