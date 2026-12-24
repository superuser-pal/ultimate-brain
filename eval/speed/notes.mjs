import { createHash } from "node:crypto";

import { passageHash, placeholderPageId, sha, slug, yaml } from "../memory-0.12/make-brain.mjs";

const SEED = 0x9e3779b9;
const REAL = "budget launch hosting invoice contract client project meeting decision price website migration newsletter design schedule booking backup storage pilot offer review delivery support release payment presupuesto lanzamiento cliente contrato reunión decisión factura entrega migración diseño precio proveedor calendario equipo revisión oferta".split(" ");
const START = "ba be bi bo ca ce co da de di do fa fe fo ga ge go la le li lo ma me mi mo na ne no pa pe pi po ra re ri ro sa se si so ta te ti to va ve vi tra pre pro con des in".split(" ");
const END = "ción miento dad ar er ir ado ido ing tion ment ness able al ic ous or er s ly ía ón a o e".split(" ");
const GLUE = "the of and to in a is for on with that de la que el en y los se por un con".split(" ");
const SHARES = { source: 0.42, meeting: 0.16, decision: 0.14, reference: 0.08, question: 0.06, person: 0.05, memory: 0.03, view: 0.02, org: 0.015, proposal: 0.012 };
const PREFIX = { source: "src", meeting: "mtg", decision: "dec", reference: "ref", question: "que", person: "per", memory: "mem", view: "vw", org: "org", proposal: "prp", area: "area", goal: "gol", project: "prj" };
const ID_LETTERS = "0123456789abcdefghjkmnpqrstvwxyz";
export const FEWEST_NOTES = 600;

function dice() {
  let state = SEED;
  const roll = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const int = (below) => Math.floor(roll() * below);
  const pick = (list) => list[int(list.length)];
  const some = (list, most) => [...new Set(Array.from({ length: most }, () => pick(list)))];
  const normal = () => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());
  const size = (median, spread, most) => Math.round(Math.min(most, Math.max(60, median * Math.exp(spread * normal()))));
  const day = () => new Date(Date.UTC(2025, 0, 1) + int(720) * 86400000).toISOString().slice(0, 10);
  return { roll, int, pick, some, size, day };
}

function writer({ roll, int, pick }) {
  const made = new Set();
  while (made.size < 12000) made.add(`${pick(START)}${roll() < 0.7 ? pick(START) : ""}${roll() < 0.3 ? pick(START) : ""}${pick(END)}`);
  const invented = [...made];
  const vocabulary = [...invented.slice(0, 60), ...REAL, ...invented.slice(60)];
  const capital = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;
  const word = () => roll() < 0.4 ? pick(GLUE) : vocabulary[Math.min(vocabulary.length - 1, Math.floor(Math.exp(roll() * Math.log(vocabulary.length))) - 1)];
  const sentence = () => `${capital(Array.from({ length: 6 + int(14) }, word).join(" "))}${roll() < 0.15 ? ` ${int(90000)} EUR` : ""}.`;
  const title = () => capital(Array.from({ length: 3 + int(4) }, () => vocabulary[Math.floor(roll() * roll() * vocabulary.length)]).join(" "));
  const prose = (bytes) => {
    let text = "";
    while (Buffer.byteLength(text) < bytes) {
      const kind = roll();
      if (kind < 0.12) text += `## ${title()}\n\n`;
      else if (kind < 0.45) text += `${Array.from({ length: 2 + int(4) }, () => `- ${sentence()}`).join("\n")}\n\n`;
      else text += `${Array.from({ length: 1 + int(4) }, sentence).join(" ")}\n\n`;
    }
    return text;
  };
  return { sentence, title, prose };
}

const idOf = (prefix, n) => {
  const bytes = createHash("sha256").update(`speed:${prefix}:${n}`).digest();
  return `${prefix}-${Array.from({ length: 8 }, (_, i) => ID_LETTERS[bytes[i] % 32]).join("")}`;
};

function numbersFor(count) {
  const numbers = Object.fromEntries(Object.entries(SHARES).map(([type, share]) => [type, Math.round(count * share)]));
  numbers.area = Math.min(12, Math.max(4, Math.round(count / 400)));
  numbers.goal = Math.round(count * 0.002);
  numbers.project = count - Object.values(numbers).reduce((a, b) => a + b, 0);
  return numbers;
}

