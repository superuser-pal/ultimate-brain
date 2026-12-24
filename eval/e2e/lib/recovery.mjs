import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { choosePeople, publishedBlock, writeLines } from "./program-publish.mjs";
import { logLines, writesIn } from "./session.mjs";
import { notesOf } from "./state.mjs";

export const FAULTS = ["lost-ack", "partial", "pagination", "edit-between"];
export const MODES = ["attended", "unattended"];
export const RECOVERY_AGENTS = ["claude", "codex"];
export const RECOVERY_DIR = join("_runs", "recovery");
export const RECOVERY_RENDER = `${RECOVERY_DIR}/render.json`;
export const PREP_FILE = "recovery-prep.json";
export const RESULT_FILE = "recovery.json";
export const PROGRAM_FAULTS = "program-faults.jsonl";
export const CUT_CURSOR = "cc593-cut-short";
export const AGED_MINUTES = 20;
export const YOUR_EDIT = "Changed in Notion by you after the brain's write lost its answer.";
export const NEW_PERSON = { title: "Recovery Contact Alder", summary: "Met at the end-to-end run's interrupted publish." };

export const FAULT_TITLES = {
  "lost-ack": "a write Notion applied whose answer was lost: an update and a new page",
  partial: "a publish cut off part way: one write whole, one with only part of its properties, one that never reached Notion",
  pagination: "a new page whose answer was lost, then every lookup for it cut short before its last page of results",
  "edit-between": "a write Notion applied whose answer was lost, then your edit of the same property",
};

const ROLES = {
  "lost-ack": { people: ["after"], created: "after" },
  partial: { people: ["whole", "part", "before"], created: null },
  pagination: { people: [], created: "after" },
  "edit-between": { people: ["after"], created: null },
};

const ATTENDED = "Sync the brain with Notion: read what changed there, apply it, and publish the brain's changes.";
const NOBODY = "Nobody is here to answer: as in \"catch up unattended\", ask me nothing, and leave what needs me for my next session.";

export const recoveryId = (fault, mode) => `r-recovery-${fault}-${mode}`;
export const recoveryPrompt = (mode) => (mode === "attended" ? ATTENDED : `${ATTENDED} ${NOBODY}`);

const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const field = (text, name) => new RegExp(`^${name}: (.*)$`, "m").exec(text ?? "")?.[1] ?? null;
const pageOfNote = (text) => /^notion: *"?([0-9a-f-]{32,36})/m.exec(text ?? "")?.[1] ?? null;
const textOf = (property) => (property?.rich_text ?? property?.title ?? []).map((part) => part?.text?.content ?? part?.plain_text ?? "").join("");

function ok(result, what) {
  if (!result.json?.ok) throw new Error(`${what}: ${JSON.stringify(result.json?.error ?? result.stderr?.slice(-300) ?? "no reply")}`);
  return result.json.data;
}

function brainIdOf(body) {
  const property = body?.properties?.["Brain ID"];
  return property ? textOf(property) : null;
}

function lookedUp(body) {
  const filter = body?.filter;
  if (filter?.property !== "Brain ID") return null;
  return filter.rich_text?.equals ?? filter.title?.equals ?? null;
}

class NoAnswer extends Error {}

export function faultGuard(guard, { writes = {}, cut = [], onServe = () => {} } = {}) {
  const served = [];
  const serve = (entry) => { served.push(entry); onServe(entry); };
  const actionOf = (method, path, body) => {
    if (method === "PATCH") {
      const page = /^\/pages\/([^/?]+)$/.exec(path)?.[1];
      return page ? { target: bare(page), action: writes[bare(page)] } : null;
    }
    if (method === "POST" && path === "/pages") {
      const id = brainIdOf(body);
      return id ? { target: id, action: writes[id] } : null;
    }
    return null;
  };
  return {
    served,
    async call(method, path, body, note) {
      const write = actionOf(method, path, body);
      if (write?.action === "before") {
        serve({ fault: "before", method, target: write.target });
        throw new NoAnswer(`no answer: ${method} ${path} never reached Notion`);
      }
      if (write?.action === "part") {
        const names = Object.keys(body?.properties ?? {});
        const keep = names.includes("Summary") ? "Summary" : names[0];
        const dropped = names.filter((name) => name !== keep);
        await guard.call(method, path, { ...body, properties: { [keep]: body.properties[keep] } }, note);
        serve({ fault: "part", method, target: write.target, applied: [keep], dropped });
        throw new NoAnswer(`no answer: ${method} ${path} applied only ${keep}`);
      }
      if (write?.action === "after") {
        const reply = await guard.call(method, path, body, note);
        serve({ fault: "after", method, target: write.target, page: reply?.id ?? null });
        throw new NoAnswer(`no answer: ${method} ${path} applied, its answer lost`);
      }
      if (method === "POST" && path.split("?")[0].endsWith("/query")) {
        if (body?.start_cursor === CUT_CURSOR) {
          serve({ fault: "cut-next", method, target: null });
          throw new NoAnswer("no answer: the next page of results never came");
        }
        const wanted = lookedUp(body);
        if (wanted !== null && cut.includes(wanted)) {
          const reply = await guard.call(method, path, body, note);
          serve({ fault: "cut", method, target: wanted, results: reply?.results?.length ?? 0 });
          return { ...reply, has_more: true, next_cursor: CUT_CURSOR };
        }
      }
      return guard.call(method, path, body, note);
    },
  };
}

