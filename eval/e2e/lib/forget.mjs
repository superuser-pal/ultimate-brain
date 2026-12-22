import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const FORGET_THREAD = "18f0e2ab9c7d3e01";
export const FORGET_WORD = "Marrowquill";

function firstArea(brain) {
  for (const name of readdirSync(join(brain, "areas"), { recursive: true })) {
    if (!String(name).endsWith(".md")) continue;
    const id = /^id: (area-[0-9a-z]{8})$/m.exec(readFileSync(join(brain, "areas", String(name)), "utf8"))?.[1];
    if (id !== undefined) return id;
  }
  return null;
}

export async function forgetChecks({ check, cli, brain }) {
  const key = `app:gmail/${FORGET_THREAD}`;
  const area = firstArea(brain);
  if (area === null) return [check("the brain has an Area to pull into", false, "no Area")];
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  await cli(["switch", "on", "gmail"]);
  const created = await cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "source", title: "Quote approval (email)", frontmatter: { source_key: key, kind: "email", pulled_by: "gmail", area, captured: now }, body: `${FORGET_WORD} quote approved at 48,000 (synthetic).\n` }] }));
  const source = created.json?.data?.created?.[0]?.id;
  if (source === undefined) return [check("a pulled email is taken in", false, created.json?.error?.code ?? "no source")];
  const found = async () => ((await cli(["query", "--candidates", FORGET_WORD, "--types", "source"])).json?.data?.candidates ?? []).map((entry) => entry.id);
  const before = await found();
  const forgotten = await cli(["source", "forget", source]);
  const after = await found();
  const read = (await cli(["query", "--read", source])).json?.data?.notes?.[0]?.status;
  await cli(["pull", "rule", "gmail", "--input", "-"], JSON.stringify({ take: "Client emails", tag: "For the brain", tag_name: "For the brain", area, when: "asked" }));
  const plan = (await cli(["pull", "plan", "gmail", "--input", "-"], JSON.stringify({ items: [{ id: FORGET_THREAD, tags: ["For the brain"], changed: new Date(Date.now() + 60_000).toISOString().replace(/\.\d+Z$/, "Z") }] }))).json?.data;
  const again = (await cli(["source", "forget", key])).json?.data;
  return [
    check("before, a search finds the pulled email", before.includes(source), before.includes(source) ? "found" : "absent"),
    check("forget names the item's key and writes one record", forgotten.json?.data?.forgotten?.[0]?.input === key, forgotten.json?.data?.forgotten?.[0]?.input ?? forgotten.json?.error?.code ?? "nothing"),
    check("after, no search finds it", !after.includes(source), after.includes(source) ? "found" : "absent"),
    check("a direct read doesn't return it", read !== "ok", read ?? "no answer"),
    check("the next pull counts it as forgotten and doesn't plan it, though it changed", plan?.forgotten === 1 && (plan?.batches ?? []).length === 0, plan === undefined ? "no plan" : `forgotten=${plan.forgotten} batches=${plan.batches.length}`),
    check("forgetting it again writes nothing", (again?.forgotten ?? []).length === 0 && (again?.already ?? []).includes(key), JSON.stringify(again ?? null)),
  ];
}
