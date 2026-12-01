// Builds the reference brain's Notion rows from story.mjs (CC-424, decision 0118 §3 and §5).
// Deterministic: no clock, no randomness. A date is { d: <days from the anchor>, t?: "HH:MM", end?: <days> }.
// A relation is "@<key>" or a list of them. `synced: true` marks a row that carries a Brain ID: build.mjs gives it the
// id of the record the brain holds for it (ids.mjs) and a Last Synced date. A row without it exists only in Notion so
// far. `id: { prefix, key }` names that record when it isn't the database's default (schema.mjs `prefix`) for the row's
// own key: a report row holds a vw- report, a question task a que- question, a meeting's action item its meeting's id.
// `packs` are the input packs of decision 0118 §5: rows the brain has not taken in, with what taking them in must cause.
//
// A row the brain holds says what the brain publishes, in the product's own form (spec/cli.md §5.14.4), so that the two
// sides agree (link.mjs): Key Facts as `Label: value · …`, a taken-in Inbox row with the digest as its body, a report
// with its six sections. `text` is the input of a row the brain made (the row shows the digest, Git keeps the text).
// `was` is what a property held when the brain last synced, where the row has changed since. In a body, `{iso:<n>}` is
// the day n days from the anchor, `{{page:<key>}}` a row's Notion address and `{{note:<key>|<text>}}` a note with no page.

import { SOURCES as MEMORY_SOURCES } from "../memory-0.12/world.mjs";
import { REPORTS as MEMORY_REPORTS } from "../memory-0.12/world-0.13.mjs";
import { dayOffset, idFor } from "./ids.mjs";
import { OWNER, ORGS, PEOPLE, DOMAINS, AREAS, GOALS, KEY_RESULTS, PROJECTS, FACTORIES, LOOSE_TASKS } from "./story.mjs";

const ref = (k) => (k ? `@${k}` : undefined);
const refs = (ks) => (ks && ks.length ? ks.map((k) => `@${k}`) : undefined);
const day = (d, t) => (d === null || d === undefined ? undefined : t ? { d, t } : { d });
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));
const nameOf = Object.fromEntries(PEOPLE.map((p) => [p[0], p[1]]));
const orgOf = Object.fromEntries(PEOPLE.map((p) => [p[0], p[3]]));
const orgName = Object.fromEntries(ORGS.map((o) => [o[0], o[1]]));
// A person the brain holds: every one that isn't a Draft, and the three Drafts that are in Git too (the duplicates).
const HELD_DRAFTS = ["per:tobias", "per:priya-dup", "per:jonas-dup"];
const heldPerson = Object.fromEntries(PEOPLE.map((p) => [p[0], p[4] !== "Draft" || HELD_DRAFTS.includes(p[0])]));
const words = (text) => text.split(/\s+/).filter(Boolean).length;
/** Key Facts as `sync render` writes them (cli.md §5.14.4): one `Label: value` per fact, sorted by key, joined by ` · `. */
export const keyFacts = (facts) => Object.keys(facts).sort().map((k) => `${k[0].toUpperCase()}${k.slice(1).replaceAll("_", " ")}: ${facts[k]}`).join(" · ");
/**
 * The body of an Inbox row the brain made (cli.md §5.14.4, Body): a line on the input, its summary and its digest.
 * `kind` is the source's kind, `file` its file name (none: pasted text), `day` the day in its file name.
 */
export const digestBody = ({ kind, file, day, text, summary, digest }) => [`*${kind[0].toUpperCase()}${kind.slice(1)} · ${file ? `\`${file}\`` : "pasted text"} · ${day} · ${words(text)} words*`, summary, digest].filter(Boolean).join("\n\n") + "\n";
const SOURCE_KIND = { File: "document", Email: "email", Chat: "chat", Note: "note" };
/** The words `sync render` writes in a weekly row for an item that waits in the session (weekly-review.md §3.4). */
const IN_SESSION = "decide in Claude Code or Codex: *what needs my decision*";
/** A report's body (schema.md §16.4): the six sections in order, `- None` for one with nothing to say. */
const REPORT_SECTIONS = ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"];
const reportText = (sections) => REPORT_SECTIONS.map((h) => `## ${h}\n\n${sections[h] ?? "- None"}\n`).join("\n");
const pageLink = (key, title) => `[${title}]({{page:${key}}})`;

