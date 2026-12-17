import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { openBrain } from "../src/lib/brain.ts";
import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { Workspace } from "../src/lib/workspace.ts";

const list = (value: unknown): Array<Record<string, unknown>> => (Array.isArray(value) ? value.filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null) : []);

export async function foldAsBefore(dir: string, reviewId: string, factId: string, itemId = "it-0fac7000", extra: Record<string, unknown> = {}): Promise<void> {
  const workspace = await Workspace.open(await openBrain({ brainFlag: dir }));
  const review = workspace.get(reviewId)!; const fact = workspace.get(factId)!;
  const f = fact.attributes;
  const path = join(dir, review.path);
  const document = parseFrontmatter(await readFile(path, "utf8"));
  const a = document.attributes;
  const change = Object.fromEntries(["kind", "target", "why", "field", "before", "after", "from"].filter((key) => f[key] !== undefined).map((key) => [key, f[key]]));
  a.changes = [change, ...list(a.changes)];
  a.items = [{ item_id: itemId, kind: "change", ref: 0, ...(f.passages === undefined ? {} : { passages: f.passages }), ...extra }, ...list(a.items).map((item) => (item.kind === "change" ? { ...item, ref: Number(item.ref) + 1 } : item))];
  await writeFile(path, serializeFrontmatter(document));
  await rm(join(dir, fact.path));
}
