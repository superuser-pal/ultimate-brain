import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const front = (text, key) => new RegExp(`^${key}: ?(.*)$`, "m").exec(text.split("\n---")[0] ?? "")?.[1]?.trim().replace(/^["']|["']$/g, "") ?? null;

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

export function proposeMoves(brain, cli, now, count) {
  const areas = notesIn(brain, "areas").filter((n) => front(n.text, "type") === "area" && front(n.text, "lifecycle") !== "archived").map((n) => ({ id: front(n.text, "id"), title: front(n.text, "title") }));
  const projects = notesIn(brain, "projects").filter((n) => front(n.text, "type") === "project" && areas.some((area) => area.id === front(n.text, "area"))).slice(0, count);
  if (projects.length < count || areas.length < 2) return [{ error: `${projects.length} projects and ${areas.length} Areas to move between` }];
  const source = `agent:brain-weekly-review/${now.replace(/[-:]/g, "")}`;
  return projects.map((project) => {
    const [target, title] = [front(project.text, "id"), front(project.text, "title")];
    const from = areas.find((area) => area.id === front(project.text, "area"));
    const to = areas.find((area) => area.id !== from.id);
    const created = cli(["proposal", "new", "--input", "-"], JSON.stringify({ proposals: [{ kind: "set_field", title: `Move ${title}`, target, field: "area", after: to.id, why: "The weekly tick scenario moves it (synthetic).", source, passages: [source] }] }));
    const proposal = created.json?.data?.created?.[0]?.id;
    return proposal === undefined ? { error: `proposal new: ${created.json?.error?.message ?? created.stderr?.slice(0, 200)}` } : { proposal, target, title, after: to.id, from: from.title, to: to.title };
  });
}

export function seedTickedRow(brain, cli, now) {
  const statePath = join(brain, "_weekly", "state.json");
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  const [week, entry] = Object.entries(state.weeks).sort(([a], [b]) => (a < b ? 1 : -1))[0];
  const report = readFileSync(join(brain, entry.path), "utf8");
  const page = front(report, "notion");
  if (page === null) return { error: "the week's report has no page" };
  const moved = proposeMoves(brain, cli, now, 1)[0];
  if (moved.error !== undefined) return moved;
  const { proposal, target, after } = moved;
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