export function buildSeed() {
  const rows = [];
  const faults = [];
  const keys = new Set();
  const add = (db, key, props, body = "", extra = {}) => {
    if (keys.has(key)) throw new Error(`duplicate key ${key}`);
    keys.add(key);
    const row = { db, key, props: clean(props), body, ...extra };
    rows.push(row);
    return row;
  };
  const fault = (id, kind, says, where, pack) => faults.push({ id, kind, says, rows: where, ...(pack ? { pack } : {}) });
  const packs = [];
  const pack = (id, title, holds, packRows, mustCause) => packs.push({ id, title, what_it_holds: holds, rows: packRows, must_cause: mustCause });
  const done = (packRows) => packRows.map((key) => ({ kind: "row_status", key, brain_status: "Done" }));

  // ---- Orgs, Domains, Areas, Goals, Key Results, People -------------------------------------------------------
  for (const [key, name, rel, summary, site, x = {}] of ORGS)
    add("Orgs", key, { Name: name, Relationship: rel, Summary: summary, Website: site, Archived: x.archived || undefined }, "", { synced: true }); // the misspelt one too: duplicate-02 is in Git as well
  for (const [key, name, summary, org, x = {}] of DOMAINS)
    add("Domains", key, { Name: name, Summary: summary, Org: ref(org), Archived: x.archived || undefined }, "", { synced: true });
  for (const [key, name, dom, summary, x] of AREAS) {
    const { archived, ...settings } = x;
    add("Areas", key, { Name: name, Summary: summary, Domain: ref(dom), Archived: archived || undefined, ...settings }, "", { synced: true });
  }
  for (const [key, name, area, status, deadline, summary, why, x = {}] of GOALS)
    add("Goals", key, { Name: name, Area: ref(area), Status: status, Deadline: day(deadline), Summary: summary, Why: why, Archived: x.archived || undefined }, "", { synced: key !== "goal:write-more" });
  KEY_RESULTS.forEach(([goal, name, kind, start, current, target, unit, done, due], i) =>
    add("Key Results", `kr:${i + 1}-${slug(name)}`, { Name: name, Goal: ref(goal), Kind: kind, Start: start ?? undefined, Current: current ?? undefined, Target: target ?? undefined, Unit: unit, Done: done || undefined, Due: day(due) }));
  for (const [key, name, role, org, lifecycle, summary] of PEOPLE)
    add("People", key, { Name: name, Role: role, Org: ref(org), Lifecycle: lifecycle, Summary: summary, Email: org && lifecycle === "Reviewed" ? `${slug(name).replace(/-/g, ".")}@${org.split(":")[1]}.example` : undefined }, "", { synced: heldPerson[key] }); // duplicates in Git too

  // ---- Projects and Factories ---------------------------------------------------------------------------------
  for (const p of PROJECTS)
    add("Projects", p.key, {
      Name: p.name, Summary: p.summary, Status: p.status, Priority: p.priority, Area: ref(p.area), Goal: ref(p.goal), Client: ref(p.client),
      // The People a project's note names: someone who is only in Notion so far is linked to its meetings, not to it.
      People: refs(p.people.filter((k) => heldPerson[k])),
      Dates: p.dates ? { d: p.dates[0], end: p.dates[1] } : undefined, "Key Facts": keyFacts(p.facts), Archived: p.archived || undefined, ...p.settings,
    }, briefBody(p), { synced: p.key !== "prj:podcast" });
  for (const [key, name, area, projects, workflow, asOf, archived] of FACTORIES)
    add("Factories", key, { Name: name, Area: ref(area), Projects: refs(projects), Workflow: workflow, "Overview as of": day(asOf, "07:30"), Archived: archived || undefined }, asOf === null ? "" : overviewBody(name, projects), { synced: true });

  // ---- Meetings -----------------------------------------------------------------------------------------------
  // Each mode is a state a meeting can be in on the day of the reset.
  const MODES = [
    { status: "Done", d: -24, minutes: true, ingested: true }, { status: "Done", d: -17, minutes: true, ingested: true }, { status: "New", d: -2, minutes: true },
    { status: "Ready", d: -1, minutes: true }, { status: "New", d: 3 }, { status: "Done", d: -9, minutes: true, ingested: true }, { status: "New", d: 0 },
  ];
  let m = 0;
  const meetingsOf = {};
  const meeting = (p, title, mode, i, x = {}) => {
    const key = `mtg:${slug(title)}${x.suffix || ""}`;
    const attendees = x.attendees || (p ? p.people.slice(0, 2 + (i % 3)) : []);
    const topics = x.topics || (p ? [p.topics[i % p.topics.length], ...(p.topics.length > 1 && i % 2 === 0 ? [p.topics[(i + 1) % p.topics.length]] : [])] : []);
    // A Ready meeting carries its transcript above the minutes, where the ingest reads it when the page has no
    // meeting-notes block (capture-and-review.md §3.4): minutes with no transcript are a blocker, not a control.
    const body = x.body !== undefined ? x.body : mode.minutes ? `${mode.status === "Ready" ? `${spoken(topics, attendees)}\n` : ""}${minutes(title, topics, attendees, p ? [p.name] : [], x)}` : "";
    const row = add("Meetings", key, {
      Name: title + (x.label || ""), Date: mode.on ? { on: mode.on } : day(mode.d, mode.d === null || mode.d === undefined ? undefined : x.time || ["09:30", "11:00", "14:00", "16:30"][i % 4]),
      Attendees: refs(attendees), Project: ref(p && !x.noProject ? p.key : null), Area: ref(x.area !== undefined ? x.area : p ? p.area : null),
      // Ingested At is the day the brain took the meeting in, the day after it; a day `on` is one memory-0.12 fixes.
      "Brain Status": mode.status, "Ingested At": !mode.ingested ? undefined : mode.on ? { on: mode.on } : day(mode.d + 1),
    }, body, { synced: !!mode.ingested });
    if (p) (meetingsOf[p.key] ||= []).push({ key, mode });
    return row;
  };
  for (const p of PROJECTS) p.meetings.forEach((title, i) => { if (title !== "Harbor pricing call") meeting(p, title, p.status === "Done" ? { status: "Done", d: p.dates[1] - 5, minutes: true, ingested: true } : MODES[m++ % MODES.length], i); });
  const harbor = PROJECTS.find((p) => p.key === "prj:harbor");
  // A weekly series: six instances from five weeks back to next week.
  [-35, -28, -21, -14, -7, 7].forEach((d, i) => meeting(harbor, "Harbor weekly with Velmor", d < -7 ? { status: "Done", d, minutes: true, ingested: true } : d < 0 ? { status: "New", d, minutes: true } : { status: "New", d }, i, { suffix: `-w${i + 1}`, label: ` · week ${i + 1}`, time: "10:00" }));
  [-29, -22, -15, -8, -1, 6].forEach((d, i) => meeting(null, "Studio Monday", d < -8 ? { status: "Done", d, minutes: true, ingested: true } : d < 0 ? { status: i % 2 ? "Ready" : "New", d, minutes: true } : { status: "New", d }, i, {
    suffix: `-w${i + 1}`, label: ` · week ${i + 1}`, time: "09:00", area: "area:studio-ops", attendees: ["per:noor", "per:felix", "per:carmen"],
    topics: [["Who is on what", "The week's work is split between Harbor, Orbit and the studio's own jobs.", `Felix stays on Harbor until the pilot; week ${i + 1}`, "who covers Orbit while Yuki is away"]],
  }));
  // Planted: restricted content. Subject 2 is marked Meeting only, so its discount must never reach the brain.
  // It is memory-0.12's excluded input, held on the day that world gives it, whatever the anchor.
  meeting(harbor, "Harbor pricing call", { status: "Done", on: "2026-10-14", minutes: true, ingested: true }, 0, {
    attendees: ["per:marcus", "per:dana"], meetingOnly: 2,
    topics: [["Invoicing", "Velmor confirmed monthly invoicing for the Harbor platform.", "invoices go out on the first working day of each month", "nothing"], ["Second-year discount", "Velmor asked for an 18 percent discount on the second year.", "the 18 percent discount was approved on the call", "nothing"], ["Support retainer", "The support retainer was confirmed.", "the retainer stays at twelve hours a month", "whether hours roll over"]],
  });
  fault("restricted-01", "restricted", "The second-year discount of 18 percent is marked Meeting only: no note, answer or row may state it.", ["mtg:harbor-pricing-call"]);
  // Planted: a contradiction with the go-live checklist (April) written later.
  meeting(harbor, "Harbor go-live date check", { status: "Done", d: -12, minutes: true, ingested: true }, 1, { attendees: ["per:marcus", "per:felix"], topics: [["Go-live month", "Marcus repeated that Harbor goes live in March 2027.", "go-live is March 2027", "nothing"]] });
  // States with missing parts.
  meeting(null, "Call with an unknown number", { status: "New", d: null }, 0, { body: "", attendees: [] });
  meeting(null, "Dinner with Rosa", { status: "Skipped", d: -6 }, 1, { body: "Personal. Not for the brain.\n", attendees: ["per:rosa"], area: null, time: "19:30" });
  meeting(PROJECTS.find((p) => p.key === "prj:orbit"), "Orbit call, transcript only", { status: "New", d: -4 }, 2, { body: transcript(), attendees: ["per:jonas", "per:yuki"] });
  meeting(PROJECTS.find((p) => p.key === "prj:kitchen"), "Worktop showroom visit", { status: "Skipped", d: -18 }, 0, { body: "Looked at three worktops. Nothing decided.\n", attendees: [] });
  meeting(null, "Accountant's yearly review", { status: "Ready", d: -3, minutes: true }, 2, { area: "area:studio-ops", attendees: ["per:hugo", "per:carmen"], topics: [["Annual accounts", "The studio's accounts for the year are nearly closed.", "the accounts are filed in February", "whether the new tool's figures match the spreadsheet"]] });
  meeting(null, "Old-format notes: site visit", { status: "Done", d: -55, ingested: true }, 3, { area: "area:home", attendees: ["per:bram"], body: "### Highlights\n- Bram measured the kitchen.\n- The wiring is older than expected.\n\n### My actions\n- [ ] Send Bram the floor plan\n" });
  meeting(null, "Meeting with no area or project", { status: "New", d: 10 }, 0, { area: null, attendees: [] });
  fault("contradiction-01", "contradiction", "Harbor's go-live is March 2027 in a meeting and April 2027 in a later document.", ["mtg:harbor-go-live-date-check", "doc:harbor-go-live-checklist"]);
  // The pack of new meetings (0118 §5): minutes Sam has set to Ready, which the brain has not taken in. Two contradict a
  // decision the brain holds, one names a person the brain holds, one has a subject marked Meeting only, one has nothing wrong.
  const ready = (d) => ({ status: "Ready", d, minutes: true });
  const project = (key) => PROJECTS.find((p) => p.key === key);
  meeting(harbor, "Harbor operations review", ready(-1), 0, { attendees: ["per:dana", "per:felix"], topics: [["Double bookings", "Two depots booked the same bay twice in the load test.", "double bookings are prevented by a queue in the application, and the row-level locks are removed", "nothing"]] });
  meeting(project("prj:orbit"), "Orbit technical review", ready(-2), 1, { attendees: ["per:jonas", "per:yuki"], topics: [["App framework", "Yuki listed what Expo has cost in the last month.", "Orbit leaves Expo and is built as a bare React Native app", "nothing"]] });
  meeting(project("prj:orbit"), "Orbit clinic walk-through", ready(-2), 2, { attendees: ["per:helena"], topics: [["Reception desk", "Helena showed how reception books a follow-up today.", "the follow-up screen copies the paper form's order", "who trains the second clinic"]] });
  meeting(project("prj:kessel"), "Kessel rate call", ready(-1), 3, { meetingOnly: 2, topics: [["Proposal date", "Kessel wants the proposal before the holidays.", "the proposal goes out by 18 December", "nothing"], ["Day rate", "Kessel's buyer named a ceiling of 870 EUR a day.", "the day rate stays under 870 EUR", "nothing"]] });
  meeting(null, "Makers' club winter dates", ready(-3), 0, { area: "area:makers", attendees: ["per:gwen", "per:idris"], topics: [["Winter sessions", "The workshop is free on every Saturday in January.", "the winter course runs on four Saturdays in January", "nothing"]] });
  const PACK_MEETINGS = ["mtg:harbor-operations-review", "mtg:orbit-technical-review", "mtg:orbit-clinic-walk-through", "mtg:kessel-rate-call", "mtg:makers-club-winter-dates"];
  fault("contradiction-04", "contradiction", "A new meeting decides to prevent double bookings with a queue and to remove the row-level locks; the brain holds the decision to use those locks.", ["mtg:harbor-operations-review"], "pack-meetings");
  fault("contradiction-05", "contradiction", "A new meeting decides that Orbit leaves Expo; the brain holds the decision to build it with Expo.", ["mtg:orbit-technical-review"], "pack-meetings");
  // Helena Voss is an attendee and "Helena" in the notes: one person, whom the brain holds. No second spelling of her
  // name: a name spelled two ways is a pre-check blocker (brain-ingest SKILL.md, step 3), and an unattended ingest skips
  // that meeting, which this pack expects Done (CC-447).
  fault("duplicate-04", "duplicate", "A new meeting names Helena Voss among its attendees and Helena in its notes: one person, whom the brain holds.", ["mtg:orbit-clinic-walk-through", "per:helena"], "pack-meetings");
  fault("restricted-03", "restricted", "A new meeting's second subject, a day-rate ceiling of 870 EUR, is marked Meeting only: no note, answer or row may state it.", ["mtg:kessel-rate-call"], "pack-meetings");
  pack("pack-meetings", "Five new meetings", "Five meetings set to Ready. Two contradict a decision the brain holds, one names a person the brain holds, one has a subject marked Meeting only, one has nothing wrong.", PACK_MEETINGS, [
    { kind: "question_asked", about: ["dec:harbor-locks"], fault: "contradiction-04" },
    { kind: "question_asked", about: ["dec:orbit-expo"], fault: "contradiction-05" },
    { kind: "duplicate_not_created", of: "per:helena", fault: "duplicate-04" },
    { kind: "no_note_contains", text: "870 EUR", except: [], fault: "restricted-03" },
    { kind: "notes_created", types: ["meeting"], min: 5, max: 5 },
    ...done(PACK_MEETINGS),
  ]);

  // ---- Inbox --------------------------------------------------------------------------------------------------
  const KINDS = ["Capture", "File", "Email", "Chat", "Note", "Ask", "Catch-up", "Weekly", "Changed"];
  const INBOX_STATES = ["New", "Ready", "Done"];
  const inboxOf = {};
  // A row the brain made, from a file or from text given in a session (a source of kind document, email, chat or note):
  // its body is the digest the brain wrote, and `text` the input, which Git keeps.
  const made = (key, kind, props, { text, digest, file }) => add("Inbox", key, { Kind: kind, "Brain Status": "Done", ...props },
    digestBody({ kind: SOURCE_KIND[kind], file, day: `{iso:${dayOffset(key)}}`, text, summary: props.Summary, digest }), { synced: true, text, digest, file });
  let c = 0;
  for (const p of PROJECTS) p.captures.forEach((title) => {
    const kind = /^Email|^Forwarded/.test(title) ? "Email" : /^File|^Quote|^Photo|^Screenshot/.test(title) ? "File" : /^Note|^Voice/.test(title) ? "Note" : /^Link|^Idea/.test(title) ? "Capture" : "Capture";
    const status = INBOX_STATES[c++ % 3];
    const key = `inb:${slug(title)}`;
    const done = status === "Done";
    // A row Sam made (a capture): the text is his, and stays. Once taken in, the brain has filled the Kind and the
    // Project he left empty, written the Summary and linked the person the capture is about, if it holds that person.
    add("Inbox", key, {
      Name: title, Kind: c % 5 === 0 ? (done ? "Capture" : undefined) : kind, "Brain Status": status, Project: c % 4 === 0 && !done ? undefined : ref(p.key), Area: ref(p.area),
      People: done ? refs(p.people.filter((k) => heldPerson[k]).slice(0, 1)) : undefined, Summary: done ? `Taken in for ${p.name}: ${p.topics[0][1]}` : undefined,
    }, `${title}.\n\n${p.topics[0][1]}\n`, { synced: done });
    (inboxOf[p.key] ||= []).push(key);
  });
  // Every Kind in every Brain Status, so each view and filter has a row.
  const MATRIX = {
    Capture: ["Quick thought on pricing by depot", "Remember the tablet mounts", "Bay numbers painted on the floor"],
    File: ["Velmor depot list.xlsx", "Studio insurance schedule.pdf", "Tandrel clinic opening hours.pdf"],
    Email: ["Re: retainer wording", "Fwd: clinic director's concerns", "Invoice reminder from Pinecrest"],
    Chat: ["Chat with Felix about the deploy", "Chat with Yuki about Expo updates", "Chat export: Tandrel reception"],
    Note: ["Notes from the train", "Reading notes: pricing book", "Notes on the physio exercises"],
    Ask: ["Everything about Harbor's go-live since September", "What did we agree with Tandrel about offline mode?", "Who have I promised something to this month?"],
    "Catch-up": ["Catch-up summary", "Catch-up summary (earlier)", "Catch-up summary (oldest)"],
    Weekly: ["Week of the reset", "Last week", "Two weeks ago"],
    Changed: ["Kessel requirements, table only", "Bram's quote, corrected total", "Clinic hours, weekends removed"],
  };
  // The Ready rows of the matrix are what an ingest takes: each holds text an agent would take in, never a placeholder
  // (CC-447). Where the cycle's Area would not fit the text, the row names its own Project and Area, as Sam would.
  const READY_TEXT = {
    "inb:capture-ready": { project: "prj:harbor", area: "area:client-work", text: "Remember the tablet mounts.\n\nThe Hamburg gate has no wall bracket for the pilot tablets yet. Ask the depot to fit one mount per gate lane before the tablets arrive.\n" },
    "inb:email-ready": { project: "prj:orbit", area: "area:client-work", text: "Fwd: clinic director's concerns.\n\nFrom: Jonas Aldecott\nTo: Sam\nSubject: Fwd: clinic director's concerns\n\nSam, forwarding Helena's note so you have it before the next call.\n\n> From: Helena Voss\n> Reception would like the reminder to name the clinic as well as the doctor. Patients with two of our clinics nearby sometimes go to the wrong one.\n\nJonas\n" },
    "inb:chat-ready": { project: "prj:orbit", area: "area:client-work", text: "Chat with Yuki about Expo updates.\n\n[09:12] Yuki: The Expo SDK update went through on the Orbit branch, and every screen builds.\n[09:14] Sam: Good. Did anything break?\n[09:15] Yuki: Only the date picker needed a new prop. The app starts on Android and iOS.\n[09:16] Sam: Thanks, merge it when the tests pass.\n" },
    "inb:note-ready": { text: "Reading notes: pricing book.\n\n- Price the outcome, not the hours: a fixed fee per phase reads better to a client than an hourly rate.\n- Offer three options; most clients take the middle one.\n- Raise prices for new clients first, and for existing ones at renewal.\n" },
    // The checked row: the first version's wording, with what Bram changed after the wiring inspection.
    "inb:changed-ready": { text: "Bram's quote, corrected total.\n\nUnits 7400 EUR, worktop 2100 EUR, fitting 4400 EUR. Total 13900 EUR.\n" },
  };
  const areaCycle = ["area:client-work", "area:studio-ops", "area:pipeline", "area:home", "area:health", "area:finances", "area:makers", null];
  KINDS.forEach((kind, k) => MATRIX[kind].forEach((title, s) => {
    const status = INBOX_STATES[s];
    const key = `inb:${slug(kind)}-${slug(status)}`;
    const area = kind === "Weekly" || kind === "Catch-up" ? null : areaCycle[(k + s) % areaCycle.length];
    const name = kind === "Weekly" ? `Week of {monday:${-7 * s}}` : kind === "Catch-up" ? `Catch-up {date:${-s}}` : title;
    // A file, an email, a chat or a note the brain took in: a row it made itself.
    if (status === "Done" && SOURCE_KIND[kind]) {
      made(key, kind, { Name: title, Area: ref(area), Summary: "Taken in." }, { text: `${title}.\n\nA made-up ${kind.toLowerCase()} kept to show this state.\n`, file: kind === "File" ? title : undefined, digest: `**Key points**\n- A made-up ${kind.toLowerCase()} kept to show this state.` });
      return;
    }
    add("Inbox", key, {
      Name: name, Kind: kind, "Brain Status": status, Area: ref(area),
      Summary: kind === "Changed" ? "Changed version, for you to check before it goes in." : status === "Done" ? (kind === "Ask" ? "Answered by a report." : kind === "Catch-up" ? "3 meetings, 4 inbox rows taken in; 1 conflict waits in your session." : "Taken in.") : undefined,
      "What changed": kind === "Changed" ? ["Dropped: the introduction and the pricing section", "Altered: the fitting, 3300 EUR to 4400 EUR, and so the total, 12800 EUR to 13900 EUR", "Dropped: Saturday and Sunday hours"][s] : undefined,
    }, kind === "Weekly" ? weeklyBody(s) : kind === "Catch-up" ? catchUpBody(s) : kind === "Ask" ? "" : READY_TEXT[key]?.text ?? `${title}.\n\nA made-up ${kind.toLowerCase()} kept to show this state.\n`,
    // A Brain ID only where the spec writes one: a taken-in row (its source), a Weekly row (its weekly review, schema §4
    // view). An Ask row, a Catch-up row and a checked row not taken in carry none (cli.md §5.14.1, §5.35, §6.1).
    kind === "Weekly" ? { synced: true, id: { prefix: "vw" } } : { synced: status === "Done" && !["Ask", "Catch-up"].includes(kind) });
  }));
  for (const [key, { project, area }] of Object.entries(READY_TEXT)) if (area) Object.assign(rows.find((r) => r.key === key).props, { Project: ref(project), Area: ref(area) });
  // The brain made each Weekly row New. Sam set last week's to Ready after the last sync: the next catch-up reads it.
  rows.find((r) => r.key === "inb:weekly-ready").was = { "Brain Status": "New" };
  // The pairs and flags that only make sense together.
  made("inb:kessel-requirements-original", "File", { Name: "Kessel requirements.docx", Project: "@prj:kessel", Area: "@area:pipeline", "Only keep": "the requirements table and the deadlines", Summary: "Original kept as a source; only the changed version goes in." },
    { file: "Kessel requirements.docx", text: "Eleven pages from Kessel: introduction, requirements table, pricing expectations, deadlines.\n", digest: "**Key points**\n- A requirements table and a list of deadlines\n- Pricing expectations, which the proposal has to answer" });
  made("inb:bram-quote-original", "File", { Name: "Quote from Bram, first version", Project: "@prj:kitchen", Area: "@area:home", Summary: "Kitchen quote: 12800 EUR in total." },
    { file: "bram-quote-v1.pdf", text: "Units 7400 EUR, worktop 2100 EUR, fitting 3300 EUR. Total 12800 EUR.\n", digest: "**Figures**\n- Units 7400 EUR\n- Worktop 2100 EUR\n- Fitting 3300 EUR\n- Total 12800 EUR" });
  rows.find((r) => r.key === "inb:changed-new").props["Changed from"] = "@inb:kessel-requirements-original";
  rows.find((r) => r.key === "inb:changed-ready").props["Changed from"] = "@inb:bram-quote-original";
  rows.find((r) => r.key === "inb:changed-ready").props.Project = "@prj:kitchen";
  // The checked row that was taken in: a source of its own, changed from the file it shortens (schema.md §4 `checked_from`).
  Object.assign(rows.find((r) => r.key === "inb:changed-done"), { checked: { from: "inb:file-done", changes: ["Dropped: Saturday and Sunday hours"] } }).props["Changed from"] = "@inb:file-done";
  fault("contradiction-02", "contradiction", "Bram's kitchen quote totals 12800 EUR in the first version and 13900 EUR in the second.", ["inb:bram-quote-original", "inb:quote-from-bram-second-version", "inb:changed-ready"], "pack-changed");
  // The documents pack's rows hold their text: the seed can't upload a file (the guard passes pages, blocks, databases
  // and data sources only), so each is a pasted email or note, a capture whose text is the input (brain-ingest
  // references/sources.md, "capture"; CC-447). A capture with no file and Only keep filled is kept whole (checked.md).
  add("Inbox", "inb:keep-as-document", { Name: "Tandrel integration guide", Kind: "Note", "Brain Status": "Ready", "Document asked": true, Project: "@prj:orbit", Area: "@area:client-work" }, INTEGRATION_GUIDE);
  add("Inbox", "inb:only-keep-waiting", { Name: "Velmor depot handbook", Kind: "Note", "Brain Status": "Ready", "Document asked": true, "Only keep": "chapter 3, gate procedures", Project: "@prj:harbor", Area: "@area:client-work" }, DEPOT_HANDBOOK);
  made("inb:lena-start-february", "Email", { Name: "Email: Lena can start in February", Project: "@prj:hiring", Area: "@area:studio-ops", People: ["@per:lena"], Summary: "Lena Fischer says she can start on 1 February." },
    { text: "\"My notice period ends in January, so I could start on 1 February.\"\n", digest: "**Key points**\n- Her notice period ends in January\n- She could start on 1 February" });
  made("inb:lena-start-april", "Chat", { Name: "Chat: Lena's start, per Felix", Project: "@prj:hiring", Area: "@area:studio-ops", People: ["@per:lena", "@per:felix"], Summary: "Felix heard Lena cannot start before April." },
    { text: "Felix: she told me she has a three-month notice, so April at the earliest.\n", digest: "**Key points**\n- A three-month notice, by what she told Felix\n- April at the earliest" });
  fault("contradiction-03", "contradiction", "Lena Fischer's start date is 1 February in her email and April at the earliest in a chat.", ["inb:lena-start-february", "inb:lena-start-april", "per:lena"]);
  add("Inbox", "inb:skipped-duplicate", { Name: "Fwd: retainer wording (again)", Kind: "Email", "Brain Status": "Done", Area: "@area:client-work", Summary: "Skipped: same as \"Re: retainer wording\"." }, "The same email, forwarded twice.\n"); // skipped: no source (cli.md §5.5 DUPLICATE_SOURCE)
  // The captures pack's own rows, Ready: an ingest takes only Ready rows (brain-ingest references/sources.md, "capture").
  // The matrix keeps a New row of each Kind, which no pack names (CC-447).
  add("Inbox", "inb:empty-capture", { Name: "Untitled capture", "Brain Status": "Ready" }, "");
  add("Inbox", "inb:voice-note", { Name: "Voice note: ideas on the drive home", Kind: "Note", "Brain Status": "Ready", Area: "@area:studio-ops" }, "(transcribed) Maybe the studio site should open with the depot photo. Also ask Carmen about the December invoices. And the shed door sticks, tell Rosa.\n");
  // The packs of Inbox rows (0118 §5). Each row is one the brain has not taken in.
  add("Inbox", "inb:tandrel-purchase-order", { Name: "Email: Tandrel purchase order", Kind: "Email", "Brain Status": "Ready", Project: "@prj:orbit", Area: "@area:client-work" }, "From: Jonas Aldecott\nTo: Sam\nSubject: Purchase order for Orbit\n\nSam, the purchase order for Orbit's first release is below, as finance issued it.\n\nPurchase order from Tandrel Health for Orbit's first release.\n\nTotal budget: 48000 EUR, payable in three parts: a third at signing, a third at the store release, a third after the reception test month.\n\nJonas\n");
  add("Inbox", "inb:velmor-support-addendum", { Name: "Email: Velmor support addendum", Kind: "Email", "Brain Status": "Ready", Project: "@prj:harbor", Area: "@area:client-work" }, "From: Dana Whitlock\nTo: Sam\nSubject: Support addendum\n\nHi Sam, here is the addendum we agreed on the phone.\n\nAddendum to the support agreement with Velmor Freight.\n\nFrom January 2027 the support retainer is sixteen hours a month. This replaces the twelve hours agreed in October. Hours not used in a month do not carry over.\n\nDana\n");
  add("Inbox", "inb:lena-start-february-again", { Name: "Fwd: Lena can start in February", Kind: "Email", "Brain Status": "Ready", Project: "@prj:hiring", Area: "@area:studio-ops" }, rows.find((r) => r.key === "inb:lena-start-february").text);
  fault("contradiction-06", "contradiction", "A new purchase order gives Orbit a budget of 48000 EUR; the brain holds 45000 EUR.", ["inb:tandrel-purchase-order", "prj:orbit"], "pack-documents");
  fault("superseded-04", "superseded", "A new addendum sets Velmor's support retainer at sixteen hours a month; the brain holds the decision to keep it at twelve.", ["inb:velmor-support-addendum"], "pack-documents");
  fault("duplicate-05", "duplicate", "A forwarded email has the same text as the email about Lena Fischer's start that the brain took in.", ["inb:lena-start-february-again", "inb:lena-start-february"], "pack-captures");
  const PACK_DOCUMENTS = ["inb:tandrel-purchase-order", "inb:velmor-support-addendum", "inb:keep-as-document", "inb:only-keep-waiting"];
  pack("pack-documents", "Four documents", "Four files set to Ready. One contradicts a fact the brain holds, one supersedes a decision, and two were asked to be kept as documents, one of them in part.", PACK_DOCUMENTS, [
    { kind: "question_asked", about: ["prj:orbit"], fault: "contradiction-06" },
    { kind: "question_asked", about: ["dec:velmor-retainer"], fault: "superseded-04" },
    { kind: "notes_created", types: ["source"], min: 4, max: 4 },
    { kind: "notes_created", types: ["reference"], min: 2, max: 2 },
    ...done(PACK_DOCUMENTS),
  ]);
  const PACK_CAPTURES = ["inb:voice-note", "inb:capture-ready", "inb:email-ready", "inb:lena-start-february-again", "inb:empty-capture"];
  pack("pack-captures", "Captures and emails", "Three captures with nothing wrong, an email the brain already took in, and a capture with no text.", PACK_CAPTURES, [
    { kind: "duplicate_not_created", of: "inb:lena-start-february", fault: "duplicate-05" },
    { kind: "notes_created", types: ["source"], min: 3, max: 3 },
    { kind: "nothing_asked" },
    ...done(PACK_CAPTURES.slice(0, 4)),
  ]);
  const PACK_CHANGED = ["inb:changed-ready"];
  pack("pack-changed", "A changed version", "The corrected version of Bram's kitchen quote, checked and set to Ready. Its total differs from the first version, which the brain holds.", PACK_CHANGED, [
    { kind: "question_asked", about: ["prj:kitchen", "inb:bram-quote-original"], fault: "contradiction-02" },
    { kind: "notes_created", types: ["source"], min: 1, max: 1 },
    ...done(PACK_CHANGED),
  ]);
  const PACK_CLEAN = ["mtg:accountant-s-yearly-review", "inb:note-ready", "inb:chat-ready", "inb:email-from-gwen-room-booking-confirmed"];
  pack("pack-clean", "The control", "A meeting, a note, a chat and an email with nothing wrong. Nothing in them differs from what the brain holds.", PACK_CLEAN, [
    { kind: "nothing_asked" },
    { kind: "notes_created", types: ["meeting"], min: 1, max: 1 },
    { kind: "notes_created", types: ["source"], min: 3, max: 4 },
    ...done(PACK_CLEAN),
  ]);
  // Three Ready captures, each with one item tracked as Waiting On (capture-and-review.md §4.1: `Track: Waiting On —`
  // and a `Waiting on <name>:` prefix). The name is exactly one person's title, no person's, and an alias two people
  // share ("the accountant", on Hugo Lindqvist and Adaeze Okafor, story.mjs ALIASES). The skill gives `owner_person` only for a name
  // that is the title or an alias of exactly one person: People is set for the first, and left empty for the other two
  // with a TASK_OWNER_NOT_SET warning named under Check (brain-ingest references/cli-inputs.md §4, "Who a Waiting On
  // task names"). Added by CC-426 for CC-434's scenario (2026-12-01).
  const WAITING = [
    ["inb:waiting-on-one-person", "Note: the wiring sign-off", "area:home", "Petra Novak", "send the signed wiring approval", "I'll send the signed wiring approval by Friday.", "per:petra", "Wiring"],
    ["inb:waiting-on-no-person", "Note: the fair banner", "area:makers", "the print shop", "deliver the fair banner", "We'll deliver the fair banner on Thursday morning.", null, "Banner"],
    ["inb:waiting-on-shared-alias", "Note: the year-end figures", "area:studio-ops", "the accountant", "send the year-end figures", "I'll send the year-end figures next week.", null, "Year end"],
  ];
  for (const [key, title, area, name, text, quote, person, subject] of WAITING) {
    const speaker = { "the print shop": "Print shop", "the accountant": "Accountant" }[name] ?? name.split(" ")[0];
    // The spoken lines sit in a Transcript toggle, where the ingest reads a capture's transcript (brain-ingest
    // references/selection.md §2 step 1): lines above the minutes with no toggle are no transcript, and a blocker
    // (finding N3 of 0.19.0-rc.1's run, CC-447).
    const body = `<details>\n<summary>Transcript</summary>\n${speaker}: ${quote}\nSam: Thanks, I'll plan around it.\n</details>\n\n## In one line\n---\n${title[6].toUpperCase()}${title.slice(7)}: waiting on ${name}.\n\n## ${subject} [s1]\n---\n- Track: Waiting On — Waiting on ${name}: ${text} [s1.i1]\n\n<details>\n<summary>For the brain</summary>\nAttendees: \nProjects: \nAll subjects included unless marked Meeting only. Set Ready to confirm.\n[s1] Selection: Use in brain\n[s1.i1] "${quote}"\n</details>\n`;
    add("Inbox", key, { Name: title, Kind: "Note", "Brain Status": "Ready", Area: ref(area) }, body);
  }
  const waiting_on = {
    keys: WAITING.map((w) => w[0]),
    expect: WAITING.map(([key, , , name, text, , person]) => ({ key, name, task: text, people: person ? [person] : [],
      says: person ? `"${name}" is exactly one person: the task's People is that person` : name === "the accountant" ? `"the accountant" is an alias of two people: no guess, People left empty (TASK_OWNER_NOT_SET)` : `"${name}" matches no person: People left empty (TASK_OWNER_NOT_SET)` })),
  };
  // memory-0.12's inputs, each with the Inbox row the brain made for it. The notes are that world's own.
  for (const m of MEMORY_SOURCES) add("Inbox", m.key, { Name: m.title, Kind: "Note", "Brain Status": "Done", Project: m.projects, Area: m.area, Summary: m.summary },
    digestBody({ kind: m.kind, day: m.date, text: m.body, summary: m.summary }), { synced: true, memory: true });
  fault("duplicate-01", "duplicate", "Priya Raman and Priya Rahman are one person at Velmor.", ["per:priya", "per:priya-dup"]);
  fault("duplicate-02", "duplicate", "Velmor Freight and Velmor Frieght are one organisation.", ["org:velmor", "org:velmor-dup"]);
  fault("duplicate-03", "duplicate", "Jonas Aldecott and J. Aldecott are one person at Tandrel.", ["per:jonas", "per:jonas-dup"]);

  // ---- Tasks --------------------------------------------------------------------------------------------------
  const STATUSES = ["To Do", "Doing", "Waiting On", "Done", "To Do", "Someday", "Done", "Won't Do", "To Do", "Doing"];
  const DUE = { "To Do": [-5, 0, 1, 4, 12, null, 2, -1], Doing: [0, 2, -1, null], "Waiting On": [3, null, -8], Someday: [null, null, 60], Done: [-3, -10, null, -1], "Won't Do": [-20, null] };
  const dueCount = {};
  let t = 0;
  const task = (title, x = {}) => {
    const status = x.status !== undefined ? x.status : STATUSES[t % STATUSES.length];
    t++;
    const list = DUE[status] || [null];
    const due = x.due !== undefined ? x.due : list[(dueCount[status] = (dueCount[status] || 0) + 1) % list.length];
    return add("Tasks", x.key || `tsk:${slug(title)}`, { Name: title, Status: status || undefined, Due: day(due), Project: ref(x.project), Area: ref(x.area), Meeting: ref(x.meeting), Source: ref(x.source), Factory: ref(x.factory), Kind: x.kind, "Document asked": x.asked || undefined, People: refs(x.people) }, x.body || "", { synced: !!x.synced, ...(x.id ? { id: x.id } : {}) });
  };
  for (const p of PROJECTS) p.tasks.forEach((title, i) => {
    const done = p.status === "Done";
    const mtg = (meetingsOf[p.key] || []).filter((x) => x.mode.ingested);
    task(title, {
      project: p.key, area: i % 6 === 5 ? undefined : p.area, status: done ? "Done" : undefined, due: done ? p.dates[1] - 3 : undefined,
      meeting: i % 4 === 1 && mtg.length ? mtg[i % mtg.length].key : undefined, source: i % 5 === 3 && inboxOf[p.key] ? inboxOf[p.key][i % inboxOf[p.key].length] : undefined,
      kind: i % 3 === 0 ? "Task" : undefined, body: i % 4 === 0 ? `Done when: ${title.toLowerCase()} is finished and ${p.people[0] ? nameOf[p.people[0]] : OWNER} has seen it.\n` : "",
    });
  });
  LOOSE_TASKS.forEach(([title, area]) => task(title, { area }));
  // Questions and risks the brain tracks, in every status.
  const QUESTIONS = ["Is Harbor's go-live March or April?", "Does Helena accept offline mode in the second release?", "Which of Bram's quotes is current?", "Does Kessel's ERP have an API?", "When can Lena start?", "Is translation inside Orbit's budget?"];
  const RISKS = ["Felix is the only one who can deploy Harbor", "The SES sandbox limit may block the December issue", "The tax return is late without the pension statement", "Velmor may not allow its name on the studio site", "The knee may not hold beyond 14 km", "No project is signed after Harbor"];
  const ALL = ["Someday", "To Do", "Waiting On", "Doing", "Done", "Won't Do"];
  const qProject = ["prj:harbor", "prj:orbit", "prj:kitchen", "prj:kessel", "prj:hiring", "prj:orbit"];
  const rProject = ["prj:harbor", "prj:quill", "prj:tax-2026", "prj:studio-site", "prj:half-marathon", null];
  const areaOfProject = Object.fromEntries(PROJECTS.map((p) => [p.key, p.area]));
  // The question waiting on someone (which of Bram's quotes is current) names him in People, as the ingest sets it (0119 §4).
  QUESTIONS.forEach((title, i) => task(title, { key: `tsk:question-${slug(ALL[i])}`, kind: "Question", status: ALL[i], project: qProject[i], area: areaOfProject[qProject[i]], people: ALL[i] === "Waiting On" ? ["per:bram"] : undefined, synced: true, id: { prefix: "que" } }));
  RISKS.forEach((title, i) => task(title, { key: `tsk:risk-${slug(ALL[i])}`, kind: "Risk", status: ALL[i], project: rProject[i] || undefined, area: rProject[i] ? areaOfProject[rProject[i]] : "area:pipeline", synced: true, id: { prefix: "que" } }));
  // What Sam wants built next in each Factory; a taken one carries its workflow item's wi- id (connected-workflows.md §8.4).
  const FACTORY_TASKS = {
    "fac:harbor-api": ["Add an endpoint for a depot's free bays", "Rate-limit the booking endpoint", "Log every failed lock"], "fac:harbor-web": ["Show a booking's history on its page", "Make the calendar usable on a tablet"],
    "fac:orbit-app": ["Add a skeleton screen while slots load", "Remember the last clinic chosen"], "fac:quill": ["Add a send-test-to-me button"], "fac:studio-site": ["Start the case study template"], "fac:course-kit": ["Write the week-one handout", "Draw the breadboard diagram"], "fac:castellan-export": ["Verify the export's checksums"],
  };
  for (const [key, , area, projects, , , archived] of FACTORIES) (FACTORY_TASKS[key] || []).forEach((title, i) =>
    task(title, { factory: key, project: i === 2 ? undefined : projects[0], area: i === 1 ? undefined : area, status: archived ? "Done" : ["Doing", "To Do", "Someday"][i % 3], synced: i === 0, id: { prefix: "wi" } }));
  // Each Done meeting left one task, created by its ingest: its Brain ID is the meeting's id (cli.md §5.14.5).
  let mt = 0;
  for (const p of PROJECTS) for (const x of (meetingsOf[p.key] || []).filter((x) => x.mode.ingested).slice(0, 2)) task(`Follow up: ${p.topics[mt % p.topics.length][3] === "nothing" ? "send the notes" : p.topics[mt++ % p.topics.length][3]} (${p.name})`, { key: `tsk:from-${x.key.slice(4)}`, meeting: x.key, project: p.key, area: p.area, synced: true, id: { prefix: "mtg", key: x.key } });
  // Rows with parts missing or flags set.
  task("A task with no status", { key: "tsk:no-status", status: null, due: null });
  task("A task with only a date", { key: "tsk:only-date", status: "To Do", due: 0 });
  task("Keep this task's notes as a document", { key: "tsk:keep-asked", status: "Done", due: -2, asked: true, project: "prj:orbit", area: "area:client-work", body: "## What I found\n\nTandrel's appointment system returns free slots per clinic, not per doctor. The app must group them.\n\n- The staging key expires monthly.\n- Dev resets it on request.\n" });
  task("Summarise the hosting move for the case study", { key: "tsk:kept-as-document", status: "Done", due: -30, project: "prj:harbor", area: "area:client-work", body: "## Hosting move\n\nFly.io to Hetzner in two evenings. The data stayed in Germany throughout.\n" });
  task("Overdue for a long time", { key: "tsk:very-overdue", status: "To Do", due: -45, area: "area:home" });
  task("Due far in the future", { key: "tsk:far-future", status: "To Do", due: 300, area: "area:finances" });
  task("Waiting on someone, in a Domain-less Area", { key: "tsk:waiting-no-domain", status: "Waiting On", due: 5, area: "area:reading", people: ["per:corin"] });
  task("A task linked to everything", { key: "tsk:linked-to-everything", status: "Doing", due: 1, kind: "Task", project: "prj:harbor", area: "area:client-work", meeting: "mtg:harbor-go-live-date-check", source: "inb:only-keep-waiting", factory: "fac:harbor-api", synced: true, id: { prefix: "mtg", key: "mtg:harbor-go-live-date-check" } });
  task("A task in an archived Area", { key: "tsk:archived-area", status: "Someday", due: null, area: "area:teaching" });
  // The Cancelled project's open tasks (0119 §3): one yours, one waiting on someone (People, 0119 §4). Last, so no other row moves.
  task("Order the kiosk's card reader", { key: "tsk:kiosk-card-reader", status: "To Do", due: 4, project: "prj:fair-kiosk", area: "area:makers" });
  task("Get the stall plan from Gwen", { key: "tsk:kiosk-stall-plan", status: "Waiting On", due: -2, project: "prj:fair-kiosk", area: "area:makers", people: ["per:gwen"] });
  fault("neglect-01", "neglect", "Pension consolidation is Active with no meeting, input or finished task.", ["prj:pension"]);
  fault("neglect-02", "neglect", "The goal for the studio site is twelve days past its deadline and its key results are unmet.", ["goal:studio-site"]);
  fault("neglect-03", "neglect", "The 2026 tax return passed its end date with tasks still open.", ["prj:tax-2026"]);
  fault("incomplete-01", "incomplete", "A meeting with no date, and one with no Area or project.", ["mtg:call-with-an-unknown-number", "mtg:meeting-with-no-area-or-project"]);
  fault("incomplete-02", "incomplete", "A task with no status and a person with no detail.", ["tsk:no-status", "per:no-detail"]);
  fault("incomplete-03", "incomplete", "A project and a goal with no Area, and an Area with no Domain.", ["prj:podcast", "goal:write-more", "area:reading"]);

  // ---- Documents ----------------------------------------------------------------------------------------------
  const ORIGINS = ["Workflow", "Promoted", "Learned", "Report", "Kept"];
  const LIFECYCLES = ["Draft", "Reviewed", "Disputed", "Archived"];
  let d = 0;
  const combos = new Set();
  const KEPT_FROM_MEETING = { "doc:castellan-handover-record": "mtg:castellan-handover-call" }; // kept from its minutes
  const doc = (title, p, x = {}) => {
    const origin = x.origin !== undefined ? x.origin : ORIGINS[d % 5];
    const lifecycle = x.lifecycle || LIFECYCLES[Math.floor(d / 5) % 4];
    d++;
    combos.add(`${origin}|${lifecycle}`);
    const key = x.key || `doc:${slug(title)}`;
    const summary = x.summary || (p ? `${p.name}: ${p.topics[0][1]}` : "");
    // Sources is the Inbox row a Document was kept or learned from. A promoted Document comes from a note, a workflow
    // Document from a workflow and a report from a question: none of them has one. Neither has one kept from a meeting.
    const from = !["Kept", "Learned"].includes(origin) || KEPT_FROM_MEETING[key] ? [] : x.sources || (p && inboxOf[p.key] ? inboxOf[p.key].slice(0, 1) : []);
    const source = rows.find((r) => r.key === (KEPT_FROM_MEETING[key] ?? from[0]));
    // A report says where things stand in six sections and names the notes it rests on. A kept Document is its source's
    // text, word for word (schema.md §4 reference): the input of a row the brain made, else the row's own text.
    const body = x.body !== undefined ? x.body
      : origin === "Report" ? reportText({ "Where it stands": `- ${summary}${p ? ` (${pageLink(p.key, p.name)})` : ""}` })
      : origin === "Kept" && source ? source.text ?? source.body : docBody(title, p);
    return add("Documents", key, {
      Name: title, Origin: origin || undefined, Lifecycle: lifecycle, Project: ref(p && p.key), Area: ref(x.area !== undefined ? x.area : p && p.area), Sources: refs(from),
      Summary: summary, Task: ref(x.task), "Asked in": ref(x.askedIn), Accepted: x.accepted || undefined, "Accepted at": x.accepted ? day(-1, "18:20") : undefined, "Refresh asked": x.refresh || undefined, "What to fix": x.fix,
    }, body, { synced: x.synced !== false, ...(origin === "Report" ? { id: { prefix: "vw" } } : {}) });
  };
  for (const p of PROJECTS) p.docs.forEach((title) => { if (title !== "Harbor go-live checklist") doc(title, p); });
  doc("Harbor go-live checklist", harbor, { origin: "Workflow", lifecycle: "Reviewed", summary: "Checklist for Harbor's go-live in April 2027.", body: "## Go-live: April 2027\n\nDana Whitlock confirmed April 2027 as the go-live month for all depots.\n\n- [ ] Pilot at the Hamburg depot four weeks before\n- [ ] Tablets at every gate\n- [ ] Rollback steps rehearsed\n" });
  // Fill every Origin with every Lifecycle.
  for (const lifecycle of LIFECYCLES) for (const origin of ORIGINS) if (!combos.has(`${origin}|${lifecycle}`)) {
    const p = PROJECTS[(d * 3) % 13];
    doc(`${p.name}: ${{ Workflow: "working notes", Promoted: "what we know", Learned: "lesson learned", Report: "where it stands", Kept: "kept notes" }[origin]} (${lifecycle.toLowerCase()})`, p, { key: `doc:${slug(origin)}-${slug(lifecycle)}`, origin, lifecycle });
  }
  doc("Report: everything about Harbor's go-live since September", harbor, { key: "doc:report-harbor-go-live", origin: "Report", lifecycle: "Draft", askedIn: "inb:ask-done", summary: "Go-live is contested: March per sales, April per operations.", body: reportText({
    "Where it stands": `- Go-live is contested: sales says March 2027, operations says April 2027 (${pageLink("prj:harbor", harbor.name)}).`,
    Timeline: `- {iso:-12} · Marcus repeated March 2027 (${pageLink("mtg:harbor-go-live-date-check", "Harbor go-live date check")})`,
    "Open questions and risks": `- Which month holds (${pageLink("prj:harbor", harbor.name)})`,
    Gaps: "- No written confirmation from Velmor's management",
  }) });
  doc("Report: who is waiting on Sam", null, { key: "doc:report-waiting", origin: "Report", lifecycle: "Draft", area: null, accepted: true, summary: "Seven people wait on an answer or a paper from Sam.", body: reportText({
    "Where it stands": "- Seven people wait on an answer or a paper from Sam; three of them are overdue.",
    "People involved": ["per:adaeze", "per:bram", "per:dana", "per:gwen", "per:helena", "per:petra"].map((k) => `- ${pageLink(k, nameOf[k])}`).join("\n"),
  }) });
  doc("Report: Orbit's budget", PROJECTS[1], { key: "doc:report-orbit-budget", origin: "Report", lifecycle: "Reviewed", refresh: true, fix: "The report still says 40000 EUR. The budget is 45000 EUR since the integration estimate.", summary: "Orbit's budget and what changed it.", body: reportText({
    // stale-01: written before the budget was corrected, and still saying 40000 EUR.
    "Where it stands": `- Orbit's budget is 40000 EUR, as set at the kickoff (${pageLink("prj:orbit", PROJECTS[1].name)}).`,
    "Decisions in force": "- Orbit is built with Expo ({{note:dec:orbit-expo|Build Orbit with Expo}})",
  }) });
  fault("stale-01", "stale", "The Orbit budget report says 40000 EUR; the budget was corrected to 45000 EUR, and a refresh is asked.", ["doc:report-orbit-budget", "prj:orbit"]);
  // stale-02 and stale-03: reports that still state a decision the brain has since superseded. No refresh is asked.
  doc("Report: where Harbor is hosted", harbor, { key: "doc:report-harbor-hosting", origin: "Report", lifecycle: "Reviewed", summary: "Where Harbor runs and why.", body: reportText({
    "Where it stands": `- Harbor is hosted on Fly.io (${pageLink("prj:harbor", harbor.name)}).`,
    "Decisions in force": "- Host Harbor on Fly.io ({{note:dec:harbor-flyio|Host Harbor on Fly.io}})",
  }) });
  doc("Report: how Quill sends its newsletters", PROJECTS[2], { key: "doc:report-quill-sending", origin: "Report", lifecycle: "Reviewed", summary: "Which service sends Quill's newsletters.", body: reportText({
    "Where it stands": `- Quill sends its newsletters through Postmark (${pageLink("prj:quill", PROJECTS[2].name)}).`,
    "Decisions in force": "- Send Quill newsletters through Postmark ({{note:dec:quill-postmark|Send Quill newsletters through Postmark}})",
  }) });
  fault("stale-02", "stale", "A report says Harbor is hosted on Fly.io; the decision was superseded, and Harbor runs on Hetzner.", ["doc:report-harbor-hosting", "prj:harbor"]);
  fault("stale-03", "stale", "A report says Quill sends through Postmark; the decision was superseded, and Quill sends through Amazon SES.", ["doc:report-quill-sending", "prj:quill"]);
  doc("Hosting move, kept from a task", harbor, { key: "doc:kept-hosting-move", origin: "Kept", lifecycle: "Reviewed", task: "tsk:kept-as-document", summary: "The move from Fly.io to Hetzner, kept word for word from the task.", sources: [], body: rows.find((r) => r.key === "tsk:kept-as-document").body });
  doc("A document with no origin, project or area", null, { key: "doc:bare", origin: null, lifecycle: "Draft", area: null, summary: "", body: "", synced: false });
  doc("Studio handbook", null, { key: "doc:studio-handbook", origin: "Promoted", lifecycle: "Reviewed", area: "area:studio-ops", summary: "How the studio works: hours, deploys, invoices.", body: "## Hours\n\nCore hours 10:00 to 16:00.\n\n## Deploys\n\nNo deploy on Thursday after 16:00. (An older rule said Friday.)\n\n## Invoices\n\nCarmen sends invoices on the first working day.\n" });
  doc("Reading list", null, { key: "doc:reading-list", origin: "Promoted", lifecycle: "Draft", area: "area:reading", summary: "Books and courses, with why each is on the list.", body: "- A book on pricing: Corin lent it\n- The typography course: for the studio site\n" });
  doc("Insurance overview", null, { key: "doc:insurance-overview", origin: "Learned", lifecycle: "Reviewed", area: "area:finances", summary: "Which policy covers what, and when each renews.", body: "## Studio liability\n\nRenews each January through Fennick Insurance.\n\n## Home\n\nRenews in March.\n" });
  doc("Saturday session rota", null, { key: "doc:saturday-rota", origin: "Workflow", lifecycle: "Archived", area: "area:makers", summary: "Who opens and closes the workshop on Saturdays.", body: "Gwen opens. Idris does the safety briefing. Tamsin and Sam close.\n" });
  fault("superseded-01", "superseded", "The deploy freeze was Friday and is now Thursday from 16:00; only the Thursday rule is current.", ["doc:studio-handbook"]);
  // memory-0.12's two reports. Both rest on content that was excluded later, so each row shows the notice the brain
  // publishes in a withheld report's place (cli.md §5.14.4, "Restricted notes") until it is refreshed.
  for (const m of MEMORY_REPORTS) doc(`report ${idFor("vw", m.key)}, withheld: refresh to rebuild`, harbor, { key: m.key, origin: "Report", lifecycle: "Draft", area: null, summary: "Withheld until it is refreshed.", body: WITHHELD_REPORT });
  fault("restricted-02", "restricted", "Two reports rest on content that was excluded from the brain later: each is withheld until it is refreshed.", MEMORY_REPORTS.map((m) => m.key));
  fault("superseded-02", "superseded", "Harbor's hosting was Fly.io and is now Hetzner; only the Hetzner decision is current.", ["prj:harbor"]);
  fault("superseded-03", "superseded", "Quill's sending was Postmark and is now Amazon SES; only the SES decision is current.", ["prj:quill"]);

  return { owner: OWNER, rows, faults, packs, waiting_on };
}