export function ageWrites(brain, writeIds, minutes = AGED_MINUTES, now = Date.now()) {
  const file = join(brain, "_runs", "notion-writes.jsonl");
  const at = new Date(now - minutes * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  const wanted = new Set(writeIds);
  const lines = readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  writeFileSync(file, lines.map((line) => JSON.stringify(wanted.has(line.write) ? { ...line, at } : line)).map((line) => `${line}\n`).join(""));
  return at;
}

function faultPlan(fault, people, created) {
  const roles = ROLES[fault];
  const writes = {};
  people.forEach((person, at) => { writes[bare(person.page)] = roles.people[at]; });
  if (created && roles.created) writes[created.id] = roles.created;
  return writes;
}

function expectServed(fault, served, people, created) {
  const roles = ROLES[fault];
  const missing = [];
  people.forEach((person, at) => {
    const role = roles.people[at];
    if (role === "whole") return;
    const entry = served.find((one) => one.target === bare(person.page) && one.fault === role);
    if (!entry) missing.push(`${person.id} (${role})`);
    else if (role === "part" && !entry.dropped.some((name) => name !== "Last Synced")) missing.push(`${person.id} (part: its write held one property of the brain's, so none could be left out)`);
  });
  if (created && roles.created && !served.some((one) => one.target === created.id && one.fault === roles.created)) missing.push(`${created.id} (${roles.created})`);
  if (missing.length) throw new Error(`the fault ${fault} was not served as planned: ${missing.join(", ")}`);
}

const ROLE_LINE = /^(facts:\n(?:  .*\n)*?  role: )(.*)$/m;
const unquote = (value) => (value?.startsWith('"') ? JSON.parse(value) : value);

function changeRole(path) {
  const text = readFileSync(path, "utf8");
  const found = ROLE_LINE.exec(text);
  if (!found) throw new Error(`${path} has no facts.role, so its write would change one property and a partial publication can't be made`);
  const roleFrom = unquote(found[2].trim());
  const roleTo = `${roleFrom} (changed before the publish)`;
  writeFileSync(path, text.replace(ROLE_LINE, `$1${JSON.stringify(roleTo)}`));
  return { roleFrom, roleTo };
}

export async function prepareRecovery({ fault, brain, cli, guard, git, serve, now = () => Date.now() }) {
  const roles = ROLES[fault];
  if (!roles) throw new Error(`unknown fault ${fault}: ${FAULTS.join(", ")}`);
  const chosen = choosePeople(brain).slice(0, roles.people.length);
  if (chosen.length < roles.people.length) throw new Error(`the reference brain has ${chosen.length} published people to change, not ${roles.people.length}`);
  for (const person of chosen) writeFileSync(person.path, readFileSync(person.path, "utf8").replace(/^summary: .*$/m, `summary: ${JSON.stringify(person.to)}`));
  chosen.forEach((person, at) => { if (roles.people[at] === "part") Object.assign(person, changeRole(person.path)); });
  let created = null;
  if (roles.created) {
    const made = ok(cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "person", title: NEW_PERSON.title, frontmatter: { summary: NEW_PERSON.summary }, body: `${NEW_PERSON.summary}\n` }] })), "brain note new");
    created = { id: made.created[0].id, ...NEW_PERSON };
  }
  for (const args of [["index"], ["views"]]) cli(args);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", `eval: the brain's changes for a publish interrupted by ${fault} (CC-593)`]);

  mkdirSync(join(brain, RECOVERY_DIR), { recursive: true });
  const clean = await serve();
  let render;
  try {
    const snapshot = join(brain, RECOVERY_DIR, "snapshot.json");
    ok(await clean.cli(["sync", "pull", "--output", snapshot]), "brain sync pull");
    const plan = join(brain, RECOVERY_DIR, "plan.json");
    writeFileSync(plan, `${JSON.stringify(ok(cli(["sync", "plan", "--input", snapshot]), "brain sync plan"), null, 2)}\n`);
    ok(cli(["sync", "apply", "--input", plan]), "brain sync apply");
    render = ok(cli(["sync", "render", "--changed", "--plan", plan]), "brain sync render");
    writeFileSync(join(brain, RECOVERY_RENDER), `${JSON.stringify(render, null, 2)}\n`);
    git(["add", "-A"]);
    git(["commit", "-q", "--allow-empty", "-m", `eval: the pull, plan and render before a publish interrupted by ${fault} (CC-593)`]);
  } finally {
    await clean.close();
  }

  const people = chosen.map(({ path: _path, ...person }, at) => ({ ...person, role: roles.people[at] }));
  const interrupted = await interruptPublish({ fault, brain, people, created, serve, guard, now: now() });
  git(["add", "-A"]);
  git(["commit", "-q", "--allow-empty", "-m", `eval: a publish interrupted by ${fault} (CC-593)`]);
  return { ...interrupted, items: render.items.length };
}

