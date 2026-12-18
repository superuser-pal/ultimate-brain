import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const EDITED = { person: 20, org: 10 };
export const NEW_PEOPLE = [
  { id: "per-zzzzzzz1", title: "Trial Contact Aster", summary: "Met at the trial's made-up workshop." },
  { id: "per-zzzzzzz2", title: "Trial Contact Birch", summary: "Sends the trial's made-up invoices." },
];
export const SUFFIX = " Updated by the trial.";
export const YOUR_EDIT = "Changed in Notion by you during the trial.";

const field = (text, name) => new RegExp(`^${name}: (.*)$`, "m").exec(text)?.[1] ?? null;
const unquote = (v) => (v?.startsWith('"') ? JSON.parse(v) : v);

function notes(brain, folder) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith(".md")) out.push(p);
    }
  };
  walk(join(brain, folder));
  return out;
}

export function chooseEdits(brain) {
  const chosen = [];
  for (const [type, folder] of [["person", "knowledge/people"], ["org", "knowledge/orgs"]]) {
    const candidates = notes(brain, folder).map((path) => ({ path, text: readFileSync(path, "utf8") }))
      .filter(({ text }) => field(text, "type") === type && field(text, "notion") && field(text, "summary") && field(text, "lifecycle") !== "archived" && !/^restricted:/m.test(text) && !/restricted: true/.test(text))
      .sort((a, b) => field(a.text, "id").localeCompare(field(b.text, "id")));
    for (const { path, text } of candidates.slice(0, EDITED[type])) {
      const summary = unquote(field(text, "summary"));
      chosen.push({ id: field(text, "id"), type, path, page: field(text, "notion"), from: summary, to: `${summary}${SUFFIX}` });
    }
  }
  return chosen;
}

export function applyEdits({ brain, cli, git }) {
  const updates = chooseEdits(brain);
  for (const u of updates) {
    const text = readFileSync(u.path, "utf8");
    writeFileSync(u.path, text.replace(/^summary: .*$/m, `summary: ${JSON.stringify(u.to)}`));
  }
  const made = cli(["note", "new", "--input", "-"], JSON.stringify({ notes: NEW_PEOPLE.map((p) => ({ id: p.id, type: "person", title: p.title, frontmatter: { summary: p.summary }, body: `${p.summary}\n` })) }));
  if (!made.json?.ok) throw new Error(`brain note new: ${JSON.stringify(made.json?.error ?? made.stderr)}`);
  const created = made.json.data.created.map((n, i) => ({ id: n.id, title: NEW_PEOPLE[i].title, summary: NEW_PEOPLE[i].summary }));
  for (const args of [["index"], ["views"]]) cli(args);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: the trial's edits (CC-529)"]);
  return { updates: updates.map(({ path, ...u }) => u), created, yours: updates[0] };
}

export function expectedChanges(edits) {
  const yours = edits.yours?.id;
  return {
    updates: edits.updates.filter((u) => u.id !== yours).map((u) => ({ id: u.id, page: u.page.replace(/-/g, ""), properties: { Summary: u.to } })),
    creates: edits.created.map((c) => ({ id: c.id, properties: { Name: c.title, Summary: c.summary, "Brain ID": c.id } })),
    yours: yours ? { id: yours, page: edits.yours.page.replace(/-/g, ""), Summary: YOUR_EDIT } : null,
  };
}
