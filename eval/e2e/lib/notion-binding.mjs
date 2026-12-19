import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { configuredDatabases } from "./skills.mjs";

export const BINDING_COMMIT = "config: Notion properties";
const WHY = "the binding a brain keeps once its space is checked";
const plain = (rich) => (Array.isArray(rich) ? rich.map((t) => t.plain_text ?? t.text?.content ?? "").join("") : "");

export function snapshotOf(read) {
  return { format: 1, databases: read.map(({ id, database, source }) => ({ id, title: plain(database?.title), properties: Object.entries(source?.properties ?? {}).map(([name, p]) => ({ ...(p?.id ? { id: p.id } : {}), name, type: p?.type })) })) };
}

export async function bindSpace({ brain, cli, guard, git }) {
  const config = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  const read = [];
  for (const id of configuredDatabases(config)) {
    const database = await guard.call("GET", `/databases/${id}`, undefined, WHY);
    const source = database?.data_sources?.[0]?.id;
    if (!source) throw new Error(`the database ${id} has no data source`);
    read.push({ id, database, source: await guard.call("GET", `/data_sources/${source}`, undefined, WHY) });
  }
  const folder = mkdtempSync(join(tmpdir(), "ub-binding-"));
  try {
    const file = join(folder, "snapshot.json");
    writeFileSync(file, JSON.stringify(snapshotOf(read)));
    const checked = cli(["notion", "check", "--input", file]);
    if (!checked.json?.ok) throw new Error(`brain notion check: ${JSON.stringify(checked.json?.error ?? checked.stderr?.slice(-300) ?? "no reply")}`);
    const { binding, binding_changed: changed } = checked.json.data;
    if (!changed) return { binding, committed: false };
    const set = cli(["config", "set", "notion.properties", JSON.stringify(binding)]);
    if (!set.json?.ok) throw new Error(`brain config set notion.properties: ${JSON.stringify(set.json?.error ?? set.stderr?.slice(-300) ?? "no reply")}`);
    git(["add", "brain.json"]);
    git(["commit", "-q", "-m", BINDING_COMMIT]);
    return { binding, committed: true };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