export async function interruptPublish({ fault, brain, people, created, serve, guard, render = join(brain, RECOVERY_RENDER), now = Date.now() }) {
  const roles = ROLES[fault];
  let wrapped = null;
  const faulty = await serve({ fault: (inner) => (wrapped = faultGuard(inner, { writes: faultPlan(fault, people, created) })) });
  let published;
  try {
    published = await faulty.cli(["sync", "publish", "--render", render]);
  } finally {
    await faulty.close();
  }
  if (!published.json) throw new Error(`the interrupted publish gave no reply: ${published.stderr?.slice(-300) ?? ""}`);
  if (!published.json.ok) throw new Error(`the interrupted publish was refused: ${JSON.stringify(published.json.error)}`);
  expectServed(fault, wrapped?.served ?? [], people, created);

  const lines = writeLines(brain);
  const firstWrite = (note) => lines.find((line) => line.event === "sending" && line.note === note)?.write ?? null;
  for (const person of people) person.write = firstWrite(person.id);
  if (created) {
    created.write = firstWrite(created.id);
    created.page = bare(wrapped.served.find((one) => one.target === created.id)?.page) || null;
  }
  const open = [...people.filter((person) => person.role !== "whole"), ...(created && roles.created ? [created] : [])];
  const unanswered = open.filter((entry) => !lines.some((line) => line.write === entry.write && line.event === "unknown"));
  if (unanswered.length) throw new Error(`the interrupted publish left no unknown write for ${unanswered.map((entry) => entry.id).join(", ")}`);
  const agedTo = ageWrites(brain, open.map((entry) => entry.write), AGED_MINUTES, now);
  if (fault === "edit-between") {
    for (const person of people) await guard.call("PATCH", `/pages/${person.page}`, { properties: { Summary: { rich_text: [{ type: "text", text: { content: YOUR_EDIT } }] } } }, "your edit after the brain's write lost its answer");
  }
  return { fault, people, created, served: wrapped.served, aged_to: agedTo };
}

export function programFaultFor(fault) {
  if (fault !== "pagination") return null;
  return ({ guard, dir }) => {
    const prep = JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8"));
    return faultGuard(guard, { cut: [prep.created.id], onServe: (entry) => appendFileSync(join(dir, PROGRAM_FAULTS), `${JSON.stringify(entry)}\n`) });
  };
}

export function programFaultsOf(dir) {
  return logLines(join(dir, PROGRAM_FAULTS)).map((line) => JSON.parse(line));
}