export function speedNotes(count) {
  if (!Number.isInteger(count) || count < FEWEST_NOTES) throw new Error(`the speed brain needs a whole number of notes, ${FEWEST_NOTES} or more`);
  const random = dice();
  const { roll, int, pick, some, size, day } = random;
  const { sentence, title, prose } = writer(random);
  const numbers = numbersFor(count);
  const ids = Object.fromEntries(Object.entries(numbers).map(([type, n]) => [type, Array.from({ length: n }, (_, i) => idOf(PREFIX[type], i))]));
  const files = new Map();
  const paths = {};
  const suppressions = new Map();
  const extracts = [];

  const write = (path, attributes, body) => {
    files.set(path, `---\n${yaml(attributes)}\n---\n${body}`);
    paths[attributes.id] = path;
  };
  const each = (type, make) => ids[type].forEach((_, i) => make(i));
  const base = (type, i, extra) => {
    const created = day();
    return { id: ids[type][i], type, title: title(), summary: sentence(), created, updated: created, ...extra };
  };
  const lifecycle = () => roll() < 0.6 ? "reviewed" : "draft";
  const timeline = (field, source, value) => [
    { field, value: `${int(90000)} EUR`, from: "2025-03-01", learned: "2025-03-01", source, assessment: "superseded" },
    { field, value, from: "2025-09-01", learned: "2025-09-01", source, assessment: "accepted" },
  ];
  const named = (attributes, i) => `${slug(attributes.title)}-${i}`;

  each("area", (i) => {
    const a = base("area", i, { lifecycle: "reviewed" });
    write(`areas/${named(a, i)}.md`, a, prose(300));
  });
  each("goal", (i) => {
    const a = base("goal", i, { lifecycle: "reviewed", area: pick(ids.area) });
    write(`goals/${named(a, i)}.md`, a, prose(300));
  });
  each("org", (i) => {
    const a = base("org", i, { lifecycle: "reviewed", aliases: [title()] });
    write(`knowledge/orgs/${named(a, i)}.md`, a, prose(200));
  });
  each("project", (i) => {
    const source = pick(ids.meeting);
    const entries = ["launch_date", "budget"].flatMap((field) => timeline(field, source, ""));
    const facts = {};
    for (const entry of entries) if (entry.assessment === "accepted") facts[entry.field] = entry.value = `${int(90000)} EUR`;
    const a = base("project", i, {
      lifecycle: "reviewed", area: pick(ids.area), client: pick(ids.org), people: some(ids.person, 3), sources: some(ids.meeting, 3), facts, timeline: entries,
      notion: placeholderPageId(`prj${i}`), last_synced: "2026-10-01T10:00:00Z", notion_fields: { as_of: "2026-10-01T10:00:00Z", status: "Active" },
    });
    write(`${i % 3 === 0 ? "archive" : "projects"}/${named(a, i)}/project.md`, a, prose(size(900, 0.6, 6000)));
  });
  each("person", (i) => {
    const entries = timeline("role", pick(ids.meeting), "Product manager");
    const a = base("person", i, { lifecycle: lifecycle(), aliases: [title()], org: pick(ids.org), projects: some(ids.project, 2), sources: some(ids.meeting, 2), facts: { role: "Product manager" }, timeline: entries });
    write(`knowledge/people/${named(a, i)}.md`, a, prose(250));
  });
  each("source", (i) => {
    const page = placeholderPageId(`src${i}`);
    const captured = day();
    const common = { kind: "document", area: pick(ids.area), projects: some(ids.project, 1), captured: `${captured}T10:00:00Z` };
    if (i % 7 !== 0) {
      const body = prose(size(2600, 1.0, 80000));
      const isFile = i % 3 === 0;
      const a = base("source", i, { ...common, source_key: isFile ? `file:sha256:${sha(page)}` : `notion:${page}`, content_hash: `sha256:${sha(body)}` });
      write(`sources/${isFile ? "files" : "notion"}/${captured}-${named(a, i)}.md`, a, body);
      return;
    }
    const paragraphs = Array.from({ length: Math.max(6, size(22, 0.5, 90)) }, () => `${sentence()} ${sentence()}`);
    const body = paragraphs.map((text, n) => `<!-- passage ¶${n + 1} item s1.i${n + 1} -->\n${text}\n`).join("\n");
    const transcript = sha(paragraphs.join("\n\n"));
    const passages = paragraphs.map((text, n) => ({ n: n + 1, hash: passageHash(text), items: [`s1.i${n + 1}`] }));
    const a = base("source", i, {
      ...common, kind: "minutes", source_key: `notion:${page}`, content_hash: `sha256:${sha(body)}`, extract: true, extract_of: page, extract_version: 1, transcript_hash: transcript,
      selection: [{ id: "s1", effective: "use", explicit: null }, ...paragraphs.map((_, n) => ({ id: `s1.i${n + 1}`, effective: "use", explicit: null }))], passages,
    });
    extracts.push({ id: a.id, passages });
    write(`sources/notion/${captured}-${named(a, i)}.md`, a, body);
    if (i % 1400 === 0) suppressions.set(`_suppressions/${page}.json`, { input: page, records: [{ version: 2, passages: [{ extract_of: page, transcript_hash: transcript, n: 2 }], full_copies: [], status: "active" }] });
  });
  each("meeting", (i) => {
    const a = base("meeting", i, { lifecycle: lifecycle(), attendees: some(ids.person, 4), area: pick(ids.area), projects: some(ids.project, 1), source: pick(ids.source), decisions: some(ids.decision, 2), questions: some(ids.question, 1), notion: placeholderPageId(`mtg${i}`) });
    Object.assign(a, { date: a.created, sources: [a.source] });
    write(`knowledge/meetings/${a.date}-${named(a, i)}.md`, a, `## Summary\n${prose(size(1200, 0.6, 9000))}`);
  });
  each("decision", (i) => {
    const extract = pick(extracts);
    const passage = pick(extract.passages);
    const mark = `^[${extract.id}#¶${passage.n}:${passage.hash}]`;
    const quotes = i % 3 === 0;
    const relation = i % 10 === 0 && i > 0 ? { type: "supersedes", target: ids.decision[i - 1] } : i % 10 === 9 && i + 1 < numbers.decision ? { type: "superseded_by", target: ids.decision[i + 1] } : undefined;
    const a = base("decision", i, { lifecycle: lifecycle(), assessment: "accepted", decided_in: pick(ids.meeting), deciders: some(ids.person, 1), projects: some(ids.project, 1), sources: quotes ? [extract.id] : [pick(ids.meeting)], ...(relation === undefined ? {} : { relations: [relation] }) });
    a.date = a.created;
    const body = quotes ? `## Decision\n${sentence()} ${mark}\n\n## Context\n${sentence()} ${mark}\n` : `## Decision\n${prose(250)}## Context\n${prose(size(350, 0.5, 2000))}`;
    write(`knowledge/decisions/${a.date}-${named(a, i)}.md`, a, body);
  });
  each("question", (i) => {
    const a = base("question", i, { lifecycle: "draft", kind: "question", raised_in: pick(ids.meeting), projects: some(ids.project, 1), sources: [pick(ids.meeting)] });
    write(`knowledge/questions/${named(a, i)}.md`, a, prose(150));
  });
  each("reference", (i) => {
    const a = base("reference", i, { lifecycle: lifecycle(), origin: i % 2 ? "part" : "learned", tags: some(REAL, 3), area: pick(ids.area), projects: some(ids.project, 1), sources: [pick(ids.source)] });
    write(`knowledge/references/${named(a, i)}.md`, a, prose(size(1800, 0.8, 20000)));
  });
  each("memory", (i) => {
    const scope = i % 5 === 0 ? "general" : i % 5 < 4 ? "project" : "area";
    const reach = scope === "project" ? { projects: some(ids.project, 1) } : scope === "area" ? { areas: some(ids.area, 1) } : {};
    const a = base("memory", i, { lifecycle: i % 6 === 5 ? "draft" : "reviewed", scope, ...reach, confidence: "verified", origin: "brain", sources: ["agent:claude-code/2026-10-04-session"] });
    write(`memories/${named(a, i)}.md`, a, prose(200));
  });
  each("view", (i) => {
    const from = some(ids.decision, 6);
    const { summary: _, ...a } = base("view", i, { view_kind: "report", generated_from: from, generated_at: "2026-10-01T10:00:00Z", question: sentence(), projects: some(ids.project, 1) });
    write(`reports/2026-10-01-${named(a, i)}.md`, a, `## Decisions in force\n${from.map((id) => `- [${title()}](../${paths[id]})`).join("\n")}\n\n${prose(1800)}`);
  });
  each("proposal", (i) => {
    const target = pick(ids.project);
    const { summary: _, ...a } = base("proposal", i, { kind: "update_fact", target, field: "budget", before: "10 EUR", after: "20 EUR", why: sentence(), source: pick(ids.meeting), status: i % 4 === 0 ? "pending" : "applied" });
    write(`_proposals/2026-10-01-${named(a, i)}.md`, a, "");
  });
  return { files, suppressions, numbers, asked: { project: ids.project[1], area: ids.area[0] } };
}