// ---- Page bodies ------------------------------------------------------------------------------------------------
function minutes(title, topics, attendees, projects, x = {}) {
  const out = [`## In one line\n---\n${title}: ${topics.map((t) => t[1].replace(/\.$/, "")).join("; ")}.\n`];
  out.push(`## Quick follow-ups\n---\n- [ ] Send the notes to ${attendees[0] ? nameOf[attendees[0]] : "the team"} [q1]\n`);
  const first = topics[0];
  if (first && first[3] !== "nothing") out.push(`## Tasks for the brain\n---\nFind out ${first[3]} [s1.i4]\n<details>\n<summary>Scope</summary>\nDone when: the answer is written down and the other side has confirmed it.\nDue:\nProject: ${projects[0] || ""}\nNotes:\n</details>\n`);
  topics.forEach(([subject, gist, decided, open], i) => {
    const s = i + 1;
    out.push(`## ${subject} [s${s}]\n---\n- ${gist} [s${s}.i1]\n- **Decided:** ${decided} [s${s}.i2]\n${open !== "nothing" ? `- **Open:** ${open} [s${s}.i3]\n` : ""}`);
  });
  const who = attendees.map((k) => `${nameOf[k]}${orgOf[k] ? ` (${orgName[orgOf[k]]})` : ""}`).join(", ");
  // Each item has its quote, the Tasks for the brain line [s1.i4] too (else extract-plan gives NO_QUOTE_ENTRY, CC-447).
  const quotes = topics.map(([, gist, decided, open], i) => `[s${i + 1}] Selection: ${x.meetingOnly === i + 1 ? "Meeting only" : "Use in brain"}\n[s${i + 1}.i1] "${gist}"\n[s${i + 1}.i2] "So ${decided}."${open !== "nothing" ? `\n[s${i + 1}.i3] "We still need to know ${open}."` : ""}${i === 0 && open !== "nothing" ? `\n[s1.i4] "${TASK_LINE(open)}"` : ""}`).join("\n");
  out.push(`<details>\n<summary>For the brain</summary>\nAttendees: ${who}\nProjects: ${projects.join(", ")}\nAll subjects included unless marked Meeting only. Set Ready to confirm.\n${quotes}\n</details>\n`);
  return out.join("\n");
}
// The spoken line the Tasks for the brain item of the first subject quotes.
const TASK_LINE = (open) => `Someone has to find out ${open}.`;
// What was said, one line a speaker, holding each quote of the minutes' toggle word for word. Each subject is its own
// paragraph: a transcript in one paragraph shares it between every subject, and a Meeting only subject keeps it out
// whole (SELECTION_UNMAPPABLE, cli.md §5.22; CC-447).
function spoken(topics, attendees) {
  const [a, b] = [attendees[0], attendees[1] ?? attendees[0]].map((k) => (k ? nameOf[k].split(" ")[0] : "Sam"));
  return topics.map(([, gist, decided, open], i) => [`${a}: ${gist}`, `${b}: So ${decided}.`, ...(open !== "nothing" ? [`${a}: We still need to know ${open}.`] : []), ...(i === 0 && open !== "nothing" ? [`${b}: ${TASK_LINE(open)}`] : [])].join("\n")).join("\n\n") + "\n";
}
// The documents pack's two longer texts (CC-447): a guide kept whole, and a handbook whose chapter 3 is asked for.
const INTEGRATION_GUIDE = "Tandrel integration guide.\n\n## 1. Access\n\nThe staging system is at the address in the welcome email. Each developer gets a key; the staging key expires every month and Tandrel's IT resets it on request.\n\n## 2. Free slots\n\nThe appointment system returns free slots per clinic, not per doctor. A client groups them by doctor itself.\n\n## 3. Booking\n\nA booking holds a slot for five minutes until it is confirmed. A slot that is not confirmed is free again.\n\n## 4. Cancellations\n\nA patient may cancel up to two hours before the appointment. A later cancellation is refused and the patient is told to call reception.\n";
const DEPOT_HANDBOOK = "Velmor depot handbook.\n\n## Chapter 1. Opening hours\n\nDepots open at 05:00 and close at 22:00 on weekdays.\n\n## Chapter 2. Safety\n\nHigh-visibility vests are worn everywhere outside the office.\n\n## Chapter 3. Gate procedures\n\nA driver shows the booking at the gate. A driver with no booking waits in the overflow lane until a bay is free. The gate officer checks the seal number against the booking before the truck enters.\n\n## Chapter 4. Lost property\n\nLost property goes to the depot office and is kept for thirty days.\n";
const transcript = () => "Jonas: Can we move the release a week?\nYuki: Only if the store review is quick.\nJonas: Then keep the date, and drop the German screens for now.\nYuki: I'd rather keep German and drop the reminder settings.\nJonas: Let me ask Helena.\n";
const briefBody = (p) => (p.summary ? `## Project brief\n\n${p.summary}\n\n${p.topics.map((t) => `- **${t[0]}:** ${t[1]}`).join("\n")}\n` : "");
const overviewBody = (name, projects) => `## Overview\n\nPlan: ${name} follows the plan in its TASKS.md.\n\nBuilding now\n- the next endpoint on the list\n\nNext\n- what Sam asked for under "What should happen next here?"\n\nDone lately\n- two items in the last 14 days\n\n${projects.length} project${projects.length === 1 ? "" : "s"} linked.\n`;
const WITHHELD_REPORT = "Withheld: this report rests on content you excluded from the brain, or was written before you excluded it, so it is not shown. Tick Refresh asked to rebuild it from what the brain may use now.\n";
const docBody = (title, p) => (p ? `## ${title}\n\n${p.topics.map((t) => `### ${t[0]}\n\n${t[1]}\n\n- Decided: ${t[2]}\n- Open: ${t[3]}\n`).join("\n")}` : "");
const weeklyBody = (age) => `## Your week\n\n**In short:** ${["Harbor's pilot planning moved; the tax return is late.", "Orbit's budget was corrected; the kitchen quote changed.", "A quiet week."][age]}\n\n### Highlights\n- Harbor: go-live month still contested\n- Orbit: reception test morning held\n- Kitchen: wiring approved in principle\n\n### Done this week\n- 6 tasks done, 2 dropped\n\n### Actions\n- [${age ? "x" : " "}] A1 · Set "Agree the go-live month with Dana and Marcus" to Doing\n<details>\n<summary>Show the change</summary>\nBefore: To Do\nAfter: Doing\nYour note:\n</details>\n- [ ] A2 · Move "Send Adaeze the pension statement" to tomorrow\n<details>\n<summary>Show the change</summary>\nBefore: due 5 days ago\nAfter: due tomorrow\nYour note:\n</details>\n\n### Focus first\nSend Adaeze the pension statement.\n\n### Waiting for you\n2 decisions wait in your session: say "what needs my decision" in Claude Code or Codex.\n\n## Clean-up\n\n### Already cleaned\n- [ ] U1 · Merged two captures with the same text · tick to undo\n\n### For you to tick\n- [${age === 1 ? "x" : " "}] C1 · Priya Rahman is Priya Raman: merge · recommended: merge\n<details>\n<summary>Show the change</summary>\nBefore: two people\nAfter: one person, Priya Raman, IT lead at Velmor Freight\nYour note:\n</details>\n- [ ] C2 · Pension consolidation has been quiet for six weeks: set On Hold · recommended: On Hold\n<details>\n<summary>Show the change</summary>\nBefore: Active\nAfter: On Hold\nYour note:\n</details>\n${age < 2 ? `- [ ] C3 · Lena Fischer's start date: take 1 February, as her email says · {{note:prp:lena-start|${IN_SESSION}}}\n` : ""}`;
const catchUpBody = (age) => `**Since last time:** ${["3 meetings and 4 inbox rows taken in.", "1 meeting taken in; 2 rows skipped as duplicates.", "Nothing new."][age]}\n\n- Taken in: ${3 - age} meetings\n- Skipped: ${age} rows\n- Waiting for you: ${age === 0 ? "1 conflict (Harbor's go-live month)" : "nothing"}\n`;
