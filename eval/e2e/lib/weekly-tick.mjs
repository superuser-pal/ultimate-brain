import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const front = (text, key) => new RegExp(`^${key}: ?(.*)$`, "m").exec(text.split("\n---")[0] ?? "")?.[1]?.trim().replace(/^["']|["']$/g, "") ?? null;

function notesIn(brain, folder) {
  const out = [];
  const walk = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".md")) out.push({ path, text: readFileSync(path, "utf8") });
    }
  };
  walk(join(brain, folder));
  return out;
}

export function seedTickedRow(brain, cli, now) {
  const statePath = join(brain, "_weekly", "state.json");
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  const [week, entry] = Object.entries(state.weeks).sort(([a], [b]) => (a < b ? 1 : -1))[0];
  const report = readFileSync(join(brain, entry.path), "utf8");
  const page = front(report, "notion");
  const areas = notesIn(brain, "areas").filter((n) => front(n.text, "type") === "area" && front(n.text, "lifecycle") !== "archived").map((n) => front(n.text, "id"));
  const project = notesIn(brain, "projects").find((n) => front(n.text, "type") === "project" && areas.some((id) => id !== front(n.text, "area")));
  if (project === undefined || page === null) return { error: `no project to move or the week's report has no page (${page === null ? "page" : "project"})` };
  const target = front(project.text, "id");
  const after = areas.find((id) => id !== front(project.text, "area"));
  const source = `agent:brain-weekly-review/${now.replace(/[-:]/g, "")}`;
  const created = cli(["proposal", "new", "--input", "-"], JSON.stringify({ proposals: [{ kind: "set_field", title: `Move ${front(project.text, "title")}`, target, field: "area", after, why: "The weekly tick scenario moves it (synthetic).", source, passages: [source] }] }));
  const proposal = created.json?.data?.created?.[0]?.id;
  if (proposal === undefined) return { error: `proposal new: ${created.json?.error?.message ?? created.stderr?.slice(0, 200)}` };
  const label = `C${Object.keys(entry.row ?? {}).filter((key) => key.startsWith("C")).length + 1}`;
  entry.row = { ...(entry.row ?? {}), [label]: { proposal, base: [] } };
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
  return { week, page, label, proposal, target, after };
}

export function tickChecks(check, seeded, cli, readProject) {
  if (seeded.error !== undefined) return [check("a Weekly row with a saved item map is seeded", false, seeded.error)];
  const r = cli(["cleanup", "ticks", "--attended", "--input", "-"], JSON.stringify({ week: seeded.week, page: seeded.page, read_at: new Date().toISOString().replace(/\.\d+Z$/, "Z"), items: [{ label: seeded.label, ticked: true, note: "" }] }));
  const result = r.json?.data?.results?.find((entry) => entry.label === seeded.label) ?? null;
  const moved = readProject(seeded.target);
  return [
    check("the ticked item is applied", result?.result === "applied", result === null ? r.json?.error?.code ?? "no answer" : `${result.result}${result.reason ? ` (${result.reason})` : ""}`),
    check("its change is written to the note", moved !== null && new RegExp(`^area: ${seeded.after}$`, "m").test(moved), moved === null ? "note not found" : front(moved, "area") ?? "no area"),
  ];
}

export function readNote(brain, id) {
  for (const folder of ["projects", "knowledge", "areas"]) {
    const found = notesIn(brain, folder).find((n) => front(n.text, "id") === id);
    if (found !== undefined) return found.text;
  }
  return null;
}
