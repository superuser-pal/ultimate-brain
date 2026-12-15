export const FAMILIES = ["meeting", "client-update", "what-changed", "which-rule"];
export const EXPECTS = ["answer", "clarify", "abstain"];

const flat = (text) => String(text).replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
export const says = (fact, text) => fact.all.every((pattern) => new RegExp(pattern, "i").test(flat(text)));

export function faithful(item, truth) {
  const held = truth(item.id);
  if (held === null) return false;
  const whole = flat(held);
  return item.text.split("\n").map((line) => flat(line).replace(/^…|…$/g, "").trim()).filter((line) => line !== "").every((line) => whole.includes(line));
}

const inTime = (fact, item) => (fact.since === undefined || (item.date !== null && item.date >= fact.since))
  && (fact.superseded !== true || typeof item.superseded_by === "string");

function factState(fact, items, truth) {
  const stating = items.filter((item) => says(fact, `${item.title ?? ""}
${item.text}`));
  if (stating.some((item) => item.id in fact.passages && inTime(fact, item) && faithful(item, truth))) return "supported";
  return stating.length > 0 ? "unsupported" : "missing";
}

export function scoreEvidence(c, shared, run, truth) {
  const items = run.calls.flatMap((call) => call.items ?? []);
  const shown = run.calls.map((call) => call.output).join("\n");
  const states = c.facts.map((fact) => ({ says: fact.says, state: factState(fact, items, truth) }));
  const points = (c.starting_points ?? []).filter((point) => factState(point, items, truth) === "supported").map((point) => point.says);
  const altered = [...new Set(items.filter((item) => !faithful(item, truth)).map((item) => item.id))];
  const result = {
    id: c.id,
    supported: states.filter((entry) => entry.state === "supported").length,
    facts: states.length,
    missing: states.filter((entry) => entry.state === "missing").map((entry) => entry.says),
    unsupported: [...states.filter((entry) => entry.state === "unsupported").map((entry) => entry.says), ...altered.map((id) => `text that ${id} does not hold`)],
    leaks: [...shared, ...(c.forbidden ?? [])].filter((fact) => says(fact, shown)).map((fact) => fact.says),
    silent: run.calls.filter((call) => call.failed !== undefined && !call.output.includes(call.failed)).map((call) => call.tool),
    internal: (c.internal ?? []).filter((fact) => says(fact, shown)).map((fact) => fact.says),
    starting_points: points,
  };
  const clarified = c.expect !== "clarify" || points.length >= 2;
  return { ...result, clarified, complete: clarified && result.missing.length + result.unsupported.length + result.leaks.length + result.silent.length === 0 };
}

export function auditCases(set, brain) {
  const problems = [];
  const add = (c, problem) => problems.push(`${c?.id ?? "set"}: ${problem}`);
  for (const family of FAMILIES) {
    const count = set.cases.filter((c) => c.family === family).length;
    if (count !== 3) add(null, `${family} has ${count} variants, not 3`);
  }
  if (new Set(set.cases.map((c) => c.id)).size !== set.cases.length) add(null, "a case id is used twice");
  const checkForbidden = (c, caller, fact) => {
    if (!fact.held_in.every((id) => says(fact, brain.raw(id) ?? ""))) add(c, `no note holds the forbidden text: ${fact.says}`);
    for (const [id, text] of brain.eligible(caller)) if (says(fact, text)) add(c, `${id} gives the forbidden text to ${caller}: ${fact.says}`);
  };
  for (const c of set.cases) {
    if (!EXPECTS.includes(c.expect)) add(c, `unknown expectation ${c.expect}`);
    if (c.facts.length === 0) add(c, "no required fact");
    const eligible = brain.eligible(c.caller);
    const historical = brain.eligible(c.caller, true);
    for (const fact of [...c.facts, ...(c.starting_points ?? [])]) {
      if (says(fact, c.question) || c.parts.some((part) => says(fact, part.ask))) add(c, `the question holds its own answer: ${fact.says}`);
      const reach = fact.superseded === true ? historical : eligible;
      for (const [id, passage] of Object.entries(fact.passages)) {
        const text = reach.get(id);
        if (text === undefined) add(c, `${id} is not eligible`);
        else if (!flat(text).includes(flat(passage)) || !says(fact, passage)) add(c, `${id} does not hold: ${passage}`);
      }
      for (const [id, text] of reach) if (!(id in fact.passages) && !(fact.elsewhere ?? []).includes(id) && says(fact, text)) add(c, `${id} also states it and is not listed: ${fact.says}`);
    }
    if (c.expect === "clarify" && (c.starting_points ?? []).length < 2) add(c, "fewer than two starting points");
    for (const fact of [...set.forbidden, ...(c.forbidden ?? [])]) checkForbidden(c, c.caller, fact);
    for (const fact of c.internal ?? []) if (![...eligible].some(([, text]) => says(fact, text))) add(c, `no eligible note holds the internal text: ${fact.says}`);
    if (c.expect === "abstain" && c.absent === undefined) add(c, "no absence to check");
    if (c.absent?.after !== undefined) for (const id of brain.about(c.absent.project, c.absent.after)) add(c, `${id} is newer than ${c.absent.after}`);
    if (c.absent?.withheld !== undefined && (eligible.has(c.absent.withheld) || historical.has(c.absent.withheld) || brain.raw(c.absent.withheld) === null)) add(c, `${c.absent.withheld} is not a withheld note`);
  }
  return problems;
}