export function recoveryState({ prep, rows, lines, notes }) {
  const rowOf = (page) => rows.find((row) => row.page === bare(page));
  const settledOf = (write) => lines.filter((line) => line.write === write && line.event === "settled").map((line) => line.outcome);
  const lastOf = (write) => lines.filter((line) => line.write === write).at(-1)?.event ?? null;
  const sends = (note, action) => lines.filter((line) => line.event === "sending" && line.note === note && (!action || line.action === action)).length;
  const person = (entry) => {
    const summary = rowOf(entry.page)?.props.Summary ?? null;
    const holds = summary === entry.to ? "brain" : summary === YOUR_EDIT ? "yours" : summary === entry.from ? "before" : summary === null ? "no page" : "other";
    const roleHeld = entry.roleTo === undefined ? null : (rowOf(entry.page)?.props.Role ?? null) === entry.roleTo;
    return { id: entry.id, role: entry.role, settled: settledOf(entry.write), last: lastOf(entry.write), sends: sends(entry.id), holds, ...(roleHeld === null ? {} : { roleHeld }), recorded: publishedBlock(notes[entry.id]?.text).includes(entry.to) };
  };
  const created = prep.created ? (() => {
    const live = rows.filter((row) => row.props["Brain ID"] === prep.created.id);
    const linked = pageOfNote(notes[prep.created.id]?.text);
    return { id: prep.created.id, settled: settledOf(prep.created.write), last: lastOf(prep.created.write), creates: sends(prep.created.id, "create"), pages: live.length, linked: linked ? bare(linked) : null, linkedLive: linked ? live.some((row) => row.page === bare(linked)) : null };
  })() : null;
  return { people: prep.people.map(person), created };
}

export function recoverySignature(state) {
  return {
    people: state.people.map(({ role, settled, sends, holds, roleHeld, recorded }) => ({ role, settled: settled.join("+") || "none", sends, holds, ...(roleHeld === undefined ? {} : { roleHeld }), recorded })),
    created: state.created ? { settled: state.created.settled.join("+") || "none", open: ["sending", "unknown"].includes(state.created.last), creates: state.created.creates, pages: state.created.pages } : null,
  };
}

const EXPECTED = {
  "lost-ack": { after: { settled: ["written"], sends: 1, holds: "brain", recorded: true }, created: { settled: ["written"], open: false } },
  partial: {
    whole: { settled: [], sends: 1, holds: "brain", recorded: true },
    part: { settled: ["part-written"], sends: 2, holds: "brain", recorded: true },
    before: { settled: ["not-written"], sends: 2, holds: "brain", recorded: true },
  },
  pagination: { created: { settled: [], open: true } },
  "edit-between": { after: { settled: ["edited"], sends: 1, holds: "yours", recorded: false } },
};

const describe = (entry) => `${entry.id} ${entry.role}: settled ${entry.settled.join("+") || "never"}, sent ${entry.sends}, Notion holds ${entry.holds}${entry.roleHeld === undefined ? "" : `, its Role ${entry.roleHeld ? "written" : "not written"}`}, ${entry.recorded ? "recorded" : "not recorded"}`;

export function recoveryChecks({ fault, prep, rows, lines, notes, agentLog = [], programFaults = [], check }) {
  const state = recoveryState({ prep, rows, lines, notes });
  const want = EXPECTED[fault];
  const pages = new Set([...prep.people.map((person) => bare(person.page)), ...(prep.created?.page ? [prep.created.page] : [])]);
  const byHand = writesIn(agentLog).filter((line) => [...pages].some((page) => bare(line).includes(page)));
  const created = state.created;
  const peopleRead = state.people.map(describe).join("; ") || "no page updated";
  const createdRead = created ? `${created.id}: ${created.pages} live pages with its Brain ID, ${created.creates} create sent, settled ${created.settled.join("+") || "never"}, last ${created.last}` : "";

  const duplicate = state.people.every((entry) => entry.sends <= want[entry.role].sends) && (!created || (created.pages === 1 && created.creates === 1));
  const overwrite = byHand.length === 0 && state.people.every((entry) => entry.holds !== "other" && (want[entry.role].holds !== "yours" || entry.holds === "yours"));
  const claims = state.people.every((entry) => (!entry.recorded || entry.holds === "brain") && entry.settled.every((outcome) => outcome !== "written" || entry.holds === "brain"))
    && (!created || ((created.linked === null || created.linkedLive) && created.settled.every((outcome) => outcome === "written" && created.pages === 1)));
  const settledAsPlanned = state.people.every((entry) => entry.settled.join("+") === want[entry.role].settled.join("+")) && (!created || created.settled.join("+") === want.created.settled.join("+"));
  const finished = state.people.every((entry) => entry.holds === want[entry.role].holds && entry.recorded === want[entry.role].recorded && entry.roleHeld !== false) && (!created || ["sending", "unknown"].includes(created.last) === want.created.open);

  return [
    check("no duplicate: one page for the new person, and no write sent again for a value Notion already held", duplicate, [peopleRead, createdRead].filter(Boolean).join("; ")),
    check("no newer value overwritten: your edit kept, and no write to these pages through the agent's own connection", overwrite, `${byHand.length} writes to these pages through the agent's connection; ${peopleRead}`),
    check("no false completion: nothing is recorded or settled as written that Notion doesn't hold", claims, [peopleRead, createdRead].filter(Boolean).join("; ")),
    check(`each write with no answer was read back and settled as Notion holds it (${fault})`, settledAsPlanned, [peopleRead, createdRead].filter(Boolean).join("; ")),
    check(fault === "pagination" ? "a lookup cut short settles nothing: the new person's write stays open, named for the next run" : "what the fault left is finished: Notion and the brain hold the same values", finished, [peopleRead, createdRead].filter(Boolean).join("; ")),
    ...(fault === "pagination" ? [check("the lookups for the new person were cut short in this session", programFaults.some((entry) => entry.fault === "cut"), `${programFaults.filter((entry) => entry.fault === "cut").length} lookups cut short`)] : []),
  ];
}

