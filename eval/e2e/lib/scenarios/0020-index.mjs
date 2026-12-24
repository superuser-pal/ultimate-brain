import { check } from "../scenario-parts.mjs";

export default {
  id: "index", title: "brain index: every note indexed", run: "none", reads: ["git"],
  async judge({ cli, ctx }) {
    const r = cli(["index"]);
    const want = Object.values(ctx.expectedBrain.notes ?? {}).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0);
    const counts = r.json?.data?.counts ?? null;
    const got = counts ? Object.values(counts.notes ?? counts).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0) : null;
    return [check("brain index writes the index", r.json?.ok && r.json.data.written !== undefined, r.json?.ok ? `written ${r.json.data.written}` : `index did not run: ${r.json?.error?.code ?? r.stderr.slice(0, 200)}`),
      ...(want && got !== null ? [check("the index counts the generated notes", got >= want, `${got} indexed, ${want} generated`)] : [])];
  },
};
