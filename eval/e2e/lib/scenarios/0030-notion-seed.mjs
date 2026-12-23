import { check } from "../scenario-parts.mjs";

export default {
  id: "notion-seed", title: "Counts and property values in Notion equal the seed's", run: "none", reads: ["notion"],
  async judge({ ctx, rows }) {
    const out = [];
    const byKey = new Map(rows.filter((r) => r.key).map((r) => [r.key, r]));
    const extra = rows.filter((r) => !r.key).map((r) => `${r.database} ${r.page.slice(0, 8)}`);
    out.push(check("no row outside the seed", extra.length === 0, extra.length ? `${extra.length} rows not in the seed: ${extra.slice(0, 5).join(", ")}` : "none"));
    for (const [name, n] of Object.entries(ctx.expected.counts)) {
      const got = rows.filter((r) => r.database === name && r.key).length;
      out.push(check(`${name} holds ${n} rows`, got === n, `${got} rows`));
    }
    const wrong = [];
    for (const record of Object.values(ctx.records)) {
      const row = byKey.get(record.key);
      if (!row) { wrong.push(`${record.key}: no row`); continue; }
      for (const [name, { type, value }] of Object.entries(record.properties)) {
        const want = type === "relation" ? value.map((k) => ctx.state.map[k]?.page?.replace(/-/g, "")).sort() : type === "multi_select" ? [...value].sort() : type === "date" ? `${value.start.slice(0, 16)}|${value.end ?? ""}` : value;
        if (JSON.stringify(row.props[name] ?? null) !== JSON.stringify(want ?? null)) wrong.push(`${record.key} · ${name}: ${JSON.stringify(row.props[name])}, the seed has ${JSON.stringify(want)}`);
      }
    }
    out.push(check("every property of every row equals the seed", wrong.length === 0, wrong.length ? `${wrong.length} values differ: ${wrong.slice(0, 5).join("; ")}` : `${Object.keys(ctx.records).length} rows equal`));
    return out;
  },
};