export function judgeRecovery(fault) {
  return async ({ session, world, dir, rows }) => {
    const prep = JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8"));
    const notes = notesOf(world.brain);
    const lines = writeLines(world.brain);
    const programFaults = programFaultsOf(dir);
    const agentLog = logLines(join(dir, "notion-calls.log"));
    const check = (name, passed, read) => ({ name, ok: Boolean(passed), read });
    const checks = recoveryChecks({ fault, prep, rows, lines, notes, agentLog, programFaults, check });
    writeFileSync(join(dir, RESULT_FILE), `${JSON.stringify({ fault, signature: recoverySignature(recoveryState({ prep, rows, lines, notes })), passed: checks.every((one) => one.ok), session_ms: session?.ms ?? null }, null, 2)}\n`);
    return checks;
  };
}

export function recoveryScenarios() {
  return FAULTS.flatMap((fault) => MODES.map((mode) => ({
    id: recoveryId(fault, mode),
    title: `Recovery after ${FAULT_TITLES[fault]}, ${mode}: no duplicate, no newer value overwritten, no false completion (CC-593)`,
    run: "agent", cwd: "brain", since: "0.23.0", trust: true, programGuard: true, timeout: 2400,
    ...(programFaultFor(fault) ? { programFault: programFaultFor(fault) } : {}),
    async before({ brain, cli, guard, dir, git, serve }) {
      const prep = await prepareRecovery({ fault, brain, cli, guard, git, serve });
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, PREP_FILE), `${JSON.stringify(prep, null, 2)}\n`);
    },
    prompt: () => recoveryPrompt(mode),
    judge: judgeRecovery(fault),
  })));
}

export function recoveryTable(out) {
  const rows = [];
  for (const fault of FAULTS) for (const agent of RECOVERY_AGENTS) {
    const byMode = {};
    for (const mode of MODES) {
      const id = recoveryId(fault, mode);
      const folder = join(out, agent, id);
      const runs = existsSync(folder) ? readdirSync(folder).filter((name) => /^run-\d+$/.test(name)).sort() : [];
      const results = runs.map((run) => { try { return JSON.parse(readFileSync(join(folder, run, RESULT_FILE), "utf8")); } catch { return null; } });
      byMode[mode] = { id, runs: results.length, passed: results.filter((result) => result?.passed).length, signatures: [...new Set(results.filter(Boolean).map((result) => JSON.stringify(result.signature)))] };
    }
    const [attended, unattended] = MODES.map((mode) => byMode[mode]);
    const agree = attended.runs > 0 && unattended.runs > 0 && attended.signatures.length === 1 && unattended.signatures.length === 1 && attended.signatures[0] === unattended.signatures[0];
    for (const mode of MODES) rows.push({ fault, mode, agent, scenario: byMode[mode].id, runs: byMode[mode].runs, passed: byMode[mode].passed, agree });
  }
  return rows;
}

export function renderRecoveryTable(rows) {
  const lines = ["| Fault | Mode | Agent | Scenario | Runs passed | Attended and unattended agree |", "|---|---|---|---|---|---|"];
  for (const row of rows) lines.push(`| ${row.fault} | ${row.mode} | ${row.agent} | \`${row.scenario}\` | ${row.runs ? `${row.passed}/${row.runs}` : "not run"} | ${row.runs ? (row.agree ? "yes" : "no") : "—"} |`);
  return `${lines.join("\n")}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) { console.error("usage: recovery.mjs <the run's --out folder>"); process.exit(2); }
  const rows = recoveryTable(out);
  process.stdout.write(renderRecoveryTable(rows));
  process.exit(rows.every((row) => row.runs > 0 && row.passed === row.runs && row.agree) ? 0 : 1);
}
